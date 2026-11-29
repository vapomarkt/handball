import {
  ExternalCalendarApiError,
  ExternalCalendarOAuthTokenResponse,
  ExternalCalendarProviderClient,
} from "@/domain/adapters/calendar-repositories";
import type { CalendarEntry } from "@/domain/schemas/calendar";

const MS_AUTH_URL =
  "https://login.microsoftonline.com/common/oauth2/v2.0/authorize";
const MS_TOKEN_URL =
  "https://login.microsoftonline.com/common/oauth2/v2.0/token";
const MS_GRAPH_API = "https://graph.microsoft.com/v1.0";

// Unterstützt sowohl persönliche Outlook.com-Konten als auch Microsoft 365 Berufskonten
const MS_SCOPES = [
  "offline_access",
  "openid",
  "email",
  "Calendars.ReadWrite",
].join(" ");

function decodeJwtEmail(idToken: string | undefined): string | null {
  if (!idToken) return null;
  const parts = idToken.split(".");
  if (parts.length < 2) return null;
  try {
    const payload = JSON.parse(
      Buffer.from(parts[1], "base64url").toString("utf-8")
    ) as { email?: unknown; preferred_username?: unknown };
    if (typeof payload.email === "string") return payload.email;
    if (typeof payload.preferred_username === "string") {
      return payload.preferred_username;
    }
    return null;
  } catch {
    return null;
  }
}

function toGraphUtcDateTime(date: Date): string {
  // Microsoft Graph erwartet YYYY-MM-DDTHH:mm:ss ohne "Z" bei timeZone: "UTC"
  return date.toISOString().replace(/\.\d{3}Z$/, "");
}

function toMicrosoftEventPayload(entry: CalendarEntry) {
  let showAs: "busy" | "tentative" | "free" = "busy";
  if (entry.busyState === "FREE" || entry.status === "CANCELLED") {
    showAs = "free";
  } else if (entry.status === "TENTATIVE") {
    showAs = "tentative";
  }

  return {
    subject: entry.title,
    body: {
      contentType: "text",
      content: entry.description,
    },
    start: {
      dateTime: toGraphUtcDateTime(entry.startAt),
      timeZone: "UTC",
    },
    end: {
      dateTime: toGraphUtcDateTime(entry.endAt),
      timeZone: "UTC",
    },
    location: {
      displayName: entry.location ?? "",
    },
    showAs,
    categories: entry.categories.slice(0, 3),
    isReminderOn:
      entry.reminderMinutes !== null &&
      entry.reminderMinutes > 0 &&
      entry.status !== "CANCELLED",
    ...(entry.reminderMinutes !== null && entry.reminderMinutes > 0
      ? { reminderMinutesBeforeStart: entry.reminderMinutes }
      : {}),
  };
}

export class MicrosoftCalendarAdapter implements ExternalCalendarProviderClient {
  readonly provider = "MICROSOFT" as const;

  constructor(private readonly fetchImpl: typeof fetch = fetch) {}

  private getCredentials() {
    return {
      clientId: process.env.MICROSOFT_CALENDAR_CLIENT_ID?.trim() ?? "",
      clientSecret: process.env.MICROSOFT_CALENDAR_CLIENT_SECRET?.trim() ?? "",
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
      response_mode: "query",
      scope: MS_SCOPES,
      prompt: "select_account",
      state: params.state,
      code_challenge: params.codeChallenge,
      code_challenge_method: "S256",
    });
    return `${MS_AUTH_URL}?${query.toString()}`;
  }

  async exchangeAuthorizationCode(params: {
    code: string;
    redirectUri: string;
    codeVerifier: string;
  }): Promise<ExternalCalendarOAuthTokenResponse> {
    const { clientId, clientSecret } = this.getCredentials();
    const res = await this.fetchImpl(MS_TOKEN_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code: params.code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: params.redirectUri,
        grant_type: "authorization_code",
        code_verifier: params.codeVerifier,
        scope: MS_SCOPES,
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
          "Microsoft-Anmeldung fehlgeschlagen.",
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
    const res = await this.fetchImpl(MS_TOKEN_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        refresh_token: params.refreshToken,
        client_id: clientId,
        client_secret: clientSecret,
        grant_type: "refresh_token",
        scope: MS_SCOPES,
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
          "Microsoft-Zugriffstoken konnte nicht erneuert werden.",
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

  private async graphRequest<T>(
    accessToken: string,
    path: string,
    init: RequestInit = {}
  ): Promise<T> {
    const res = await this.fetchImpl(`${MS_GRAPH_API}${path}`, {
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
      ? (JSON.parse(text) as { error?: { message?: string; code?: string } })
      : null;

    if (!res.ok) {
      const msg =
        json?.error?.message || `Microsoft Graph Fehler (HTTP ${res.status})`;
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
        await this.graphRequest(
          params.accessToken,
          `/me/calendars/${encodeURIComponent(params.existingCalendarId)}`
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

    const created = await this.graphRequest<{ id: string }>(
      params.accessToken,
      "/me/calendars",
      {
        method: "POST",
        body: JSON.stringify({
          name: params.calendarName,
          color: "lightOrange",
        }),
      }
    );

    return { calendarId: created.id, created: true };
  }

  async deleteDedicatedCalendar(params: {
    accessToken: string;
    calendarId: string;
  }): Promise<void> {
    try {
      await this.graphRequest(
        params.accessToken,
        `/me/calendars/${encodeURIComponent(params.calendarId)}`,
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
    const created = await this.graphRequest<{ id: string }>(
      params.accessToken,
      `/me/calendars/${encodeURIComponent(params.calendarId)}/events`,
      {
        method: "POST",
        body: JSON.stringify(toMicrosoftEventPayload(params.entry)),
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
    await this.graphRequest(
      params.accessToken,
      `/me/calendars/${encodeURIComponent(params.calendarId)}/events/${encodeURIComponent(params.externalEventId)}`,
      {
        method: "PATCH",
        body: JSON.stringify(toMicrosoftEventPayload(params.entry)),
      }
    );
  }

  async deleteEvent(params: {
    accessToken: string;
    calendarId: string;
    externalEventId: string;
  }): Promise<void> {
    await this.graphRequest(
      params.accessToken,
      `/me/calendars/${encodeURIComponent(params.calendarId)}/events/${encodeURIComponent(params.externalEventId)}`,
      { method: "DELETE" }
    );
  }
}
