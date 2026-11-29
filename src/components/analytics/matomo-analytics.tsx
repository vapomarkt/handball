"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import Script from "next/script";
import {
  buildMatomoTrackedUrl,
  resolveMatomoDocumentTitle,
  sanitizeMatomoPath,
  shouldSkipMatomoPath,
} from "@/domain/services/matomo-analytics";
import {
  getMatomoClientTrackingAllowed,
  pushMatomoCommand,
  setMatomoActive,
  subscribeToMatomoOptOut,
} from "@/lib/analytics/matomo-client";

interface MatomoAnalyticsProps {
  matomoUrl: string;
  siteId: string;
}

const getServerTrackingSnapshot = () => false;

/**
 * Cookieless Matomo-Client-Komponente für Next.js App Router (analog VapoMarkt).
 *
 * - Setzt `disableCookies` und `setDoNotTrack` (keine Tracking-Cookies, DSGVO-konform).
 * - Lädt `matomo.js` überhaupt nicht, wenn Do-Not-Track oder lokales Opt-out aktiv ist.
 * - Bereinigt URLs (z. B. `/invite/[token]`, ohne PII-Query-Parameter) und verfolgt
 *   SPA-Routenwechsel inklusive Referrer-Übergabe für saubere Transitions-Reports.
 */
export function MatomoAnalytics({ matomoUrl, siteId }: MatomoAnalyticsProps) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const lastTrackedUrlRef = useRef<string | null>(null);

  const trackingAllowed = useSyncExternalStore(
    subscribeToMatomoOptOut,
    getMatomoClientTrackingAllowed,
    getServerTrackingSnapshot
  );

  // Einmalige Tracker-Konfiguration synchron im Effect vor dem ersten Pageview
  useEffect(() => {
    if (!matomoUrl || !siteId || !trackingAllowed) {
      setMatomoActive(false);
      return;
    }

    setMatomoActive(true);
    const initKey = `${matomoUrl}|${siteId}`;
    if (window.__throwoffMatomoInitKey !== initKey) {
      pushMatomoCommand(["setDoNotTrack", true]);
      pushMatomoCommand(["disableCookies"]);
      pushMatomoCommand(["enableHeartBeatTimer", 15]);
      pushMatomoCommand(["setTrackerUrl", `${matomoUrl}/matomo.php`]);
      pushMatomoCommand(["setSiteId", siteId]);
      pushMatomoCommand(["enableLinkTracking"]);
      window.__throwoffMatomoInitKey = initKey;
    }

    return () => {
      setMatomoActive(false);
    };
  }, [matomoUrl, siteId, trackingAllowed]);

  // SPA-Seitenaufrufe nach jedem Routenwechsel erfassen
  useEffect(() => {
    if (!matomoUrl || !siteId || !trackingAllowed) return;
    if (!pathname || shouldSkipMatomoPath(pathname)) return;

    const sanitizedPath = sanitizeMatomoPath(pathname, searchParams);
    const trackedUrl = buildMatomoTrackedUrl(
      window.location.origin,
      sanitizedPath
    );

    if (lastTrackedUrlRef.current === trackedUrl) {
      return;
    }

    // Ein Animationsframe sorgt dafür, dass document.title nach Client-Navigation
    // aktuell ist und verhindert Doppel-Pings im React-StrictMode.
    const frameId = window.requestAnimationFrame(() => {
      const previousUrl = lastTrackedUrlRef.current;
      if (previousUrl === trackedUrl) return;

      if (previousUrl) {
        pushMatomoCommand(["setReferrerUrl", previousUrl]);
      }

      const title = resolveMatomoDocumentTitle(sanitizedPath, document.title);
      pushMatomoCommand(["setCustomUrl", trackedUrl]);
      pushMatomoCommand(["setDocumentTitle", title]);
      pushMatomoCommand(["deleteCustomVariables", "page"]);
      pushMatomoCommand(["trackPageView"]);
      pushMatomoCommand(["enableLinkTracking"]);

      lastTrackedUrlRef.current = trackedUrl;
    });

    return () => {
      window.cancelAnimationFrame(frameId);
    };
  }, [matomoUrl, siteId, pathname, searchParams, trackingAllowed]);

  if (!matomoUrl || !siteId || !trackingAllowed) {
    return null;
  }

  return (
    <Script
      id="matomo-analytics"
      src={`${matomoUrl}/matomo.js`}
      strategy="afterInteractive"
    />
  );
}
