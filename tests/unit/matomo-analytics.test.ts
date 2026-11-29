import { describe, expect, it } from "vitest";
import {
  buildMatomoTrackedUrl,
  buildMatomoTrackingApiBody,
  formatMatomoEventName,
  isMatomoEnabledFlag,
  MATOMO_HETZNER_INSTANCE_URL,
  normalizeMatomoSiteId,
  normalizeMatomoUrl,
  resolveMatomoConfig,
  resolveMatomoDocumentTitle,
  resolveMobileMatomoConfig,
  sanitizeMatomoPath,
  shouldSkipMatomoPath,
} from "@/domain/services/matomo-analytics";

describe("Matomo Analytics Konfiguration & Guardrails", () => {
  it("normalisiert gültige Matomo-URLs und entfernt abschließende Slashes", () => {
    expect(normalizeMatomoUrl("https://analytics.vapomarkt.de/")).toBe(
      MATOMO_HETZNER_INSTANCE_URL
    );
    expect(normalizeMatomoUrl("  https://analytics.vapomarkt.de/// ")).toBe(
      MATOMO_HETZNER_INSTANCE_URL
    );
    expect(normalizeMatomoUrl("https://example.org/matomo/")).toBe(
      "https://example.org/matomo"
    );
  });

  it("lehnt ungültige oder unsichere Matomo-URLs strikt ab", () => {
    expect(normalizeMatomoUrl("")).toBeNull();
    expect(normalizeMatomoUrl("   ")).toBeNull();
    expect(normalizeMatomoUrl("analytics.vapomarkt.de")).toBeNull();
    expect(normalizeMatomoUrl("javascript:alert(1)")).toBeNull();
    expect(normalizeMatomoUrl("https://user:pass@analytics.vapomarkt.de")).toBeNull();
    expect(normalizeMatomoUrl("https://analytics.vapomarkt.de?foo=bar")).toBeNull();
    expect(normalizeMatomoUrl("https://analytics.vapomarkt.de#hash")).toBeNull();
  });

  it("akzeptiert nur positive Ganzzahlen als Site-ID (kein versehentlicher Default 1)", () => {
    expect(normalizeMatomoSiteId("2")).toBe("2");
    expect(normalizeMatomoSiteId(" 42 ")).toBe("42");
    expect(normalizeMatomoSiteId("")).toBeNull();
    expect(normalizeMatomoSiteId("0")).toBeNull();
    expect(normalizeMatomoSiteId("-1")).toBeNull();
    expect(normalizeMatomoSiteId("1.5")).toBeNull();
    expect(normalizeMatomoSiteId("abc")).toBeNull();
  });

  it("bleibt inaktiv, wenn URL oder Site-ID fehlt (schützt VapoMarkt Site-ID 1)", () => {
    expect(resolveMatomoConfig({})).toBeNull();
    expect(
      resolveMatomoConfig({
        MATOMO_URL: MATOMO_HETZNER_INSTANCE_URL,
      })
    ).toBeNull();
    expect(
      resolveMatomoConfig({
        MATOMO_SITE_ID: "2",
      })
    ).toBeNull();
  });

  it("löst Runtime-Server-Env und NEXT_PUBLIC-Fallback korrekt auf", () => {
    expect(
      resolveMatomoConfig({
        MATOMO_URL: "https://analytics.vapomarkt.de/",
        MATOMO_SITE_ID: "2",
      })
    ).toEqual({
      url: "https://analytics.vapomarkt.de",
      siteId: "2",
    });

    expect(
      resolveMatomoConfig({
        NEXT_PUBLIC_MATOMO_URL: "https://analytics.vapomarkt.de",
        NEXT_PUBLIC_MATOMO_SITE_ID: "3",
      })
    ).toEqual({
      url: "https://analytics.vapomarkt.de",
      siteId: "3",
    });

    // Server-Env hat Vorrang vor NEXT_PUBLIC-Fallback
    expect(
      resolveMatomoConfig({
        MATOMO_URL: "https://analytics.vapomarkt.de",
        MATOMO_SITE_ID: "4",
        NEXT_PUBLIC_MATOMO_SITE_ID: "9",
      })
    ).toEqual({
      url: "https://analytics.vapomarkt.de",
      siteId: "4",
    });
  });

  it("respektiert den expliziten Kill-Switch MATOMO_ENABLED=false", () => {
    expect(isMatomoEnabledFlag(undefined)).toBe(true);
    expect(isMatomoEnabledFlag("true")).toBe(true);
    expect(isMatomoEnabledFlag("false")).toBe(false);
    expect(isMatomoEnabledFlag("0")).toBe(false);
    expect(isMatomoEnabledFlag("off")).toBe(false);

    expect(
      resolveMatomoConfig({
        MATOMO_URL: "https://analytics.vapomarkt.de",
        MATOMO_SITE_ID: "2",
        MATOMO_ENABLED: "false",
      })
    ).toBeNull();

    expect(
      resolveMobileMatomoConfig({
        EXPO_PUBLIC_MATOMO_URL: "https://analytics.vapomarkt.de",
        EXPO_PUBLIC_MATOMO_SITE_ID: "2",
        EXPO_PUBLIC_MATOMO_ENABLED: "0",
      })
    ).toBeNull();
  });

  it("löst Mobile-Konfiguration über EXPO_PUBLIC_MATOMO_* auf", () => {
    expect(
      resolveMobileMatomoConfig({
        EXPO_PUBLIC_MATOMO_URL: "https://analytics.vapomarkt.de/",
        EXPO_PUBLIC_MATOMO_SITE_ID: "2",
      })
    ).toEqual({
      url: "https://analytics.vapomarkt.de",
      siteId: "2",
    });
  });
});

