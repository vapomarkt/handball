import { BRANDING } from "../../config/branding";
import {
  CalendarCryptoPort,
  CalendarProviderRegistry,
  CalendarRepository,
  ExternalCalendarApiError,
  ExternalCalendarConnectionRecord,
  ExternalCalendarProviderClient,
} from "../adapters/calendar-repositories";
import { DomainError } from "../errors";
import { ViewerContext } from "../policies/rbac";
import {
  CalendarSyncRunResult,
  DEFAULT_CALENDAR_PREFERENCES,
  EXTERNAL_CALENDAR_PROVIDER_LABELS,
  ExternalCalendarProvider,
} from "../schemas/calendar";
import { projectPersonalCalendarEntries } from "./calendar-projection";

const OAUTH_STATE_TTL_MS = 10 * 60 * 1000;
const TOKEN_REFRESH_BUFFER_MS = 5 * 60 * 1000;
const OAUTH_SYNC_PAST_DAYS = 14;
const OAUTH_SYNC_FUTURE_DAYS = 365;

function buildOAuthCallbackUrl(
  appBaseUrl: string,
  provider: ExternalCalendarProvider
): string {
  const cleanBase = appBaseUrl.replace(/\/+$/, "");
  return `${cleanBase}/api/v1/me/calendar/oauth/${provider.toLowerCase()}/callback`;
}

export interface StartCalendarOAuthResult {
  authUrl: string;
  provider: ExternalCalendarProvider;
}

export interface CompleteCalendarOAuthResult {
  connectionId: string;
  provider: ExternalCalendarProvider;
  returnTarget: "web" | "mobile";
  syncResult: CalendarSyncRunResult;
}

export class CalendarSyncService {
  constructor(
    private readonly calendarRepo: CalendarRepository,
    private readonly crypto: CalendarCryptoPort,
    private readonly providerRegistry: CalendarProviderRegistry
  ) {}

  private requireProviderClient(
    provider: ExternalCalendarProvider
  ): ExternalCalendarProviderClient {
    const client = this.providerRegistry.get(provider);
    if (!client || !client.isConfigured()) {
      throw DomainError.validation(
        `${EXTERNAL_CALENDAR_PROVIDER_LABELS[provider]} ist auf diesem Server aktuell nicht für die direkte Echtzeit-Verbindung konfiguriert.`
      );
    }
    return client;
  }

  async startOAuthFlow(params: {
    viewer: ViewerContext;
    provider: ExternalCalendarProvider;
    appBaseUrl: string;
    returnTarget: "web" | "mobile";
    now?: Date;
  }): Promise<StartCalendarOAuthResult> {
    const client = this.requireProviderClient(params.provider);
    const now = params.now ?? new Date();
    const state = this.crypto.generateOpaqueToken(24);
    const pkce = this.crypto.generatePkcePair();

    await this.calendarRepo.createOAuthState({
      stateHash: this.crypto.hashToken(state),
      userId: params.viewer.userId,
      provider: params.provider,
      codeVerifierEncrypted: this.crypto.encryptSecret(pkce.codeVerifier),
      returnTarget: params.returnTarget,
      expiresAt: new Date(now.getTime() + OAUTH_STATE_TTL_MS),
    });

    const redirectUri = buildOAuthCallbackUrl(
      params.appBaseUrl,
      params.provider
    );
    const authUrl = client.buildAuthorizationUrl({
      redirectUri,
      state,
      codeChallenge: pkce.codeChallenge,
    });

    return { authUrl, provider: params.provider };
  }

