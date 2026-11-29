import { describe, expect, it, vi } from "vitest";
import {
  CalendarOAuthStateRecord,
  CalendarProviderRegistry,
  CalendarRepository,
  ExternalCalendarApiError,
  ExternalCalendarConnectionRecord,
  ExternalCalendarEventMappingRecord,
  ExternalCalendarProviderClient,
  PersonalCalendarDataset,
  TeamCalendarFeedRecord,
  TeamPublicEventSource,
  UserCalendarSettingsRecord,
} from "@/domain/adapters/calendar-repositories";
import type { TeamRepository } from "@/domain/adapters/repositories";
import type { ViewerContext } from "@/domain/policies/rbac";
import {
  CalendarPersonalEventSource,
  CalendarPreferencesDTO,
  DEFAULT_CALENDAR_PREFERENCES,
  ExternalCalendarProvider,
} from "@/domain/schemas/calendar";
import { CalendarService } from "@/domain/services/calendar-service";
import { CalendarSyncService } from "@/domain/services/calendar-sync-service";
import {
  decryptSecret,
  encryptSecret,
  generateOpaqueToken,
  generatePkcePair,
  hashToken,
} from "@/infrastructure/security/secret-box";

const cryptoPort = {
  encryptSecret: (p: string) => encryptSecret(p, "test-master-secret-32-bytes-long!"),
  decryptSecret: (c: string) => decryptSecret(c, "test-master-secret-32-bytes-long!"),
  generateOpaqueToken,
  hashToken,
  generatePkcePair,
};

