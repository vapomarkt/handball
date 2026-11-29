import type {
  CalendarEntry,
  CalendarOAuthCapabilitiesDTO,
  CalendarPersonalDutySource,
  CalendarPersonalEventSource,
  CalendarPreferencesDTO,
  CalendarSelectableTeamDTO,
  ExternalCalendarConnectionStatus,
  ExternalCalendarProvider,
} from "../schemas/calendar";
import type { EventType } from "../schemas/event";

export interface UserCalendarSettingsRecord {
  id: string;
  userId: string;
  feedTokenHash: string;
  feedTokenEncrypted: string;
  preferences: CalendarPreferencesDTO;
  feedLastAccessedAt: Date | null;
  feedAccessCount: number;
  feedRotatedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface TeamCalendarFeedRecord {
  id: string;
  clubId: string;
  teamId: string;
  teamName: string;
  clubName: string;
  teamUsesResin: boolean;
  isEnabled: boolean;
  feedTokenHash: string;
  feedTokenEncrypted: string;
  includeTraining: boolean;
  includeMatch: boolean;
  includeTournament: boolean;
  includeClubEvent: boolean;
  blockFromMeetingTime: boolean;
  lastAccessedAt: Date | null;
  createdByUserId: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface ExternalCalendarConnectionRecord {
  id: string;
  userId: string;
  provider: ExternalCalendarProvider;
  status: ExternalCalendarConnectionStatus;
  externalAccountEmail: string | null;
  externalCalendarId: string | null;
  externalCalendarName: string;
  accessTokenEncrypted: string;
  refreshTokenEncrypted: string | null;
  tokenExpiresAt: Date | null;
  grantedScopes: string | null;
  lastSyncedAt: Date | null;
  lastSyncError: string | null;
  consecutiveErrors: number;
  syncedEventCount: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface ExternalCalendarEventMappingRecord {
  id: string;
  connectionId: string;
  sourceKey: string;
  externalEventId: string;
  contentHash: string;
  lastSyncedAt: Date;
}

export interface CalendarOAuthStateRecord {
  id: string;
  stateHash: string;
  userId: string;
  provider: ExternalCalendarProvider;
  codeVerifierEncrypted: string;
  returnTarget: "web" | "mobile";
  expiresAt: Date;
}

export interface PersonalCalendarDataset {
  userId: string;
  userName: string;
  availableTeams: CalendarSelectableTeamDTO[];
  events: CalendarPersonalEventSource[];
  duties: CalendarPersonalDutySource[];
}

export interface TeamPublicEventSource {
  id: string;
  teamId: string;
  teamName: string;
  clubName: string;
  teamUsesResin: boolean;
  type: EventType;
  title: string;
  description: string | null;
  startAt: Date;
  endAt: Date | null;
  meetingAt: Date | null;
  isCancelled: boolean;
  updatedAt: Date;
  venue: {
    name: string;
    address: string | null;
    mapsUrl: string | null;
    latitude: number | null;
    longitude: number | null;
    resinPolicy: "RESIN_ALLOWED" | "RESIN_FORBIDDEN" | "WATER_SOLUBLE_ONLY" | "UNKNOWN";
  } | null;
  matchDetails: {
    opponentName: string;
    isHome: boolean;
    jerseyColor: string | null;
    jerseySetName: string | null;
    jerseySetColors: string | null;
    homeScoreFull: number | null;
    awayScoreFull: number | null;
    updatedAt: Date;
  } | null;
}

export interface CalendarRepository {
  findUserSettingsByUserId(
    userId: string
  ): Promise<UserCalendarSettingsRecord | null>;
  findUserSettingsByTokenHash(
    tokenHash: string
  ): Promise<UserCalendarSettingsRecord | null>;
  createUserSettings(input: {
    userId: string;
    feedTokenHash: string;
    feedTokenEncrypted: string;
  }): Promise<UserCalendarSettingsRecord>;
  updateUserPreferences(
    userId: string,
    preferences: Partial<CalendarPreferencesDTO>
  ): Promise<UserCalendarSettingsRecord>;
  rotateUserFeedToken(
    userId: string,
    feedTokenHash: string,
    feedTokenEncrypted: string,
    rotatedAt: Date
  ): Promise<UserCalendarSettingsRecord>;
  recordUserFeedAccess(userId: string, accessedAt: Date): Promise<void>;

  loadPersonalCalendarDataset(
    userId: string,
    window: { from: Date; to: Date }
  ): Promise<PersonalCalendarDataset>;
  loadSingleEventForUser(
    userId: string,
    teamId: string,
    eventId: string
  ): Promise<CalendarPersonalEventSource | null>;

  findTeamFeedByTeamId(teamId: string): Promise<TeamCalendarFeedRecord | null>;
  findTeamFeedByTokenHash(
    tokenHash: string
  ): Promise<TeamCalendarFeedRecord | null>;
  upsertTeamFeed(input: {
    clubId: string;
    teamId: string;
    createdByUserId: string;
    feedTokenHash: string;
    feedTokenEncrypted: string;
    isEnabled?: boolean;
    includeTraining?: boolean;
    includeMatch?: boolean;
    includeTournament?: boolean;
    includeClubEvent?: boolean;
    blockFromMeetingTime?: boolean;
  }): Promise<TeamCalendarFeedRecord>;
  rotateTeamFeedToken(
    teamId: string,
    feedTokenHash: string,
    feedTokenEncrypted: string
  ): Promise<TeamCalendarFeedRecord>;
  recordTeamFeedAccess(teamId: string, accessedAt: Date): Promise<void>;
  loadTeamPublicEvents(
    teamId: string,
    window: { from: Date; to: Date }
  ): Promise<TeamPublicEventSource[]>;

  listConnectionsByUserId(
    userId: string
  ): Promise<ExternalCalendarConnectionRecord[]>;
  findConnectionById(
    connectionId: string
  ): Promise<ExternalCalendarConnectionRecord | null>;
  findConnectionByUserAndProvider(
    userId: string,
    provider: ExternalCalendarProvider
  ): Promise<ExternalCalendarConnectionRecord | null>;
  listActiveConnectionIdsForUsers(userIds: string[]): Promise<string[]>;
  listActiveConnectionIdsForTeam(teamId: string): Promise<string[]>;
  listAllActiveConnectionIds(): Promise<string[]>;
  upsertConnection(input: {
    userId: string;
    provider: ExternalCalendarProvider;
    status: ExternalCalendarConnectionStatus;
    externalAccountEmail: string | null;
    externalCalendarId?: string | null;
    externalCalendarName?: string;
    accessTokenEncrypted: string;
    refreshTokenEncrypted: string | null;
    tokenExpiresAt: Date | null;
    grantedScopes: string | null;
  }): Promise<ExternalCalendarConnectionRecord>;
  updateConnectionState(
    connectionId: string,
    patch: {
      status?: ExternalCalendarConnectionStatus;
      externalCalendarId?: string | null;
      externalAccountEmail?: string | null;
      accessTokenEncrypted?: string;
      refreshTokenEncrypted?: string | null;
      tokenExpiresAt?: Date | null;
      lastSyncedAt?: Date | null;
      lastSyncError?: string | null;
      consecutiveErrors?: number;
    }
  ): Promise<ExternalCalendarConnectionRecord>;
  deleteConnection(connectionId: string): Promise<void>;

  listMappingsByConnectionId(
    connectionId: string
  ): Promise<ExternalCalendarEventMappingRecord[]>;
  upsertMapping(input: {
    connectionId: string;
    sourceKey: string;
    externalEventId: string;
    contentHash: string;
    lastSyncedAt: Date;
  }): Promise<void>;
  deleteMappingsBySourceKeys(
    connectionId: string,
    sourceKeys: string[]
  ): Promise<void>;
  deleteAllMappings(connectionId: string): Promise<void>;

  createOAuthState(input: {
    stateHash: string;
    userId: string;
    provider: ExternalCalendarProvider;
    codeVerifierEncrypted: string;
    returnTarget: "web" | "mobile";
    expiresAt: Date;
  }): Promise<void>;
  consumeOAuthState(stateHash: string): Promise<CalendarOAuthStateRecord | null>;
  deleteExpiredOAuthStates(now: Date): Promise<number>;
}

export interface CalendarCryptoPort {
  encryptSecret(plaintext: string): string;
  decryptSecret(payload: string): string;
  generateOpaqueToken(bytes?: number): string;
  hashToken(rawToken: string): string;
  generatePkcePair(): { codeVerifier: string; codeChallenge: string };
}

export interface ExternalCalendarOAuthTokenResponse {
  accessToken: string;
  refreshToken: string | null;
  expiresAt: Date | null;
  scope: string | null;
  accountEmail: string | null;
}

export class ExternalCalendarApiError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number,
    public readonly code:
      | "AUTH_REVOKED"
      | "CALENDAR_NOT_FOUND"
      | "EVENT_NOT_FOUND"
      | "RATE_LIMITED"
      | "PROVIDER_ERROR"
  ) {
    super(message);
    this.name = "ExternalCalendarApiError";
  }
}

export interface ExternalCalendarProviderClient {
  readonly provider: ExternalCalendarProvider;
  isConfigured(): boolean;
  buildAuthorizationUrl(params: {
    redirectUri: string;
    state: string;
    codeChallenge: string;
  }): string;
  exchangeAuthorizationCode(params: {
    code: string;
    redirectUri: string;
    codeVerifier: string;
  }): Promise<ExternalCalendarOAuthTokenResponse>;
  refreshAccessToken(params: {
    refreshToken: string;
  }): Promise<ExternalCalendarOAuthTokenResponse>;
  revokeToken?(token: string): Promise<void>;
  ensureDedicatedCalendar(params: {
    accessToken: string;
    existingCalendarId: string | null;
    calendarName: string;
  }): Promise<{ calendarId: string; created: boolean }>;
  deleteDedicatedCalendar(params: {
    accessToken: string;
    calendarId: string;
  }): Promise<void>;
  createEvent(params: {
    accessToken: string;
    calendarId: string;
    entry: CalendarEntry;
  }): Promise<{ externalEventId: string }>;
  updateEvent(params: {
    accessToken: string;
    calendarId: string;
    externalEventId: string;
    entry: CalendarEntry;
  }): Promise<void>;
  deleteEvent(params: {
    accessToken: string;
    calendarId: string;
    externalEventId: string;
  }): Promise<void>;
}

export interface ShortNoticeEventChangePayload {
  eventId: string;
  teamId: string;
  changeKind: "CANCELLED" | "RESCHEDULED" | "VENUE_CHANGED";
  oldStartAt?: string | null;
  newStartAt?: string | null;
  oldVenueName?: string | null;
  newVenueName?: string | null;
}

export interface CalendarSyncTriggerPort {
  notifyTeamChanged(teamId: string): Promise<void>;
  notifyUsersChanged(userIds: string[]): Promise<void>;
  notifyShortNoticeEventChange(
    payload: ShortNoticeEventChangePayload
  ): Promise<void>;
}

export const NOOP_CALENDAR_SYNC_TRIGGER: CalendarSyncTriggerPort = {
  async notifyTeamChanged() {},
  async notifyUsersChanged() {},
  async notifyShortNoticeEventChange() {},
};

export interface CalendarProviderRegistry {
  get(
    provider: ExternalCalendarProvider
  ): ExternalCalendarProviderClient | null;
  getCapabilities(): CalendarOAuthCapabilitiesDTO;
}
