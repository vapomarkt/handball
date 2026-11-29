/**
 * Framework-freie Matomo-Analytics-Konfiguration & DSGVO-URL-Bereinigung.
 *
 * Wird von Web/PWA (`src/`) und Expo Mobile (`apps/mobile/` über `@throwoff/shared`)
 * gemeinsam genutzt. Ziel ist ein komplett cookie-freies, datensparsames Tracking
 * über die bestehende Hetzner-Matomo-Instanz (wie VapoMarkt).
 */

/** Referenz-URL der bestehenden selbst gehosteten Matomo-Instanz auf dem Hetzner-Server. */
export const MATOMO_HETZNER_INSTANCE_URL = "https://analytics.vapomarkt.de";

export interface MatomoConfig {
  /** Normalisierte Basis-URL ohne abschließenden Slash (z. B. https://analytics.vapomarkt.de). */
  url: string;
  /** Positive Ganzzahl als String (z. B. "2"). */
  siteId: string;
}

export type MatomoEnvSource = Record<string, string | undefined>;

export type MatomoEventCategory =
  | "Auth"
  | "Onboarding"
  | "Engagement"
  | "Navigation"
  | "Feature";

export type MatomoPlatform = "web" | "pwa" | "ios" | "android";

export interface MatomoEventInput {
  category: MatomoEventCategory;
  action: string;
  name?: string;
  value?: number;
}

export interface MatomoTrackingApiParams {
  siteId: string;
  url: string;
  actionName: string;
  referrerUrl?: string;
  event?: {
    category: string;
    action: string;
    name?: string;
    value?: number;
  };
  randomToken?: string;
}

const SITE_ID_PATTERN = /^[1-9]\d*$/;
const DISABLED_FLAG_VALUES = new Set(["false", "0", "off", "no"]);

/**
 * Strikte Allowlist für datenschutzsichere Query-Parameter ohne Personenbezug oder IDs.
 * Alle übrigen Parameter (z. B. `email`, `next`, `token`, `code`, `state`, `eventId`, `playId`, `teamId`)
 * werden vor dem Versand an Matomo vollständig entfernt.
 */
const ALLOWED_MATOMO_QUERY_PARAMS = new Set([
  "tab",
  "mode",
  "calendarConnected",
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_term",
  "utm_content",
]);

const MAX_QUERY_VALUE_LENGTH = 80;

const ROUTE_TITLES: Record<string, string> = {
  "/": "Startseite | ThrowOff",
  "/login": "Anmelden | ThrowOff",
  "/register": "Registrieren | ThrowOff",
  "/onboarding": "Einrichtung | ThrowOff",
  "/invite": "Team-Einladung | ThrowOff",
  "/invite/[token]": "Team-Einladung | ThrowOff",
  "/dashboard": "Dashboard | ThrowOff",
  "/termine": "Termine | ThrowOff",
  "/termine/[eventId]": "Termin-Details | ThrowOff",
  "/team": "Team & Kader | ThrowOff",
  "/dienste": "Dienste | ThrowOff",
  "/taktik": "Taktik & Playbook | ThrowOff",
  "/training": "Training | ThrowOff",
  "/training/bibliothek": "Praxis-Bibliothek | ThrowOff",
  "/kasse": "Pinnwand & Kasse | ThrowOff",
  "/verwaltung": "Vereins-Verwaltung | ThrowOff",
  "/profil": "Profil & Sicherheit | ThrowOff",
  "/druck/buffet/[eventId]": "Druckansicht Buffet | ThrowOff",
  "/druck/training/[eventId]": "Druckansicht Training | ThrowOff",
  "/app": "App: Start | ThrowOff",
  "/app/dashboard": "App: Start | ThrowOff",
  "/app/termine": "App: Termine | ThrowOff",
  "/app/termine/[eventId]": "App: Termin-Details | ThrowOff",
  "/app/team": "App: Team | ThrowOff",
  "/app/taktik": "App: Playbook | ThrowOff",
  "/app/dienste": "App: Dienste | ThrowOff",
  "/app/kalender-sync": "App: Kalender-Sync | ThrowOff",
  "/app/login": "App: Anmelden | ThrowOff",
  "/app/invite/[token]": "App: Team-Einladung | ThrowOff",
};

/**
 * Validiert und normalisiert eine Matomo-Basis-URL (ohne abschließenden Slash).
 * Lehnt ungültige Protokolle, eingebettete Zugangsdaten sowie Query-/Hash-Anteile ab.
 */
