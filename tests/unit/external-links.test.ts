import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";
import {
  ensureExternalLinkAttributes,
  isExternalHttpHref,
  mergeExternalRel,
  type AnchorLike,
} from "@/lib/external-links";
import {
  renderCalendarSetupEmail,
  renderShortNoticeEventChangeEmail,
} from "@/infrastructure/mail/templates";

function createFakeAnchor(initial: Record<string, string>): AnchorLike & {
  attrs: Record<string, string>;
} {
  const attrs: Record<string, string> = { ...initial };
  return {
    attrs,
    getAttribute(name: string) {
      return name in attrs ? attrs[name] : null;
    },
    hasAttribute(name: string) {
      return name in attrs;
    },
    setAttribute(name: string, value: string) {
      attrs[name] = value;
    },
  };
}

function collectTsxFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const stat = statSync(full);
    if (stat.isDirectory()) {
      results.push(...collectTsxFiles(full));
    } else if (full.endsWith(".tsx")) {
      results.push(full);
    }
  }
  return results;
}

describe("Externe Links – Hilfsfunktionen & Laufzeit-Guard", () => {
  it("erkennt externe HTTP(S)-Links zuverlässig und ignoriert interne sowie Spezial-Protokolle", () => {
    const origin = "https://throwoff.app";

    expect(isExternalHttpHref("https://maps.google.com/?q=Halle", origin)).toBe(
      true
    );
    expect(isExternalHttpHref("http://hvnb-handball.liga.nu/", origin)).toBe(
      true
    );
    expect(isExternalHttpHref("//example.org/video", origin)).toBe(true);
    expect(isExternalHttpHref("https://wa.me/?text=Hallo")).toBe(true);

    expect(isExternalHttpHref("/termine", origin)).toBe(false);
    expect(
      isExternalHttpHref("/api/v1/me/calendar/oauth/google/start", origin)
    ).toBe(false);
    expect(isExternalHttpHref("https://throwoff.app/termine", origin)).toBe(
      false
    );
    expect(isExternalHttpHref("#details", origin)).toBe(false);
    expect(isExternalHttpHref("mailto:trainer@verein.de", origin)).toBe(false);
    expect(isExternalHttpHref("tel:+491701234567", origin)).toBe(false);
    expect(
      isExternalHttpHref("webcal://throwoff.app/api/calendar/feed/abc", origin)
    ).toBe(false);
    expect(isExternalHttpHref("javascript:alert(1)", origin)).toBe(false);
    expect(isExternalHttpHref("", origin)).toBe(false);
    expect(isExternalHttpHref(null, origin)).toBe(false);
  });

  it("ergänzt rel immer um noopener und noreferrer ohne Duplikate", () => {
    expect(mergeExternalRel()).toBe("noopener noreferrer");
    expect(mergeExternalRel("noreferrer")).toBe("noopener noreferrer");
    expect(mergeExternalRel("NOOPENER nofollow external")).toBe(
      "noopener noreferrer nofollow external"
    );
  });

  it("erzwingt target=_blank und rel=noopener noreferrer auf externen Anchor-Elementen", () => {
    const external = createFakeAnchor({
      href: "https://hvnb-handball.liga.nu/table",
      target: "_self",
      rel: "nofollow",
    });

    expect(ensureExternalLinkAttributes(external, "https://throwoff.app")).toBe(
      true
    );
    expect(external.attrs.target).toBe("_blank");
    expect(external.attrs.rel).toBe("noopener noreferrer nofollow");

    const internal = createFakeAnchor({ href: "/tabelle" });
    expect(ensureExternalLinkAttributes(internal, "https://throwoff.app")).toBe(
      false
    );
    expect(internal.attrs.target).toBeUndefined();

    const download = createFakeAnchor({
      href: "https://cdn.example.com/plan.pdf",
      download: "",
    });
    expect(ensureExternalLinkAttributes(download, "https://throwoff.app")).toBe(
      false
    );
    expect(download.attrs.target).toBeUndefined();

    const tel = createFakeAnchor({ href: "tel:+491701234567" });
    expect(ensureExternalLinkAttributes(tel, "https://throwoff.app")).toBe(
      false
    );

    const webcal = createFakeAnchor({
      href: "webcal://throwoff.app/api/calendar/feed/xyz",
    });
    expect(ensureExternalLinkAttributes(webcal, "https://throwoff.app")).toBe(
      false
    );
  });
});