  async completeOAuthCallback(params: {
    provider: ExternalCalendarProvider;
    code: string;
    state: string;
    appBaseUrl: string;
    now?: Date;
  }): Promise<CompleteCalendarOAuthResult> {
    const client = this.requireProviderClient(params.provider);
    const now = params.now ?? new Date();

    const stateRecord = await this.calendarRepo.consumeOAuthState(
      this.crypto.hashToken(params.state)
    );
    if (
      !stateRecord ||
      stateRecord.provider !== params.provider ||
      stateRecord.expiresAt.getTime() < now.getTime()
    ) {
      throw DomainError.validation(
        "Die Kalender-Anmeldung ist abgelaufen oder ungültig. Bitte versuche es erneut."
      );
    }

    const codeVerifier = this.crypto.decryptSecret(
      stateRecord.codeVerifierEncrypted
    );
    const redirectUri = buildOAuthCallbackUrl(
      params.appBaseUrl,
      params.provider
    );

    const tokenRes = await client.exchangeAuthorizationCode({
      code: params.code,
      redirectUri,
      codeVerifier,
    });

    const existing = await this.calendarRepo.findConnectionByUserAndProvider(
      stateRecord.userId,
      params.provider
    );

    const refreshTokenEncrypted = tokenRes.refreshToken
      ? this.crypto.encryptSecret(tokenRes.refreshToken)
      : existing?.refreshTokenEncrypted ?? null;

    const connection = await this.calendarRepo.upsertConnection({
      userId: stateRecord.userId,
      provider: params.provider,
      status: "ACTIVE",
      externalAccountEmail:
        tokenRes.accountEmail ?? existing?.externalAccountEmail ?? null,
      externalCalendarId: existing?.externalCalendarId ?? null,
      externalCalendarName: existing?.externalCalendarName ?? BRANDING.appName,
      accessTokenEncrypted: this.crypto.encryptSecret(tokenRes.accessToken),
      refreshTokenEncrypted,
      tokenExpiresAt: tokenRes.expiresAt,
      grantedScopes: tokenRes.scope ?? existing?.grantedScopes ?? null,
    });

    // Nutzer-Kalender-Settings anlegen, falls noch nicht vorhanden
    const existingSettings = await this.calendarRepo.findUserSettingsByUserId(
      stateRecord.userId
    );
    if (!existingSettings) {
      const rawToken = this.crypto.generateOpaqueToken(32);
      await this.calendarRepo.createUserSettings({
        userId: stateRecord.userId,
        feedTokenHash: this.crypto.hashToken(rawToken),
        feedTokenEncrypted: this.crypto.encryptSecret(rawToken),
      });
    }

    const syncResult = await this.syncConnection(
      connection.id,
      params.appBaseUrl,
      now
    );

    return {
      connectionId: connection.id,
      provider: params.provider,
      returnTarget: stateRecord.returnTarget,
      syncResult,
    };
  }

  private async ensureValidAccessToken(
    connection: ExternalCalendarConnectionRecord,
    client: ExternalCalendarProviderClient,
    now: Date
  ): Promise<string> {
    const needsRefresh =
      connection.tokenExpiresAt !== null &&
      connection.tokenExpiresAt.getTime() <=
        now.getTime() + TOKEN_REFRESH_BUFFER_MS;

    if (!needsRefresh) {
      return this.crypto.decryptSecret(connection.accessTokenEncrypted);
    }

    if (!connection.refreshTokenEncrypted) {
      throw new ExternalCalendarApiError(
        "Zugriffstoken abgelaufen – bitte neu verbinden.",
        401,
        "AUTH_REVOKED"
      );
    }

    const refreshToken = this.crypto.decryptSecret(
      connection.refreshTokenEncrypted
    );
    const refreshed = await client.refreshAccessToken({ refreshToken });
    const nextRefreshEncrypted = refreshed.refreshToken
      ? this.crypto.encryptSecret(refreshed.refreshToken)
      : connection.refreshTokenEncrypted;

    await this.calendarRepo.updateConnectionState(connection.id, {
      accessTokenEncrypted: this.crypto.encryptSecret(refreshed.accessToken),
      refreshTokenEncrypted: nextRefreshEncrypted,
      tokenExpiresAt: refreshed.expiresAt,
      ...(refreshed.accountEmail
        ? { externalAccountEmail: refreshed.accountEmail }
        : {}),
    });

    return refreshed.accessToken;
  }

