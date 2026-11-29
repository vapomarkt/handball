import Constants from "expo-constants";
import { resolveMobileMatomoConfig } from "@throwoff/shared";

const FALLBACK_API_URL = "https://throwoff.app";

/** Backend base URL (set via EXPO_PUBLIC_API_URL in .env or eas.json). */
export const API_URL = (
  process.env.EXPO_PUBLIC_API_URL || FALLBACK_API_URL
).replace(/\/+$/, "");

export const APP_VERSION = Constants.expoConfig?.version ?? "0.0.0";

export const APP_SCHEME = "throwoff";

/**
 * Optionale Matomo-Konfiguration (cookieless HTTP Tracking API).
 * Bleibt inaktiv (`null`), solange EXPO_PUBLIC_MATOMO_URL und EXPO_PUBLIC_MATOMO_SITE_ID
 * nicht gesetzt sind.
 */
export const MATOMO_CONFIG = resolveMobileMatomoConfig({
  EXPO_PUBLIC_MATOMO_URL: process.env.EXPO_PUBLIC_MATOMO_URL,
  EXPO_PUBLIC_MATOMO_SITE_ID: process.env.EXPO_PUBLIC_MATOMO_SITE_ID,
  EXPO_PUBLIC_MATOMO_ENABLED: process.env.EXPO_PUBLIC_MATOMO_ENABLED,
});
