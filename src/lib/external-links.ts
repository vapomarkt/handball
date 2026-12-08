export const EXTERNAL_LINK_REL = "noopener noreferrer";

export const EXTERNAL_LINK_PROPS = {
  target: "_blank",
  rel: EXTERNAL_LINK_REL,
} as const;

const NON_HTTP_SCHEME_PATTERN = /^[a-z][a-z0-9+.-]*:/i;

/**
 * Ergänzt einen optionalen `rel`-String um `noopener` und `noreferrer`,
 * ohne bestehende Tokens zu verlieren oder zu duplizieren.
 */
export function mergeExternalRel(rel?: string): string {
  const merged = ["noopener", "noreferrer"];
  if (!rel) return merged.join(" ");

  for (const token of rel.split(/\s+/)) {
    const normalized = token.trim().toLowerCase();
    if (normalized && !merged.includes(normalized)) {
      merged.push(normalized);
    }
  }
  return merged.join(" ");
}

/**
 * Prüft, ob ein `href` ein externer HTTP(S)-Link ist.
 * Relative Pfade, Hash-Anker, Same-Origin-URLs sowie Nicht-Web-Protokolle
 * (`mailto:`, `tel:`, `webcal:`, `javascript:`, …) liefern `false`.
 */
export function isExternalHttpHref(
  href: string | null | undefined,
  currentOrigin?: string
): boolean {
  if (!href) return false;
  const trimmed = href.trim();
  if (!trimmed || trimmed.startsWith("#")) return false;

  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) {
    return false;
  }

  if (
    !trimmed.startsWith("//") &&
    NON_HTTP_SCHEME_PATTERN.test(trimmed) &&
    !/^https?:/i.test(trimmed)
  ) {
    return false;
  }

  try {
    if (currentOrigin) {
      const baseOrigin = new URL(currentOrigin).origin;
      const parsed = new URL(trimmed, baseOrigin);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
        return false;
      }
      return parsed.origin !== baseOrigin;
    }

    if (trimmed.startsWith("//")) {
      const parsed = new URL(`https:${trimmed}`);
      return parsed.protocol === "http:" || parsed.protocol === "https:";
    }

    if (!/^https?:/i.test(trimmed)) {
      return false;
    }

    const parsed = new URL(trimmed);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export interface AnchorLike {
  getAttribute(name: string): string | null;
  hasAttribute(name: string): boolean;
  setAttribute(name: string, value: string): void;
}

/**
 * Stellt an einem Anchor-Element sicher, dass externe HTTP(S)-Links
 * immer mit `target="_blank"` und `rel="noopener noreferrer"` öffnen.
 */
export function ensureExternalLinkAttributes(
  anchor: AnchorLike,
  currentOrigin: string
): boolean {
  if (anchor.hasAttribute("download")) {
    return false;
  }
  const href = anchor.getAttribute("href");
  if (!isExternalHttpHref(href, currentOrigin)) {
    return false;
  }
  anchor.setAttribute("target", "_blank");
  anchor.setAttribute(
    "rel",
    mergeExternalRel(anchor.getAttribute("rel") ?? undefined)
  );
  return true;
}