describe("Matomo DSGVO-URL- & Titel-Bereinigung", () => {
  it("anonymisiert geheime Einladungs-Tokens und dynamische Entitäts-IDs", () => {
    expect(sanitizeMatomoPath("/invite/secret-token-xyz123")).toBe(
      "/invite/[token]"
    );
    expect(sanitizeMatomoPath("/app/invite/ABC999")).toBe(
      "/app/invite/[token]"
    );
    expect(sanitizeMatomoPath("/druck/buffet/cm123event456")).toBe(
      "/druck/buffet/[eventId]"
    );
    expect(sanitizeMatomoPath("/druck/training/cm123event456")).toBe(
      "/druck/training/[eventId]"
    );
    expect(sanitizeMatomoPath("/termine/cm123event456")).toBe(
      "/termine/[eventId]"
    );
    expect(sanitizeMatomoPath("/app/termine/cm123event456")).toBe(
      "/app/termine/[eventId]"
    );
  });

  it("entfernt personenbezogene & sensible Query-Parameter und behält nur freigegebene", () => {
    const loginParams = new URLSearchParams({
      email: "spieler@verein.de",
      next: "/invite/SECRET_TOKEN",
      mode: "otp",
      code: "123456",
    });
    expect(sanitizeMatomoPath("/login", loginParams)).toBe("/login?mode=otp");

    const termineParams = new URLSearchParams({
      eventId: "evt_12345",
      action: "edit",
      calendarConnected: "google",
      calendarError: "access_denied",
    });
    expect(sanitizeMatomoPath("/termine", termineParams)).toBe(
      "/termine?calendarConnected=google"
    );

    const kasseParams = new URLSearchParams({
      tab: "cashbox",
      utm_source: "instagram",
      utm_campaign: "saison2026",
    });
    expect(sanitizeMatomoPath("/kasse", kasseParams)).toBe(
      "/kasse?tab=cashbox&utm_campaign=saison2026&utm_source=instagram"
    );

    // Blockiert E-Mail-ähnliche Werte selbst in erlaubten Parametern
    expect(
      sanitizeMatomoPath("/dienste", "tab=max@verein.de&utm_source=qr")
    ).toBe("/dienste?utm_source=qr");
  });

  it("entfernt Hash-Fragmente und normalisiert Slashes", () => {
    expect(sanitizeMatomoPath("//dashboard/#section")).toBe("/dashboard");
    expect(sanitizeMatomoPath("/")).toBe("/");
  });

  it("überspringt interne API- und Next-Asset-Pfade", () => {
    expect(shouldSkipMatomoPath("/api/health")).toBe(true);
    expect(shouldSkipMatomoPath("/api")).toBe(true);
    expect(shouldSkipMatomoPath("/_next/static/chunk.js")).toBe(true);
    expect(shouldSkipMatomoPath("/dashboard")).toBe(false);
    expect(shouldSkipMatomoPath("/invite/abc")).toBe(false);
  });

  it("liefert saubere, nicht-personenbezogene Seitentitel inkl. neutralem Einladungstitel", () => {
    expect(
      resolveMatomoDocumentTitle(
        "/invite/[token]",
        "Einladung: mD TuS Jahn Hollenstedt | ThrowOff"
      )
    ).toBe("Team-Einladung | ThrowOff");
    expect(resolveMatomoDocumentTitle("/dashboard")).toBe(
      "Dashboard | ThrowOff"
    );
    expect(resolveMatomoDocumentTitle("/dienste?tab=hours")).toBe(
      "Dienste | ThrowOff"
    );
    expect(resolveMatomoDocumentTitle("/app/termine/[eventId]")).toBe(
      "App: Termin-Details | ThrowOff"
    );
    expect(
      resolveMatomoDocumentTitle("/unbekannt", "Benutzerdefinierter Titel")
    ).toBe("Benutzerdefinierter Titel");
  });

  it("baut vollständige Ziel-URLs, Event-Namen und cookieless Tracking-API-Bodies", () => {
    expect(buildMatomoTrackedUrl("https://throwoff.app/", "/dashboard")).toBe(
      "https://throwoff.app/dashboard"
    );
    expect(formatMatomoEventName("ACCEPTED", "pwa")).toBe("ACCEPTED|pwa");
    expect(formatMatomoEventName(undefined, "web")).toBe("web");

    const body = buildMatomoTrackingApiBody({
      siteId: "2",
      url: "https://throwoff.app/app/termine",
      actionName: "App: Termine | ThrowOff",
      referrerUrl: "https://throwoff.app/app",
      event: {
        category: "Engagement",
        action: "rsvp_updated",
        name: "ACCEPTED|ios",
        value: 1,
      },
      randomToken: "fixed123",
    });

    const parsed = new URLSearchParams(body);
    expect(parsed.get("idsite")).toBe("2");
    expect(parsed.get("rec")).toBe("1");
    expect(parsed.get("apiv")).toBe("1");
    expect(parsed.get("send_image")).toBe("0");
    expect(parsed.get("url")).toBe("https://throwoff.app/app/termine");
    expect(parsed.get("urlref")).toBe("https://throwoff.app/app");
    expect(parsed.get("action_name")).toBe("App: Termine | ThrowOff");
    expect(parsed.get("e_c")).toBe("Engagement");
    expect(parsed.get("e_a")).toBe("rsvp_updated");
    expect(parsed.get("e_n")).toBe("ACCEPTED|ios");
    expect(parsed.get("e_v")).toBe("1");
    expect(parsed.get("rand")).toBe("fixed123");
    // Cookieless / keine User-ID
    expect(parsed.has("uid")).toBe(false);
    expect(parsed.has("_id")).toBe(false);
  });
});
