import { BRANDING } from "@/config/branding";
import {
  ExternalCalendarApiError,
  ExternalCalendarOAuthTokenResponse,
  ExternalCalendarProviderClient,
} from "@/domain/adapters/calendar-repositories";
import type { CalendarEntry } from "@/domain/schemas/calendar";

const GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";
const GOOGLE_REVOKE_URL = "https://oauth2.googleapis.com/revoke";
const GOOGLE_CALENDAR_API = "https://www.googleapis.com/calendar/v3";

// Minimaler Scope: Zugriff ausschließlich auf den von ThrowOff selbst erstellten Unterkalender
const GOOGLE_SCOPES = [
  "https://www.googleapis.com/auth/calendar.app.created",
  "openid",
  "email",
].join(" ");

function decodeJwtEmail(idToken: string | undefined): string | null {
  if (!idToken) return null;
  const parts = idToken.split(".");
  if (parts.length < 2) return null;
  try {
    const payload = JSON.parse(
      Buffer.from(parts[1], "base64url").toString("utf-8")
    ) as { email?: unknown };
    return typeof payload.email === "string" ? payload.email : null;
  } catch {
    return null;
  }
}

function toGoogleEventPayload(entry: CalendarEntry) {
  return {
    summary: entry.title,
    description: entry.description,
    ...(entry.location ? { location: entry.location } : { location: "" }),
    start: {
      dateTime: entry.startAt.toISOString(),
      timeZone: "Europe/Berlin",
    },
    end: {
      dateTime: entry.endAt.toISOString(),
      timeZone: "Europe/Berlin",
    },
    transparency: entry.busyState === "FREE" ? "transparent" : "opaque",
    status: entry.status === "CANCELLED" ? "cancelled" : "confirmed",
    reminders:
      entry.reminderMinutes !== null && entry.reminderMinutes > 0
        ? {
            useDefault: false,
            overrides: [{ method: "popup", minutes: entry.reminderMinutes }],
          }
        : { useDefault: true },
    extendedProperties: {
      private: {
        throwoffSourceKey: entry.sourceKey,
        throwoffUid: entry.uid,
      },
    },
  };
}

export class GoogleCalendarAdapter implements ExternalCalendarProviderClient {
  readonly provider = "GOOGLE" as const;

  constructor(private readonly fetchImpl: typeof fetch = fetch) {}

  private getCredentials() {
    return {
      clientId: process.env.GOOGLE_CALENDAR_CLIENT_ID?.trim() ?? "",
      clientSecret: process.env.GOOGLE_CALENDAR_CLIENT_SECRET?.trim() ?? "",
    };
  }

  isConfigured(): boolean {
    const { clientId, clientSecret } = this.getCredentials();
    return clientId.length > 0 && clientSecret.length > 0;
  }

  buildAuthorizationUrl(params: {
    redirectUri: string;
    state: string;
    codeChallenge: string;
  }): string {
    const { clientId } = this.getCredentials();
    const query = new URLSearchParams({
      client_id: clientId,
      redirect_uri: params.redirectUri,
      response_type: "code",
      scope: GOOGLE_SCOPES,
      access_type: "offline",
      prompt: "consent",
      include_granted_scopes: "true",
      state: params.state,
      code_challenge: params.codeChallenge,
      code_challenge_method: "S256",
    });
    return `${GOOGLE_AUTH_URL}?${query.toString()}`;
  }

