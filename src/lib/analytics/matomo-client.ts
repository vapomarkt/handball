"use client";

import {
  formatMatomoEventName,
  type MatomoEventInput,
  type MatomoPlatform,
} from "@/domain/services/matomo-analytics";

export type MatomoCommandArg = string | number | boolean | null | undefined;
export type MatomoCommand = [string, ...MatomoCommandArg[]];

interface MatomoQueueLike {
  push: (...items: MatomoCommand[]) => number;
  length?: number;
}

declare global {
  interface Window {
    _paq?: MatomoQueueLike;
    doNotTrack?: string;
    __throwoffMatomoInitKey?: string;
  }
}

export const MATOMO_OPT_OUT_STORAGE_KEY = "throwoff_matomo_opt_out";
const OPT_OUT_CHANGE_EVENT = "throwoff-matomo-opt-out-change";
const MAX_PENDING_PAQ_COMMANDS = 200;

let matomoActive = false;

export function setMatomoActive(active: boolean): void {
  matomoActive = active;
}

export function isMatomoActive(): boolean {
  return matomoActive;
}

/**
 * Prüft das Browser-Signal "Do Not Track" (DNT).
 */
export function isDoNotTrackEnabled(): boolean {
  if (typeof window === "undefined") return false;
  const nav = window.navigator as Navigator & { msDoNotTrack?: string };
  const raw = nav.doNotTrack ?? window.doNotTrack ?? nav.msDoNotTrack;
  return raw === "1" || raw === "yes";
}

/**
 * Prüft ein optional gespeichertes lokales Opt-out (vorbereitet für Datenschutz-Einstellungen).
 */
export function isMatomoOptedOut(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(MATOMO_OPT_OUT_STORAGE_KEY) === "true";
  } catch {
    return false;
  }
}

export function setMatomoOptOut(optedOut: boolean): void {
  if (typeof window === "undefined") return;
  try {
    if (optedOut) {
      window.localStorage.setItem(MATOMO_OPT_OUT_STORAGE_KEY, "true");
    } else {
      window.localStorage.removeItem(MATOMO_OPT_OUT_STORAGE_KEY);
    }
    window.dispatchEvent(new Event(OPT_OUT_CHANGE_EVENT));
  } catch {
    // localStorage kann im privaten Modus blockiert sein
  }
}

export function subscribeToMatomoOptOut(onStoreChange: () => void): () => void {
  if (typeof window === "undefined") {
    return () => {};
  }
  const handleStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === MATOMO_OPT_OUT_STORAGE_KEY) {
      onStoreChange();
    }
  };
  window.addEventListener("storage", handleStorage);
  window.addEventListener(OPT_OUT_CHANGE_EVENT, onStoreChange);
  return () => {
    window.removeEventListener("storage", handleStorage);
    window.removeEventListener(OPT_OUT_CHANGE_EVENT, onStoreChange);
  };
}

export function getMatomoClientTrackingAllowed(): boolean {
  if (typeof window === "undefined") return false;
  return !isDoNotTrackEnabled() && !isMatomoOptedOut();
}

export function detectThrowOffWebPlatform(): Extract<
  MatomoPlatform,
  "web" | "pwa"
> {
  if (typeof window === "undefined") return "web";
  try {
    const nav = window.navigator as Navigator & { standalone?: boolean };
    if (
      nav.standalone === true ||
      window.matchMedia?.("(display-mode: standalone)").matches
    ) {
      return "pwa";
    }
  } catch {
    // fallback to web
  }
  return "web";
}

/**
 * Schiebt einen Matomo-Befehl sicher in `window._paq`.
 * Begrenzt das Array-Wachstum, falls `matomo.js` (z. B. durch einen Adblocker) nicht geladen wird.
 */
export function pushMatomoCommand(command: MatomoCommand): void {
  if (typeof window === "undefined") return;
  if (!getMatomoClientTrackingAllowed()) return;

  const paq: MatomoQueueLike =
    window._paq ?? (window._paq = [] as MatomoCommand[]);
  if (Array.isArray(paq) && paq.length >= MAX_PENDING_PAQ_COMMANDS) {
    return;
  }
  paq.push(command);
}

/**
 * Erfasst ein datenschutzsicheres, aggregiertes Nutzungs-Event (streng ohne PII)
 * über die aktive Matomo-Instanz. Ist Matomo nicht konfiguriert oder deaktiviert,
 * passiert nichts (No-Op).
 */
export function trackMatomoEvent(input: MatomoEventInput): void {
  if (!matomoActive) return;
  if (!getMatomoClientTrackingAllowed()) return;

  const action = input.action.trim();
  if (!action) return;

  const platform = detectThrowOffWebPlatform();
  const formattedName = formatMatomoEventName(input.name, platform);

  const command: MatomoCommand = [
    "trackEvent",
    input.category,
    action,
    formattedName,
  ];
  if (typeof input.value === "number" && Number.isFinite(input.value)) {
    command.push(input.value);
  }

  pushMatomoCommand(command);
}
