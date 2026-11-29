import { BRANDING } from "@/config/branding";
import {
  CalendarProviderRegistry,
  ExternalCalendarProviderClient,
} from "@/domain/adapters/calendar-repositories";
import type {
  CalendarOAuthCapabilitiesDTO,
  ExternalCalendarProvider,
} from "@/domain/schemas/calendar";
import { GoogleCalendarAdapter } from "./google-calendar-adapter";
import { MicrosoftCalendarAdapter } from "./microsoft-calendar-adapter";

export class DefaultCalendarProviderRegistry
  implements CalendarProviderRegistry
{
  private readonly providers = new Map<
    ExternalCalendarProvider,
    ExternalCalendarProviderClient
  >();

  constructor(clients: ExternalCalendarProviderClient[]) {
    for (const client of clients) {
      this.providers.set(client.provider, client);
    }
  }

  get(
    provider: ExternalCalendarProvider
  ): ExternalCalendarProviderClient | null {
    return this.providers.get(provider) ?? null;
  }

  getCapabilities(): CalendarOAuthCapabilitiesDTO {
    return {
      googleOAuthEnabled: Boolean(this.providers.get("GOOGLE")?.isConfigured()),
      microsoftOAuthEnabled: Boolean(
        this.providers.get("MICROSOFT")?.isConfigured()
      ),
    };
  }
}

export function createDefaultCalendarProviderRegistry(): CalendarProviderRegistry {
  return new DefaultCalendarProviderRegistry([
    new GoogleCalendarAdapter(),
    new MicrosoftCalendarAdapter(),
  ]);
}

/**
 * Ermittelt die kanonische öffentliche Basis-URL für Feed-, Deep- & OAuth-Callback-Links.
 * Priorisiert `NEXT_PUBLIC_APP_URL` / `BETTER_AUTH_URL` (Hetzner-Produktion) und fällt
 * bei lokalen Aufrufen optional auf den Request-Origin zurück.
 */
export function resolveCalendarAppBaseUrl(request?: Request): string {
  const configured =
    process.env.NEXT_PUBLIC_APP_URL?.trim() ||
    process.env.BETTER_AUTH_URL?.trim();
  if (configured) {
    return configured.replace(/\/+$/, "");
  }
  if (request) {
    try {
      return new URL(request.url).origin.replace(/\/+$/, "");
    } catch {
      // ignore
    }
  }
  return BRANDING.url;
}