  async exchangeAuthorizationCode(params: {
    code: string;
    redirectUri: string;
    codeVerifier: string;
  }): Promise<ExternalCalendarOAuthTokenResponse> {
    const { clientId, clientSecret } = this.getCredentials();
    const res = await this.fetchImpl(GOOGLE_TOKEN_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code: params.code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: params.redirectUri,
        grant_type: "authorization_code",
        code_verifier: params.codeVerifier,
      }),
      signal: AbortSignal.timeout(15_000),
    });

    const data = (await res.json().catch(() => ({}))) as {
      access_token?: string;
      refresh_token?: string;
      expires_in?: number;
      scope?: string;
      id_token?: string;
      error?: string;
      error_description?: string;
    };

    if (!res.ok || !data.access_token) {
      throw new ExternalCalendarApiError(
        data.error_description ||
          data.error ||
          "Google-Anmeldung fehlgeschlagen.",
        res.status,
        data.error === "invalid_grant" ? "AUTH_REVOKED" : "PROVIDER_ERROR"
      );
    }

    return {
      accessToken: data.access_token,
      refreshToken: data.refresh_token ?? null,
      expiresAt:
        typeof data.expires_in === "number"
          ? new Date(Date.now() + data.expires_in * 1000)
          : null,
      scope: data.scope ?? null,
      accountEmail: decodeJwtEmail(data.id_token),
    };
  }

  async refreshAccessToken(params: {
    refreshToken: string;
  }): Promise<ExternalCalendarOAuthTokenResponse> {
    const { clientId, clientSecret } = this.getCredentials();
    const res = await this.fetchImpl(GOOGLE_TOKEN_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        refresh_token: params.refreshToken,
        client_id: clientId,
        client_secret: clientSecret,
        grant_type: "refresh_token",
      }),
      signal: AbortSignal.timeout(15_000),
    });

    const data = (await res.json().catch(() => ({}))) as {
      access_token?: string;
      refresh_token?: string;
      expires_in?: number;
      scope?: string;
      id_token?: string;
      error?: string;
      error_description?: string;
    };

    if (!res.ok || !data.access_token) {
      const revoked =
        res.status === 400 ||
        res.status === 401 ||
        data.error === "invalid_grant";
      throw new ExternalCalendarApiError(
        data.error_description ||
          "Google-Zugriffstoken konnte nicht erneuert werden.",
        res.status,
        revoked ? "AUTH_REVOKED" : "PROVIDER_ERROR"
      );
    }

    return {
      accessToken: data.access_token,
      refreshToken: data.refresh_token ?? null,
      expiresAt:
        typeof data.expires_in === "number"
          ? new Date(Date.now() + data.expires_in * 1000)
          : null,
      scope: data.scope ?? null,
      accountEmail: decodeJwtEmail(data.id_token),
    };
  }

  async revokeToken(token: string): Promise<void> {
    await this.fetchImpl(GOOGLE_REVOKE_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ token }),
      signal: AbortSignal.timeout(10_000),
    });
  }

  private async apiRequest<T>(
    accessToken: string,
    path: string,
    init: RequestInit = {}
  ): Promise<T> {
    const res = await this.fetchImpl(`${GOOGLE_CALENDAR_API}${path}`, {
      ...init,
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: "application/json",
        ...(init.body ? { "Content-Type": "application/json" } : {}),
        ...(init.headers as Record<string, string> | undefined),
      },
      signal: AbortSignal.timeout(15_000),
    });

    if (res.status === 204) {
      return undefined as T;
    }

    const text = await res.text();
    const json = text
      ? (JSON.parse(text) as { error?: { message?: string } })
      : null;

    if (!res.ok) {
      const msg =
        json?.error?.message || `Google Calendar API Fehler (HTTP ${res.status})`;
      if (res.status === 401) {
        throw new ExternalCalendarApiError(msg, res.status, "AUTH_REVOKED");
      }
      if (res.status === 404 || res.status === 410) {
        const isEventPath = path.includes("/events/");
        throw new ExternalCalendarApiError(
          msg,
          res.status,
          isEventPath ? "EVENT_NOT_FOUND" : "CALENDAR_NOT_FOUND"
        );
      }
      if (res.status === 429) {
        throw new ExternalCalendarApiError(msg, res.status, "RATE_LIMITED");
      }
      throw new ExternalCalendarApiError(msg, res.status, "PROVIDER_ERROR");
    }

    return json as T;
  }

  async ensureDedicatedCalendar(params: {
    accessToken: string;
    existingCalendarId: string | null;
    calendarName: string;
  }): Promise<{ calendarId: string; created: boolean }> {
    if (params.existingCalendarId) {
      try {
        await this.apiRequest(
          params.accessToken,
          `/calendars/${encodeURIComponent(params.existingCalendarId)}`
        );
        return { calendarId: params.existingCalendarId, created: false };
      } catch (err) {
        if (
          !(
            err instanceof ExternalCalendarApiError &&
            err.code === "CALENDAR_NOT_FOUND"
          )
        ) {
          throw err;
        }
      }
    }

    const created = await this.apiRequest<{ id: string }>(
      params.accessToken,
      "/calendars",
      {
        method: "POST",
        body: JSON.stringify({
          summary: params.calendarName,
          description: `Automatisch synchronisierte Termine aus ${BRANDING.appName}`,
          timeZone: "Europe/Berlin",
        }),
      }
    );

    // Best-effort Markenfarbe (#D95D24) für den ThrowOff-Unterkalender setzen
    await this.apiRequest(
      params.accessToken,
      `/users/me/calendarList/${encodeURIComponent(created.id)}?colorRgbFormat=true`,
      {
        method: "PATCH",
        body: JSON.stringify({
          backgroundColor: BRANDING.colors.primaryHex,
          foregroundColor: "#ffffff",
          selected: true,
        }),
      }
    ).catch(() => {});

    return { calendarId: created.id, created: true };
  }

  async deleteDedicatedCalendar(params: {
    accessToken: string;
    calendarId: string;
  }): Promise<void> {
    try {
      await this.apiRequest(
        params.accessToken,
        `/calendars/${encodeURIComponent(params.calendarId)}`,
        { method: "DELETE" }
      );
    } catch (err) {
      if (
        err instanceof ExternalCalendarApiError &&
        err.code === "CALENDAR_NOT_FOUND"
      ) {
        return;
      }
      throw err;
    }
  }

  async createEvent(params: {
    accessToken: string;
    calendarId: string;
    entry: CalendarEntry;
  }): Promise<{ externalEventId: string }> {
    const created = await this.apiRequest<{ id: string }>(
      params.accessToken,
      `/calendars/${encodeURIComponent(params.calendarId)}/events`,
      {
        method: "POST",
        body: JSON.stringify(toGoogleEventPayload(params.entry)),
      }
    );
    return { externalEventId: created.id };
  }

  async updateEvent(params: {
    accessToken: string;
    calendarId: string;
    externalEventId: string;
    entry: CalendarEntry;
  }): Promise<void> {
    await this.apiRequest(
      params.accessToken,
      `/calendars/${encodeURIComponent(params.calendarId)}/events/${encodeURIComponent(params.externalEventId)}`,
      {
        method: "PATCH",
        body: JSON.stringify(toGoogleEventPayload(params.entry)),
      }
    );
  }

  async deleteEvent(params: {
    accessToken: string;
    calendarId: string;
    externalEventId: string;
  }): Promise<void> {
    await this.apiRequest(
      params.accessToken,
      `/calendars/${encodeURIComponent(params.calendarId)}/events/${encodeURIComponent(params.externalEventId)}`,
      { method: "DELETE" }
    );
  }
}
