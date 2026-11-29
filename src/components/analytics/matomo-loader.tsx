import { connection } from "next/server";
import { resolveMatomoConfig } from "@/domain/services/matomo-analytics";
import { MatomoAnalytics } from "./matomo-analytics";

/**
 * Serverseitiger Runtime-Loader für Matomo.
 *
 * Durch `await connection()` (innerhalb von `<Suspense fallback={null}>` im RootLayout)
 * werden `MATOMO_URL` und `MATOMO_SITE_ID` erst zur Laufzeit aus `.env.prod` auf dem
 * Hetzner-Server gelesen – ohne Docker-Image-Rebuild und ohne das Prerendering der
 * statischen Shell (`cacheComponents: true`) zu blockieren.
 */
export async function MatomoLoader() {
  await connection();
  const config = resolveMatomoConfig(process.env);
  if (!config) {
    return null;
  }

  return <MatomoAnalytics matomoUrl={config.url} siteId={config.siteId} />;
}