function createInMemoryCalendarRepo(initialEvents: CalendarPersonalEventSource[]) {
  const settingsByUser = new Map<string, UserCalendarSettingsRecord>();
  const teamFeeds = new Map<string, TeamCalendarFeedRecord>();
  const connections = new Map<string, ExternalCalendarConnectionRecord>();
  const mappings = new Map<string, ExternalCalendarEventMappingRecord[]>();
  const oauthStates = new Map<string, CalendarOAuthStateRecord>();
  let datasetEvents = [...initialEvents];
  let teamMembershipsActive = true;

  const repo: CalendarRepository = {
    async findUserSettingsByUserId(userId) {
      return settingsByUser.get(userId) ?? null;
    },
    async findUserSettingsByTokenHash(tokenHash) {
      return (
        Array.from(settingsByUser.values()).find(
          (s) => s.feedTokenHash === tokenHash
        ) ?? null
      );
    },
    async createUserSettings(input) {
      const rec: UserCalendarSettingsRecord = {
        id: `set-${input.userId}`,
        userId: input.userId,
        feedTokenHash: input.feedTokenHash,
        feedTokenEncrypted: input.feedTokenEncrypted,
        preferences: { ...DEFAULT_CALENDAR_PREFERENCES },
        feedLastAccessedAt: null,
        feedAccessCount: 0,
        feedRotatedAt: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      settingsByUser.set(input.userId, rec);
      return rec;
    },
    async updateUserPreferences(userId, patch: Partial<CalendarPreferencesDTO>) {
      const current = settingsByUser.get(userId)!;
      const next: UserCalendarSettingsRecord = {
        ...current,
        preferences: { ...current.preferences, ...patch },
        updatedAt: new Date(),
      };
      settingsByUser.set(userId, next);
      return next;
    },
    async rotateUserFeedToken(userId, feedTokenHash, feedTokenEncrypted, rotatedAt) {
      const current = settingsByUser.get(userId)!;
      const next: UserCalendarSettingsRecord = {
        ...current,
        feedTokenHash,
        feedTokenEncrypted,
        feedRotatedAt: rotatedAt,
        updatedAt: new Date(),
      };
      settingsByUser.set(userId, next);
      return next;
    },
    async recordUserFeedAccess(userId, accessedAt) {
      const current = settingsByUser.get(userId);
      if (current) {
        current.feedLastAccessedAt = accessedAt;
        current.feedAccessCount += 1;
      }
    },
    async loadPersonalCalendarDataset(userId): Promise<PersonalCalendarDataset> {
      return {
        userId,
        userName: "Max Muster",
        availableTeams: teamMembershipsActive
          ? [
              {
                teamId: "team-1",
                teamName: "1. Herren",
                clubName: "HSG Test",
                relationLabel: "Spieler",
              },
            ]
          : [],
        events: teamMembershipsActive ? datasetEvents : [],
        duties: [],
      };
    },
    async loadSingleEventForUser(_userId, _teamId, eventId) {
      return datasetEvents.find((e) => e.id === eventId) ?? null;
    },
    async findTeamFeedByTeamId(teamId) {
      return teamFeeds.get(teamId) ?? null;
    },
    async findTeamFeedByTokenHash(tokenHash) {
      return (
        Array.from(teamFeeds.values()).find(
          (f) => f.feedTokenHash === tokenHash
        ) ?? null
      );
    },
    async upsertTeamFeed(input) {
      const existing = teamFeeds.get(input.teamId);
      const rec: TeamCalendarFeedRecord = {
        id: existing?.id ?? `tf-${input.teamId}`,
        clubId: input.clubId,
        teamId: input.teamId,
        teamName: "1. Herren",
        clubName: "HSG Test",
        teamUsesResin: true,
        isEnabled: input.isEnabled ?? existing?.isEnabled ?? false,
        feedTokenHash: input.feedTokenHash,
        feedTokenEncrypted: input.feedTokenEncrypted,
        includeTraining: input.includeTraining ?? existing?.includeTraining ?? false,
        includeMatch: input.includeMatch ?? existing?.includeMatch ?? true,
        includeTournament: input.includeTournament ?? existing?.includeTournament ?? true,
        includeClubEvent: input.includeClubEvent ?? existing?.includeClubEvent ?? true,
        blockFromMeetingTime:
          input.blockFromMeetingTime ?? existing?.blockFromMeetingTime ?? false,
        lastAccessedAt: existing?.lastAccessedAt ?? null,
        createdByUserId: input.createdByUserId,
        createdAt: existing?.createdAt ?? new Date(),
        updatedAt: new Date(),
      };
      teamFeeds.set(input.teamId, rec);
      return rec;
    },
    async rotateTeamFeedToken(teamId, feedTokenHash, feedTokenEncrypted) {
      const existing = teamFeeds.get(teamId)!;
      const next = { ...existing, feedTokenHash, feedTokenEncrypted };
      teamFeeds.set(teamId, next);
      return next;
    },
    async recordTeamFeedAccess(teamId, accessedAt) {
      const existing = teamFeeds.get(teamId);
      if (existing) existing.lastAccessedAt = accessedAt;
    },
    async loadTeamPublicEvents(): Promise<TeamPublicEventSource[]> {
      return datasetEvents.map((e) => ({
        id: e.id,
        teamId: e.teamId,
        teamName: e.teamName,
        clubName: e.clubName,
        teamUsesResin: e.teamUsesResin,
        type: e.type,
        title: e.title,
        description: e.description,
        startAt: e.startAt,
        endAt: e.endAt,
        meetingAt: e.meetingAt,
        isCancelled: e.isCancelled,
        updatedAt: e.updatedAt,
        venue: e.venue,
        matchDetails: e.matchDetails,
      }));
    },
    async listConnectionsByUserId(userId) {
      return Array.from(connections.values())
        .filter((c) => c.userId === userId)
        .map((c) => ({
          ...c,
          syncedEventCount: (mappings.get(c.id) ?? []).length,
        }));
    },
    async findConnectionById(id) {
      const c = connections.get(id);
      return c
        ? { ...c, syncedEventCount: (mappings.get(c.id) ?? []).length }
        : null;
    },
    async findConnectionByUserAndProvider(userId, provider) {
      const c = Array.from(connections.values()).find(
        (x) => x.userId === userId && x.provider === provider
      );
      return c
        ? { ...c, syncedEventCount: (mappings.get(c.id) ?? []).length }
        : null;
    },
    async listActiveConnectionIdsForUsers(userIds) {
      const set = new Set(userIds);
      return Array.from(connections.values())
        .filter((c) => set.has(c.userId) && c.status !== "DISCONNECTED")
        .map((c) => c.id);
    },
    async listActiveConnectionIdsForTeam() {
      return Array.from(connections.values()).map((c) => c.id);
    },
    async listAllActiveConnectionIds() {
      return Array.from(connections.values()).map((c) => c.id);
    },
    async upsertConnection(input) {
      const existing = Array.from(connections.values()).find(
        (c) => c.userId === input.userId && c.provider === input.provider
      );
      const rec: ExternalCalendarConnectionRecord = {
        id: existing?.id ?? `conn-${input.userId}-${input.provider}`,
        userId: input.userId,
        provider: input.provider,
        status: input.status,
        externalAccountEmail: input.externalAccountEmail,
        externalCalendarId:
          input.externalCalendarId ?? existing?.externalCalendarId ?? null,
        externalCalendarName:
          input.externalCalendarName ?? existing?.externalCalendarName ?? "ThrowOff",
        accessTokenEncrypted: input.accessTokenEncrypted,
        refreshTokenEncrypted: input.refreshTokenEncrypted,
        tokenExpiresAt: input.tokenExpiresAt,
        grantedScopes: input.grantedScopes,
        lastSyncedAt: existing?.lastSyncedAt ?? null,
        lastSyncError: null,
        consecutiveErrors: 0,
        syncedEventCount: (mappings.get(existing?.id ?? "") ?? []).length,
        createdAt: existing?.createdAt ?? new Date(),
        updatedAt: new Date(),
      };
      connections.set(rec.id, rec);
      return rec;
    },
    async updateConnectionState(connectionId, patch) {
      const existing = connections.get(connectionId)!;
      const next = { ...existing, ...patch, updatedAt: new Date() };
      connections.set(connectionId, next);
      return next;
    },
    async deleteConnection(connectionId) {
      connections.delete(connectionId);
      mappings.delete(connectionId);
    },
    async listMappingsByConnectionId(connectionId) {
      return [...(mappings.get(connectionId) ?? [])];
    },
    async upsertMapping(input) {
      const list = mappings.get(input.connectionId) ?? [];
      const idx = list.findIndex((m) => m.sourceKey === input.sourceKey);
      const rec: ExternalCalendarEventMappingRecord = {
        id: `map-${input.sourceKey}`,
        ...input,
      };
      if (idx >= 0) list[idx] = rec;
      else list.push(rec);
      mappings.set(input.connectionId, list);
    },
    async deleteMappingsBySourceKeys(connectionId, sourceKeys) {
      const set = new Set(sourceKeys);
      mappings.set(
        connectionId,
        (mappings.get(connectionId) ?? []).filter((m) => !set.has(m.sourceKey))
      );
    },
    async deleteAllMappings(connectionId) {
      mappings.set(connectionId, []);
    },
    async createOAuthState(input) {
      oauthStates.set(input.stateHash, { id: `st-${input.stateHash}`, ...input });
    },
    async consumeOAuthState(stateHash) {
      const rec = oauthStates.get(stateHash) ?? null;
      oauthStates.delete(stateHash);
      return rec;
    },
    async deleteExpiredOAuthStates() {
      return 0;
    },
  };

  return {
    repo,
    setEvents(next: CalendarPersonalEventSource[]) {
      datasetEvents = next;
    },
    setTeamMembershipsActive(active: boolean) {
      teamMembershipsActive = active;
    },
  };
}

const sampleViewer: ViewerContext = {
  userId: "user-1",
  email: "max@example.de",
  name: "Max Muster",
  image: null,
  memberships: [
    {
      memberId: "m-1",
      clubId: "club-1",
      teamId: "team-1",
      role: "COACH",
      roles: ["COACH", "PLAYER"],
      isClubAdmin: false,
    },
  ],
  linkedChildMemberIds: [],
  linkedChildTeamIds: [],
};

const sampleEvent: CalendarPersonalEventSource = {
  id: "ev-1",
  teamId: "team-1",
  teamName: "1. Herren",
  clubName: "HSG Test",
  teamUsesResin: true,
  type: "TRAINING",
  title: "Mannschaftstraining",
  description: null,
  startAt: new Date("2026-12-03T18:00:00.000Z"),
  endAt: new Date("2026-12-03T19:30:00.000Z"),
  meetingAt: null,
  isCancelled: false,
  updatedAt: new Date("2026-11-29T08:00:00.000Z"),
  venue: null,
  matchDetails: null,
  rsvps: [
    {
      memberId: "m-1",
      displayName: "Max Muster",
      isChild: false,
      status: "ACCEPTED",
      isNominated: false,
    },
  ],
  carpools: [],
  buffetContributions: [],
};

describe("Secret-Box Verschlüsselung & PKCE S256", () => {
  it("verschlüsselt und entschlüsselt Tokens authentifiziert (AES-256-GCM) und erzeugt PKCE S256", () => {
    const encrypted = cryptoPort.encryptSecret("super-geheimer-refresh-token");
    expect(encrypted.startsWith("v1:")).toBe(true);
    expect(encrypted).not.toContain("super-geheimer");
    expect(cryptoPort.decryptSecret(encrypted)).toBe("super-geheimer-refresh-token");

    // Manipulierter Ciphertext muss fehlschlagen (AuthTag-Prüfung)
    const tampered = `${encrypted.slice(0, -4)}AAAA`;
    expect(() => cryptoPort.decryptSecret(tampered)).toThrow();

    const pkce = generatePkcePair();
    expect(pkce.codeVerifier.length).toBeGreaterThanOrEqual(40);
    expect(pkce.codeChallenge.length).toBeGreaterThanOrEqual(40);
    expect(pkce.codeChallenge).not.toBe(pkce.codeVerifier);
  });
});

describe("CalendarService (Feed-Token-Rotation, Team-Austritt & Team-Share)", () => {
  it("invalidiert alte Feed-URL sofort nach Token-Rotation und entfernt Termine sofort nach Team-Austritt", async () => {
    const store = createInMemoryCalendarRepo([sampleEvent]);
    const teamRepoMock = {
      findById: vi.fn().mockResolvedValue({
        id: "team-1",
        clubId: "club-1",
        name: "1. Herren",
      }),
    } as unknown as TeamRepository;

    const registry: CalendarProviderRegistry = {
      get: () => null,
      getCapabilities: () => ({
        googleOAuthEnabled: false,
        microsoftOAuthEnabled: false,
      }),
    };

    const service = new CalendarService(
      store.repo,
      teamRepoMock,
      cryptoPort,
      registry
    );

    const initial = await service.getOrCreateMyCalendarSettings(
      sampleViewer,
      "https://throwoff.app"
    );
    const oldToken = initial.urls.feedUrl.split("/").pop()!;

    const feed1 = await service.getPersonalFeedByRawToken(
      oldToken,
      "https://throwoff.app"
    );
    expect(feed1.entryCount).toBe(1);
    expect(feed1.ics).toContain("Mannschaftstraining");

    // Token rotieren -> alter Token schlägt sofort fehl
    const rotated = await service.rotateMyFeedToken(
      sampleViewer,
      "https://throwoff.app"
    );
    const newToken = rotated.urls.feedUrl.split("/").pop()!;
    expect(newToken).not.toBe(oldToken);

    await expect(
      service.getPersonalFeedByRawToken(oldToken, "https://throwoff.app")
    ).rejects.toThrow(/nicht gefunden/i);

    // Nach Team-Austritt liefert der neue Token sofort 0 Termine dieses Teams aus
    store.setTeamMembershipsActive(false);
    const feedAfterLeave = await service.getPersonalFeedByRawToken(
      newToken,
      "https://throwoff.app"
    );
    expect(feedAfterLeave.entryCount).toBe(0);
    expect(feedAfterLeave.ics).not.toContain("Mannschaftstraining");
  });
});

describe("CalendarSyncService (Idempotenter OAuth-Diff-Sync & Recovery)", () => {
  it("erstellt Unterkalender, führt idempotenten Diff-Sync aus (0 Calls bei Unverändert, Update bei Änderung, Delete bei Absage) und räumt beim Disconnect auf", async () => {
    const store = createInMemoryCalendarRepo([sampleEvent]);

    let nextExtId = 1;
    const mockGoogleClient: ExternalCalendarProviderClient = {
      provider: "GOOGLE",
      isConfigured: () => true,
      buildAuthorizationUrl: ({ state }) => `https://accounts.google.com/auth?state=${state}`,
      exchangeAuthorizationCode: vi.fn().mockResolvedValue({
        accessToken: "acc-1",
        refreshToken: "ref-1",
        expiresAt: new Date(Date.now() + 3600_000),
        scope: "calendar.app.created",
        accountEmail: "max@gmail.com",
      }),
      refreshAccessToken: vi.fn().mockResolvedValue({
        accessToken: "acc-2",
        refreshToken: null,
        expiresAt: new Date(Date.now() + 3600_000),
        scope: "calendar.app.created",
        accountEmail: "max@gmail.com",
      }),
      revokeToken: vi.fn().mockResolvedValue(undefined),
      ensureDedicatedCalendar: vi.fn().mockImplementation(async ({ existingCalendarId }) => ({
        calendarId: existingCalendarId ?? "gcal-throwoff-1",
        created: !existingCalendarId,
      })),
      deleteDedicatedCalendar: vi.fn().mockResolvedValue(undefined),
      createEvent: vi.fn().mockImplementation(async () => ({
        externalEventId: `g-ev-${nextExtId++}`,
      })),
      updateEvent: vi.fn().mockResolvedValue(undefined),
      deleteEvent: vi.fn().mockResolvedValue(undefined),
    };

    const registry: CalendarProviderRegistry = {
      get: (p: ExternalCalendarProvider) =>
        p === "GOOGLE" ? mockGoogleClient : null,
      getCapabilities: () => ({
        googleOAuthEnabled: true,
        microsoftOAuthEnabled: false,
      }),
    };

    const syncService = new CalendarSyncService(store.repo, cryptoPort, registry);

    // 1. OAuth Start + Callback (inkl. Erst-Sync)
    const started = await syncService.startOAuthFlow({
      viewer: sampleViewer,
      provider: "GOOGLE",
      appBaseUrl: "https://throwoff.app",
      returnTarget: "web",
    });
    const state = new URL(started.authUrl).searchParams.get("state")!;

    const completed = await syncService.completeOAuthCallback({
      provider: "GOOGLE",
      code: "auth-code-123",
      state,
      appBaseUrl: "https://throwoff.app",
    });

    expect(completed.syncResult.created).toBe(1);
    expect(completed.syncResult.status).toBe("ACTIVE");
    expect(mockGoogleClient.ensureDedicatedCalendar).toHaveBeenCalledTimes(1);
    expect(mockGoogleClient.createEvent).toHaveBeenCalledTimes(1);

    // 2. Zweiter Sync ohne Änderungen -> 0 API-Writes!
    const run2 = await syncService.syncConnection(
      completed.connectionId,
      "https://throwoff.app"
    );
    expect(run2.created).toBe(0);
    expect(run2.updated).toBe(0);
    expect(run2.deleted).toBe(0);
    expect(run2.unchanged).toBe(1);

    // 3. Termin wird zeitlich verschoben -> genau 1 updateEvent
    store.setEvents([
      {
        ...sampleEvent,
        title: "Mannschaftstraining (Verlegt)",
        startAt: new Date("2026-12-03T18:30:00.000Z"),
      },
    ]);
    const run3 = await syncService.syncConnection(
      completed.connectionId,
      "https://throwoff.app"
    );
    expect(run3.updated).toBe(1);
    expect(mockGoogleClient.updateEvent).toHaveBeenCalledTimes(1);

    // 4. Spieler sagt Termin ab (hideDeclinedEvents=true Default) -> genau 1 deleteEvent!
    store.setEvents([
      {
        ...sampleEvent,
        rsvps: [{ ...sampleEvent.rsvps[0], status: "DECLINED" }],
      },
    ]);
    const run4 = await syncService.syncConnection(
      completed.connectionId,
      "https://throwoff.app"
    );
    expect(run4.deleted).toBe(1);
    expect(mockGoogleClient.deleteEvent).toHaveBeenCalledTimes(1);

    // 5. Disconnect mit deleteRemoteCalendar=true räumt Unterkalender sauber weg
    const disc = await syncService.disconnectProvider(sampleViewer, "GOOGLE", true);
    expect(disc.disconnected).toBe(true);
    expect(disc.remoteCalendarDeleted).toBe(true);
    expect(mockGoogleClient.deleteDedicatedCalendar).toHaveBeenCalledWith(
      expect.objectContaining({ calendarId: "gcal-throwoff-1" })
    );
  });

  it("setzt Status bei widerrufenem Refresh-Token sauber auf REAUTH_REQUIRED", async () => {
    const store = createInMemoryCalendarRepo([sampleEvent]);
    const conn = await store.repo.upsertConnection({
      userId: "user-1",
      provider: "MICROSOFT",
      status: "ACTIVE",
      externalAccountEmail: "max@outlook.de",
      externalCalendarId: "ms-cal-1",
      accessTokenEncrypted: cryptoPort.encryptSecret("expired-token"),
      refreshTokenEncrypted: cryptoPort.encryptSecret("revoked-refresh"),
      tokenExpiresAt: new Date(Date.now() - 60_000),
      grantedScopes: "Calendars.ReadWrite",
    });

    const mockMsClient: ExternalCalendarProviderClient = {
      provider: "MICROSOFT",
      isConfigured: () => true,
      buildAuthorizationUrl: () => "https://login.microsoftonline.com/auth",
      exchangeAuthorizationCode: vi.fn(),
      refreshAccessToken: vi
        .fn()
        .mockRejectedValue(
          new ExternalCalendarApiError("invalid_grant", 400, "AUTH_REVOKED")
        ),
      ensureDedicatedCalendar: vi.fn(),
      deleteDedicatedCalendar: vi.fn(),
      createEvent: vi.fn(),
      updateEvent: vi.fn(),
      deleteEvent: vi.fn(),
    };

    const syncService = new CalendarSyncService(store.repo, cryptoPort, {
      get: (p) => (p === "MICROSOFT" ? mockMsClient : null),
      getCapabilities: () => ({
        googleOAuthEnabled: false,
        microsoftOAuthEnabled: true,
      }),
    });

    const result = await syncService.syncConnection(
      conn.id,
      "https://throwoff.app"
    );
    expect(result.status).toBe("REAUTH_REQUIRED");
    expect(result.error).toContain("erneut");
  });
});