  /**
   * Idempotenter Diff-Sync einer einzelnen externen Kalender-Verbindung:
   * - Stellt dedizierten Unterkalender "ThrowOff" sicher (Recovery bei manueller Löschung)
   * - Erstellt neue Events, aktualisiert nur geänderte Events (`contentHash`), entfernt verwaiste Events
   */
  async syncConnection(
    connectionId: string,
    appBaseUrl: string,
    now = new Date()
  ): Promise<CalendarSyncRunResult> {
    const connection = await this.calendarRepo.findConnectionById(connectionId);
    if (!connection) {
      throw DomainError.notFound("Kalender-Verbindung nicht gefunden.");
    }

    const client = this.providerRegistry.get(connection.provider);
    if (!client || !client.isConfigured()) {
      return {
        connectionId: connection.id,
        provider: connection.provider,
        created: 0,
        updated: 0,
        deleted: 0,
        unchanged: 0,
        totalDesired: 0,
        status: connection.status,
        error: "Anbieter ist auf dem Server nicht konfiguriert.",
      };
    }

    if (connection.status === "DISCONNECTED") {
      return {
        connectionId: connection.id,
        provider: connection.provider,
        created: 0,
        updated: 0,
        deleted: 0,
        unchanged: 0,
        totalDesired: 0,
        status: "DISCONNECTED",
        error: null,
      };
    }

    try {
      const accessToken = await this.ensureValidAccessToken(
        connection,
        client,
        now
      );

      let calendarId = connection.externalCalendarId;
      let existingMappings = await this.calendarRepo.listMappingsByConnectionId(
        connection.id
      );

      const ensured = await client.ensureDedicatedCalendar({
        accessToken,
        existingCalendarId: calendarId,
        calendarName: connection.externalCalendarName || BRANDING.appName,
      });

      if (ensured.created || ensured.calendarId !== calendarId) {
        calendarId = ensured.calendarId;
        await this.calendarRepo.updateConnectionState(connection.id, {
          externalCalendarId: calendarId,
        });
        if (ensured.created && existingMappings.length > 0) {
          // Unterkalender wurde neu angelegt (z. B. nach manuellem Löschen) -> Mappings sauber zurücksetzen
          await this.calendarRepo.deleteAllMappings(connection.id);
          existingMappings = [];
        }
      }

      const [settings, dataset] = await Promise.all([
        this.calendarRepo.findUserSettingsByUserId(connection.userId),
        this.calendarRepo.loadPersonalCalendarDataset(connection.userId, {
          from: new Date(
            now.getTime() - OAUTH_SYNC_PAST_DAYS * 24 * 60 * 60 * 1000
          ),
          to: new Date(
            now.getTime() + OAUTH_SYNC_FUTURE_DAYS * 24 * 60 * 60 * 1000
          ),
        }),
      ]);

      const preferences = settings?.preferences ?? DEFAULT_CALENDAR_PREFERENCES;
      const desiredEntries = projectPersonalCalendarEntries({
        events: dataset.events,
        duties: dataset.duties,
        preferences,
        appBaseUrl,
        distinctTeamCount: dataset.availableTeams.length,
      });

      const mappingByKey = new Map(
        existingMappings.map((m) => [m.sourceKey, m])
      );
      const desiredKeys = new Set(desiredEntries.map((e) => e.sourceKey));

      let created = 0;
      let updated = 0;
      let deleted = 0;
      let unchanged = 0;

      for (const entry of desiredEntries) {
        const existing = mappingByKey.get(entry.sourceKey);
        if (!existing) {
          const res = await client.createEvent({
            accessToken,
            calendarId: calendarId!,
            entry,
          });
          await this.calendarRepo.upsertMapping({
            connectionId: connection.id,
            sourceKey: entry.sourceKey,
            externalEventId: res.externalEventId,
            contentHash: entry.contentHash,
            lastSyncedAt: now,
          });
          created += 1;
          continue;
        }

        if (existing.contentHash === entry.contentHash) {
          unchanged += 1;
          continue;
        }

        try {
          await client.updateEvent({
            accessToken,
            calendarId: calendarId!,
            externalEventId: existing.externalEventId,
            entry,
          });
          await this.calendarRepo.upsertMapping({
            connectionId: connection.id,
            sourceKey: entry.sourceKey,
            externalEventId: existing.externalEventId,
            contentHash: entry.contentHash,
            lastSyncedAt: now,
          });
          updated += 1;
        } catch (err) {
          if (
            err instanceof ExternalCalendarApiError &&
            err.code === "EVENT_NOT_FOUND"
          ) {
            const res = await client.createEvent({
              accessToken,
              calendarId: calendarId!,
              entry,
            });
            await this.calendarRepo.upsertMapping({
              connectionId: connection.id,
              sourceKey: entry.sourceKey,
              externalEventId: res.externalEventId,
              contentHash: entry.contentHash,
              lastSyncedAt: now,
            });
            created += 1;
          } else {
            throw err;
          }
        }
      }

      const staleKeys: string[] = [];
      for (const mapping of existingMappings) {
        if (desiredKeys.has(mapping.sourceKey)) continue;
        try {
          await client.deleteEvent({
            accessToken,
            calendarId: calendarId!,
            externalEventId: mapping.externalEventId,
          });
        } catch (err) {
          if (
            !(
              err instanceof ExternalCalendarApiError &&
              (err.code === "EVENT_NOT_FOUND" ||
                err.code === "CALENDAR_NOT_FOUND")
            )
          ) {
            throw err;
          }
        }
        staleKeys.push(mapping.sourceKey);
        deleted += 1;
      }

      if (staleKeys.length > 0) {
        await this.calendarRepo.deleteMappingsBySourceKeys(
          connection.id,
          staleKeys
        );
      }

      await this.calendarRepo.updateConnectionState(connection.id, {
        status: "ACTIVE",
        lastSyncedAt: now,
        lastSyncError: null,
        consecutiveErrors: 0,
      });

      return {
        connectionId: connection.id,
        provider: connection.provider,
        created,
        updated,
        deleted,
        unchanged,
        totalDesired: desiredEntries.length,
        status: "ACTIVE",
        error: null,
      };
    } catch (error) {
      const isAuthRevoked =
        error instanceof ExternalCalendarApiError &&
        error.code === "AUTH_REVOKED";
      const nextStatus = isAuthRevoked ? "REAUTH_REQUIRED" : "ERROR";
      const message = isAuthRevoked
        ? "Die Berechtigung wurde widerrufen oder ist abgelaufen. Bitte verbinde deinen Kalender erneut."
        : error instanceof Error
          ? error.message
          : "Unbekannter Fehler bei der Kalender-Synchronisation.";

      await this.calendarRepo.updateConnectionState(connection.id, {
        status: nextStatus,
        lastSyncError: message.slice(0, 500),
        consecutiveErrors: connection.consecutiveErrors + 1,
      });

      return {
        connectionId: connection.id,
        provider: connection.provider,
        created: 0,
        updated: 0,
        deleted: 0,
        unchanged: 0,
        totalDesired: 0,
        status: nextStatus,
        error: message,
      };
    }
  }