export function normalizeMatomoUrl(raw?: string | null): string | null {
  const trimmed = raw?.trim();
  if (!trimmed) return null;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return null;
  }
  if (parsed.username || parsed.password) {
    return null;
  }
  if (parsed.search || parsed.hash) {
    return null;
  }

  const cleanPath = parsed.pathname.replace(/\/+$/, "");
  return `${parsed.origin}${cleanPath}`;
}

/**
 * Validiert eine Matomo-Site-ID als positive Ganzzahl.
 * Bewusst ohne Default "1", damit ThrowOff niemals versehentlich Traffic
 * in die VapoMarkt-Site (ID 1) derselben Matomo-Instanz sendet.
 */
export function normalizeMatomoSiteId(raw?: string | null): string | null {
  const trimmed = raw?.trim();
  if (!trimmed || !SITE_ID_PATTERN.test(trimmed)) {
    return null;
  }
  return trimmed;
}

export function isMatomoEnabledFlag(raw?: string | null): boolean {
  const trimmed = raw?.trim().toLowerCase();
  if (!trimmed) return true;
  return !DISABLED_FLAG_VALUES.has(trimmed);
}

/**
 * Liest die Web/PWA-Matomo-Konfiguration aus Server-Umgebungsvariablen
 * (`MATOMO_URL`, `MATOMO_SITE_ID`, optional `MATOMO_ENABLED=false`) mit Fallback
 * auf `NEXT_PUBLIC_MATOMO_*`.
 *
 * Bleibt bewusst inaktiv (`null`), solange nicht URL **und** Site-ID gültig gesetzt sind.
 */
export function resolveMatomoConfig(env: MatomoEnvSource): MatomoConfig | null {
  const enabledFlag = env.MATOMO_ENABLED ?? env.NEXT_PUBLIC_MATOMO_ENABLED;
  if (!isMatomoEnabledFlag(enabledFlag)) {
    return null;
  }

  const url = normalizeMatomoUrl(
    env.MATOMO_URL ?? env.NEXT_PUBLIC_MATOMO_URL
  );
  const siteId = normalizeMatomoSiteId(
    env.MATOMO_SITE_ID ?? env.NEXT_PUBLIC_MATOMO_SITE_ID
  );

  if (!url || !siteId) {
    return null;
  }

  return { url, siteId };
}

/**
 * Liest die optionale Mobile-App-Matomo-Konfiguration (`EXPO_PUBLIC_MATOMO_*`).
 */
export function resolveMobileMatomoConfig(
  env: MatomoEnvSource
): MatomoConfig | null {
  if (!isMatomoEnabledFlag(env.EXPO_PUBLIC_MATOMO_ENABLED)) {
    return null;
  }

  const url = normalizeMatomoUrl(env.EXPO_PUBLIC_MATOMO_URL);
  const siteId = normalizeMatomoSiteId(env.EXPO_PUBLIC_MATOMO_SITE_ID);

  if (!url || !siteId) {
    return null;
  }

  return { url, siteId };
}

export function shouldSkipMatomoPath(pathname: string): boolean {
  const clean = pathname.trim();
  if (!clean) return true;
  return (
    clean === "/api" ||
    clean.startsWith("/api/") ||
    clean.startsWith("/_next/")
  );
}

function normalizeRoutePath(rawPathname: string): string {
  const withoutHash = rawPathname.split("#", 1)[0] ?? "";
  const withoutQuery = withoutHash.split("?", 1)[0] ?? "";
  const collapsed = withoutQuery.replace(/\/{2,}/g, "/");
  const withLeadingSlash = collapsed.startsWith("/")
    ? collapsed
    : `/${collapsed}`;
  const normalized =
    withLeadingSlash.length > 1
      ? withLeadingSlash.replace(/\/+$/, "")
      : withLeadingSlash;

  // Geheime Einladungstokens und dynamische Entitäts-IDs anonymisieren
  if (/^\/invite\/[^/]+(?:\/.*)?$/.test(normalized)) {
    return "/invite/[token]";
  }
  if (/^\/app\/invite\/[^/]+(?:\/.*)?$/.test(normalized)) {
    return "/app/invite/[token]";
  }
  if (/^\/druck\/buffet\/[^/]+(?:\/.*)?$/.test(normalized)) {
    return "/druck/buffet/[eventId]";
  }
  if (/^\/druck\/training\/[^/]+(?:\/.*)?$/.test(normalized)) {
    return "/druck/training/[eventId]";
  }
  if (/^\/termine\/[^/]+(?:\/.*)?$/.test(normalized)) {
    return "/termine/[eventId]";
  }
  if (/^\/app\/termine\/[^/]+(?:\/.*)?$/.test(normalized)) {
    return "/app/termine/[eventId]";
  }

  return normalized;
}