describe("Externe Links – E-Mail-Templates & Codebase-Guardrail", () => {
  it("versieht alle HTTP(S)-Links in HTML-E-Mail-Templates mit target=_blank und rel=noopener noreferrer", () => {
    const setupMail = renderCalendarSetupEmail({
      recipientName: "Alex",
      webcalUrl: "webcal://throwoff.app/api/calendar/feed/token123",
      feedUrl: "https://throwoff.app/api/calendar/feed/token123",
      googleSubscribeUrl:
        "https://calendar.google.com/calendar/render?cid=webcal%3A%2F%2Fthrowoff.app",
      outlookLiveSubscribeUrl:
        "https://outlook.live.com/calendar/0/addfromweb?url=https%3A%2F%2Fthrowoff.app",
      outlookOfficeSubscribeUrl:
        "https://outlook.office.com/calendar/0/addfromweb?url=https%3A%2F%2Fthrowoff.app",
      appSettingsUrl: "https://throwoff.app/profil",
    });

    const changeMail = renderShortNoticeEventChangeEmail({
      recipientName: "Alex",
      teamName: "1. Herren",
      eventTitle: "Heimspiel vs. TSV",
      changeKind: "RESCHEDULED",
      oldSummary: "Sa 18:00",
      newSummary: "Sa 19:30",
      venueLine: "Sporthalle Nord",
      deepLinkUrl: "https://throwoff.app/termine?eventId=ev-1",
    });

    for (const html of [setupMail.html, changeMail.html]) {
      const anchors = Array.from(html.matchAll(/<a\b[^>]*>/gi)).map(
        (m) => m[0]
      );
      expect(anchors.length).toBeGreaterThan(0);

      for (const tag of anchors) {
        const hrefMatch = tag.match(/href="([^"]+)"/i);
        const href = hrefMatch?.[1] ?? "";
        if (/^https?:\/\//i.test(href)) {
          expect(tag, `Fehlendes target="_blank" in ${tag}`).toContain(
            'target="_blank"'
          );
          expect(
            tag,
            `Fehlendes rel="noopener noreferrer" in ${tag}`
          ).toContain('rel="noopener noreferrer"');
        }
      }
    }
  });

  it("bindet ExternalLinkGuard global im RootLayout ein", () => {
    const layoutPath = join(process.cwd(), "src", "app", "layout.tsx");
    const content = readFileSync(layoutPath, "utf-8");
    expect(content).toContain("ExternalLinkGuard");
    expect(content).toContain("<ExternalLinkGuard />");
  });

  it("verwendet für alle externen Web-Links in src/app & src/components ausschließlich ExternalAnchor (keine rohen externen <a>-Tags)", () => {
    const root = process.cwd();
    const files = [
      ...collectTsxFiles(join(root, "src", "app")),
      ...collectTsxFiles(join(root, "src", "components")),
    ];

    const violations: string[] = [];

    for (const file of files) {
      const relPath = relative(root, file).replace(/\\/g, "/");
      if (relPath === "src/components/ui/external-link.tsx") continue;

      const content = readFileSync(file, "utf-8");
      const matches = content.matchAll(/<a\b[^>]*>/g);
      for (const match of matches) {
        const tag = match[0].replace(/\s+/g, " ");
        const isAllowedNonExternal =
          /\bdownload\b/.test(tag) ||
          /href="\/[^/]/.test(tag) ||
          /href=\{`\/[^/]/.test(tag) ||
          /href=\{[^}]*(?:webcal|telHref|mailto)/i.test(tag);

        if (!isAllowedNonExternal) {
          violations.push(`${relPath}: ${tag}`);
        }
      }
    }

    expect(
      violations,
      `Externe Links müssen <ExternalAnchor> verwenden:\n${violations.join("\n")}`
    ).toEqual([]);
  });
});