  async syncUserProvider(
    viewer: ViewerContext,
    provider: ExternalCalendarProvider,
    appBaseUrl: string
  ): Promise<CalendarSyncRunResult> {
    const connection = await this.calendarRepo.findConnectionByUserAndProvider(
      viewer.userId,
      provider
    );
    if (!connection) {
      throw DomainError.notFound(
        `${EXTERNAL_CALENDAR_PROVIDER_LABELS[provider]} ist aktuell nicht verbunden.`
      );
    }
    return this.syncConnection(connection.id, appBaseUrl);
  }

  async disconnectProvider(
    viewer: ViewerContext,
    provider: ExternalCalendarProvider,
    deleteRemoteCalendar: boolean
  ): Promise<{ disconnected: true; remoteCalendarDeleted: boolean }> {
    const connection = await this.calendarRepo.findConnectionByUserAndProvider(
      viewer.userId,
      provider
    );
    if (!connection) {
      return { disconnected: true, remoteCalendarDeleted: false };
    }

    const client = this.providerRegistry.get(provider);
    let remoteCalendarDeleted = false;

    if (client && client.isConfigured()) {
      try {
        const accessToken = await this.ensureValidAccessToken(
          connection,
          client,
          new Date()
        );
        if (deleteRemoteCalendar && connection.externalCalendarId) {
          await client.deleteDedicatedCalendar({
            accessToken,
            calendarId: connection.externalCalendarId,
          });
          remoteCalendarDeleted = true;
        }
        if (client.revokeToken) {
          const tokenToRevoke = connection.refreshTokenEncrypted
            ? this.crypto.decryptSecret(connection.refreshTokenEncrypted)
            : accessToken;
          await client.revokeToken(tokenToRevoke).catch(() => {});
        }
      } catch {
        // Best-effort beim Trennen: lokale Verbindung wird in jedem Fall sauber entfernt.
      }
    }

    await this.calendarRepo.deleteConnection(connection.id);
    return { disconnected: true, remoteCalendarDeleted };
  }
}