function parseSafeQueryString(rawSearch: string): string {
  const cleaned = rawSearch.replace(/^\?/, "").split("#", 1)[0] ?? "";
  if (!cleaned) return "";

  const entries: Array<[string, string]> = [];
  for (const part of cleaned.split("&")) {
    if (!part) continue;
    const eqIdx = part.indexOf("=");
    const rawKey = eqIdx === -1 ? part : part.slice(0, eqIdx);
    const rawVal = eqIdx === -1 ? "" : part.slice(eqIdx + 1);

    let key: string;
    let value: string;
    try {
      key = decodeURIComponent(rawKey.replace(/\+/g, " "));
      value = decodeURIComponent(rawVal.replace(/\+/g, " ")).trim();
    } catch {
      continue;
    }

    if (!ALLOWED_MATOMO_QUERY_PARAMS.has(key)) continue;
    if (!value || value.length > MAX_QUERY_VALUE_LENGTH) continue;
    // Zusätzliche Sicherheitsbarriere: keine E-Mail-Adressen oder URL-Pfade in Query-Werten
    if (value.includes("@") || value.includes("://")) continue;

    entries.push([key, value]);
  }

  if (entries.length === 0) return "";

  entries.sort(([aKey, aVal], [bKey, bVal]) =>
    aKey === bKey ? aVal.localeCompare(bVal) : aKey.localeCompare(bKey)
  );

  return entries
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
    .join("&");
}

/**
 * Bereinigt Pfad und Query-Parameter vor der Übermittlung an Matomo:
 * - Reduziert `/invite/<token>` auf `/invite/[token]`
 * - Reduziert dynamische IDs (`/druck/buffet/[eventId]`, `/termine/[eventId]`, ...)
 * - Lässt nur freigegebene, nicht-personenbezogene Query-Parameter durch
 */
export function sanitizeMatomoPath(
  pathname: string,
  search?: string | { toString(): string } | null
): string {
  const pathPart = normalizeRoutePath(pathname);

  const inlineQuery = pathname.includes("?")
    ? (pathname.split("?", 2)[1] ?? "")
    : "";
  const externalQuery =
    typeof search === "string"
      ? search
      : search
        ? search.toString()
        : "";
  const effectiveQuery = externalQuery || inlineQuery;
  const safeQuery = parseSafeQueryString(effectiveQuery);

  return safeQuery ? `${pathPart}?${safeQuery}` : pathPart;
}

/**
 * Liefert einen einheitlichen, datensparsamen Seitentitel für Matomo
 * (ohne Vereins-/Teamnamen auf Einladungsseiten).
 */
export function resolveMatomoDocumentTitle(
  sanitizedPath: string,
  fallbackTitle?: string
): string {
  const pathOnly = sanitizedPath.split("?", 1)[0] ?? "/";
  const mapped = ROUTE_TITLES[pathOnly];
  if (mapped) return mapped;
  return fallbackTitle?.trim() || "ThrowOff";
}

export function buildMatomoTrackedUrl(
  origin: string,
  sanitizedPath: string
): string {
  const normalizedOrigin = origin.replace(/\/+$/, "");
  const normalizedPath = sanitizedPath.startsWith("/")
    ? sanitizedPath
    : `/${sanitizedPath}`;
  return `${normalizedOrigin}${normalizedPath}`;
}

export function formatMatomoEventName(
  name: string | undefined,
  platform: MatomoPlatform
): string {
  return [name?.trim(), platform].filter(Boolean).join("|");
}

/**
 * Erstellt den URL-kodierten POST-Body für die offizielle Matomo HTTP Tracking API
 * (`/matomo.php`, cookieless, ohne `uid`/`_id`, genutzt z. B. von der Expo Mobile App).
 */
export function buildMatomoTrackingApiBody(
  params: MatomoTrackingApiParams
): string {
  const pairs: Array<[string, string]> = [
    ["idsite", params.siteId],
    ["rec", "1"],
    ["apiv", "1"],
    ["send_image", "0"],
    ["url", params.url],
    ["action_name", params.actionName],
    [
      "rand",
      params.randomToken ??
        `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`,
    ],
  ];

  if (params.referrerUrl) {
    pairs.push(["urlref", params.referrerUrl]);
  }

  if (params.event) {
    pairs.push(["e_c", params.event.category]);
    pairs.push(["e_a", params.event.action]);
    if (params.event.name) {
      pairs.push(["e_n", params.event.name]);
    }
    if (
      typeof params.event.value === "number" &&
      Number.isFinite(params.event.value)
    ) {
      pairs.push(["e_v", String(params.event.value)]);
    }
  }

  return pairs
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
    .join("&");
}
