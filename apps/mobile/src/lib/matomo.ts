import { Platform } from "react-native";
import {
  buildMatomoTrackedUrl,
  buildMatomoTrackingApiBody,
  formatMatomoEventName,
  resolveMatomoDocumentTitle,
  sanitizeMatomoPath,
  type MatomoEventInput,
  type MatomoPlatform,
} from "@throwoff/shared";
import { API_URL, APP_VERSION, MATOMO_CONFIG } from "./config";

let lastTrackedUrl: string | null = null;

function getMobilePlatform(): Extract<MatomoPlatform, "ios" | "android"> {
  return Platform.OS === "ios" ? "ios" : "android";
}

function normalizeMobileAppPath(pathname: string): string {
  const cleaned = pathname.trim() || "/";
  const prefixed = cleaned.startsWith("/app")
    ? cleaned
    : cleaned === "/"
      ? "/app"
      : `/app${cleaned.startsWith("/") ? cleaned : `/${cleaned}`}`;
  return sanitizeMatomoPath(prefixed);
}

async function sendMatomoPing(body: string): Promise<void> {
  if (!MATOMO_CONFIG) return;
  try {
    await fetch(`${MATOMO_CONFIG.url}/matomo.php`, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded; charset=utf-8",
        "User-Agent": `ThrowOffMobile/${APP_VERSION} (${Platform.OS})`,
      },
      body,
    });
  } catch {
    // Offline oder Netzwerkfehler still ignorieren – Analytics darf nie die App stören
  }
}

/**
 * Erfasst einen datensparsamen Screen-Aufruf über die Matomo HTTP Tracking API
 * (cookieless, ohne Benutzer-ID, ohne PII). Bleibt ein No-Op solange unkonfiguriert.
 */
export function trackMobileScreenView(pathname: string): void {
  if (!MATOMO_CONFIG) return;

  const sanitizedPath = normalizeMobileAppPath(pathname);
  const trackedUrl = buildMatomoTrackedUrl(API_URL, sanitizedPath);
  if (lastTrackedUrl === trackedUrl) return;

  const referrerUrl = lastTrackedUrl ?? undefined;
  lastTrackedUrl = trackedUrl;

  const actionName = resolveMatomoDocumentTitle(sanitizedPath);
  const body = buildMatomoTrackingApiBody({
    siteId: MATOMO_CONFIG.siteId,
    url: trackedUrl,
    actionName,
    referrerUrl,
  });

  void sendMatomoPing(body);
}

/**
 * Erfasst ein datensparsames Nutzungs-Event in der Mobile App (streng ohne PII).
 */
export function trackMobileEvent(input: MatomoEventInput): void {
  if (!MATOMO_CONFIG) return;
  const action = input.action.trim();
  if (!action) return;

  const currentUrl = lastTrackedUrl ?? buildMatomoTrackedUrl(API_URL, "/app");
  const body = buildMatomoTrackingApiBody({
    siteId: MATOMO_CONFIG.siteId,
    url: currentUrl,
    actionName: `${input.category} / ${action}`,
    event: {
      category: input.category,
      action,
      name: formatMatomoEventName(input.name, getMobilePlatform()),
      value: input.value,
    },
  });

  void sendMatomoPing(body);
}
