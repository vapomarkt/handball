import { BRANDING } from "../../config/branding";
import {
  CalendarCryptoPort,
  CalendarProviderRegistry,
  CalendarRepository,
  CalendarSyncTriggerPort,
  ExternalCalendarConnectionRecord,
  NOOP_CALENDAR_SYNC_TRIGGER,
  TeamCalendarFeedRecord,
  UserCalendarSettingsRecord,
} from "../adapters/calendar-repositories";
import { TeamRepository } from "../adapters/repositories";
import { DomainError } from "../errors";
import { canViewTeam, isTeamStaff, ViewerContext } from "../policies/rbac";
import {
  buildCalendarSubscribeUrls,
  CalendarSettingsResponseDTO,
  ExternalCalendarConnectionDTO,
  TeamCalendarShareDTO,
  UpdateCalendarPreferencesSchema,
  UpdateTeamCalendarShareSchema,
} from "../schemas/calendar";
import {
  projectPersonalCalendarEntries,
  projectSingleEventCalendarEntry,
  projectTeamPublicCalendarEntries,
} from "./calendar-projection";
import { computeIcalEtag, generateIcalCalendar } from "./ical-generator";

const PERSONAL_FEED_PAST_DAYS = 30;
const PERSONAL_FEED_FUTURE_DAYS = 365;
const ACCESS_TOUCH_THROTTLE_MS = 5 * 60 * 1000;

function stripIcsSuffix(rawToken: string): string {
  return rawToken.trim().replace(/\.ics$/i, "");
}

function toConnectionDTO(
  c: ExternalCalendarConnectionRecord
): ExternalCalendarConnectionDTO {
  return {
    id: c.id,
    provider: c.provider,
    status: c.status,
    externalAccountEmail: c.externalAccountEmail,
    externalCalendarName: c.externalCalendarName,
    lastSyncedAt: c.lastSyncedAt ? c.lastSyncedAt.toISOString() : null,
    lastSyncError: c.lastSyncError,
    consecutiveErrors: c.consecutiveErrors,
    syncedEventCount: c.syncedEventCount,
  };
}

function buildFeedWindow(
  now: Date,
  pastDays = PERSONAL_FEED_PAST_DAYS,
  futureDays = PERSONAL_FEED_FUTURE_DAYS
): { from: Date; to: Date } {
  return {
    from: new Date(now.getTime() - pastDays * 24 * 60 * 60 * 1000),
    to: new Date(now.getTime() + futureDays * 24 * 60 * 60 * 1000),
  };
}

function slugifyFilename(value: string): string {
  const normalized = value
    .toLowerCase()
    .replace(/ä/g, "ae")
    .replace(/ö/g, "oe")
    .replace(/ü/g, "ue")
    .replace(/ß/g, "ss")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return normalized.slice(0, 60) || "termin";
}

export interface GeneratedIcalFeedResult {
  ics: string;
  etag: string;
  filename: string;
  calendarName: string;
  entryCount: number;
}

export class CalendarService {
  constructor(
    private readonly calendarRepo: CalendarRepository,
    private readonly teams: TeamRepository,
    private readonly crypto: CalendarCryptoPort,
    private readonly providerRegistry: CalendarProviderRegistry,
    private readonly syncTrigger: CalendarSyncTriggerPort = NOOP_CALENDAR_SYNC_TRIGGER
  ) {}

  private async ensureUserSettings(
    userId: string
  ): Promise<UserCalendarSettingsRecord> {
    const existing = await this.calendarRepo.findUserSettingsByUserId(userId);
    if (existing) return existing;

    const rawToken = this.crypto.generateOpaqueToken(32);
    return this.calendarRepo.createUserSettings({
      userId,
      feedTokenHash: this.crypto.hashToken(rawToken),
      feedTokenEncrypted: this.crypto.encryptSecret(rawToken),
    });
  }

  private buildSettingsDTO(params: {
    settings: UserCalendarSettingsRecord;
    availableTeams: CalendarSettingsResponseDTO["availableTeams"];
    connections: ExternalCalendarConnectionRecord[];
    appBaseUrl: string;
  }): CalendarSettingsResponseDTO {
    const rawToken = this.crypto.decryptSecret(
      params.settings.feedTokenEncrypted
    );
    const urls = buildCalendarSubscribeUrls({
      appBaseUrl: params.appBaseUrl,
      path: `/api/calendar/feed/${encodeURIComponent(rawToken)}.ics`,
      calendarName: `${BRANDING.appName} Termine`,
    });
    const connectionDTOs = params.connections.map(toConnectionDTO);
    const hasActiveOAuth = connectionDTOs.some((c) => c.status === "ACTIVE");
    const hasActiveCalendar =
      hasActiveOAuth || params.settings.feedLastAccessedAt !== null;

    return {
      preferences: params.settings.preferences,
      urls,
      feedLastAccessedAt: params.settings.feedLastAccessedAt
        ? params.settings.feedLastAccessedAt.toISOString()
        : null,
      feedAccessCount: params.settings.feedAccessCount,
      feedRotatedAt: params.settings.feedRotatedAt
        ? params.settings.feedRotatedAt.toISOString()
        : null,
      availableTeams: params.availableTeams,
      connections: connectionDTOs,
      capabilities: this.providerRegistry.getCapabilities(),
      hasActiveCalendar,
    };
  }

  async getOrCreateMyCalendarSettings(
    viewer: ViewerContext,
    appBaseUrl: string
  ): Promise<CalendarSettingsResponseDTO> {
    const settings = await this.ensureUserSettings(viewer.userId);
    const [dataset, connections] = await Promise.all([
      this.calendarRepo.loadPersonalCalendarDataset(
        viewer.userId,
        buildFeedWindow(new Date(), 1, 1)
      ),
      this.calendarRepo.listConnectionsByUserId(viewer.userId),
    ]);

    return this.buildSettingsDTO({
      settings,
      availableTeams: dataset.availableTeams,
      connections,
      appBaseUrl,
    });
  }

  async updateMyCalendarPreferences(
    viewer: ViewerContext,
    rawInput: unknown,
    appBaseUrl: string
  ): Promise<CalendarSettingsResponseDTO> {
    const parsed = UpdateCalendarPreferencesSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw DomainError.validation(
        "Ungültige Kalender-Einstellungen.",
        parsed.error.flatten().fieldErrors
      );
    }

    await this.ensureUserSettings(viewer.userId);
    const dataset = await this.calendarRepo.loadPersonalCalendarDataset(
      viewer.userId,
      buildFeedWindow(new Date(), 1, 1)
    );

    const allowedTeamIds = new Set(dataset.availableTeams.map((t) => t.teamId));
    const sanitizedPatch = { ...parsed.data };
    if (sanitizedPatch.selectedTeamIds) {
      sanitizedPatch.selectedTeamIds = Array.from(
        new Set(
          sanitizedPatch.selectedTeamIds.filter((id) => allowedTeamIds.has(id))
        )
      );
    }

    const updated = await this.calendarRepo.updateUserPreferences(
      viewer.userId,
      sanitizedPatch
    );
    const connections = await this.calendarRepo.listConnectionsByUserId(
      viewer.userId
    );

    // Filteränderung stößt sofort einen Diff-Sync für aktive OAuth-Verbindungen an
    await this.syncTrigger.notifyUsersChanged([viewer.userId]);

    return this.buildSettingsDTO({
      settings: updated,
      availableTeams: dataset.availableTeams,
      connections,
      appBaseUrl,
    });
  }

  async rotateMyFeedToken(
    viewer: ViewerContext,
    appBaseUrl: string
  ): Promise<CalendarSettingsResponseDTO> {
    await this.ensureUserSettings(viewer.userId);
    const rawToken = this.crypto.generateOpaqueToken(32);
    const updated = await this.calendarRepo.rotateUserFeedToken(
      viewer.userId,
      this.crypto.hashToken(rawToken),
      this.crypto.encryptSecret(rawToken),
      new Date()
    );
    const [dataset, connections] = await Promise.all([
      this.calendarRepo.loadPersonalCalendarDataset(
        viewer.userId,
        buildFeedWindow(new Date(), 1, 1)
      ),
      this.calendarRepo.listConnectionsByUserId(viewer.userId),
    ]);

    return this.buildSettingsDTO({
      settings: updated,
      availableTeams: dataset.availableTeams,
      connections,
      appBaseUrl,
    });
  }

  async getPersonalFeedByRawToken(
    rawTokenParam: string,
    appBaseUrl: string,
    now = new Date()
  ): Promise<GeneratedIcalFeedResult> {
    const cleanToken = stripIcsSuffix(rawTokenParam);
    if (!cleanToken || cleanToken.length < 16) {
      throw DomainError.notFound("Kalender-Feed nicht gefunden.");
    }

    const tokenHash = this.crypto.hashToken(cleanToken);
    const settings =
      await this.calendarRepo.findUserSettingsByTokenHash(tokenHash);
    if (!settings) {
      throw DomainError.notFound("Kalender-Feed nicht gefunden oder erneuert.");
    }

    const dataset = await this.calendarRepo.loadPersonalCalendarDataset(
      settings.userId,
      buildFeedWindow(now)
    );

    const entries = projectPersonalCalendarEntries({
      events: dataset.events,
      duties: dataset.duties,
      preferences: settings.preferences,
      appBaseUrl,
      distinctTeamCount: dataset.availableTeams.length,
    });

    const calendarName =
      dataset.availableTeams.length === 1
        ? `${BRANDING.appName} – ${dataset.availableTeams[0].teamName}`
        : `${BRANDING.appName} Termine`;

    const ics = generateIcalCalendar(
      {
        calendarName,
        description: `Persönlicher Handball-Kalender von ${BRANDING.appName}`,
        now,
      },
      entries
    );

    if (
      !settings.feedLastAccessedAt ||
      now.getTime() - settings.feedLastAccessedAt.getTime() >=
        ACCESS_TOUCH_THROTTLE_MS
    ) {
      await this.calendarRepo.recordUserFeedAccess(settings.userId, now);
    }

    return {
      ics,
      etag: computeIcalEtag(ics),
      filename: "throwoff-termine.ics",
      calendarName,
      entryCount: entries.length,
    };
  }

  async exportSingleEventIcs(
    viewer: ViewerContext,
    teamId: string,
    eventId: string,
    appBaseUrl: string,
    now = new Date()
  ): Promise<GeneratedIcalFeedResult> {
    const team = await this.teams.findById(teamId);
    if (!team) {
      throw DomainError.notFound("Mannschaft nicht gefunden.");
    }
    if (!canViewTeam(viewer, team.id, team.clubId)) {
      throw DomainError.forbidden("Kein Zugriff auf diese Mannschaft.");
    }

    const [eventSource, settings] = await Promise.all([
      this.calendarRepo.loadSingleEventForUser(viewer.userId, teamId, eventId),
      this.calendarRepo.findUserSettingsByUserId(viewer.userId),
    ]);
    if (!eventSource) {
      throw DomainError.notFound("Termin nicht gefunden.");
    }

    const entry = projectSingleEventCalendarEntry({
      event: eventSource,
      blockFromMeetingTime: settings?.preferences.blockFromMeetingTime ?? true,
      reminderMinutes: settings?.preferences.reminderMinutes ?? null,
      appBaseUrl,
    });

    const ics = generateIcalCalendar(
      {
        calendarName: `${BRANDING.appName} – ${eventSource.teamName}`,
        now,
      },
      [entry]
    );

    return {
      ics,
      etag: computeIcalEtag(ics),
      filename: `${slugifyFilename(eventSource.title)}.ics`,
      calendarName: entry.title,
      entryCount: 1,
    };
  }

  private buildTeamShareDTO(
    record: TeamCalendarFeedRecord,
    appBaseUrl: string
  ): TeamCalendarShareDTO {
    const rawToken = this.crypto.decryptSecret(record.feedTokenEncrypted);
    const urls = record.isEnabled
      ? buildCalendarSubscribeUrls({
          appBaseUrl,
          path: `/api/calendar/team/${encodeURIComponent(rawToken)}.ics`,
          calendarName: `${record.teamName} (${record.clubName})`,
        })
      : null;

    return {
      teamId: record.teamId,
      teamName: record.teamName,
      clubName: record.clubName,
      isEnabled: record.isEnabled,
      includeTraining: record.includeTraining,
      includeMatch: record.includeMatch,
      includeTournament: record.includeTournament,
      includeClubEvent: record.includeClubEvent,
      blockFromMeetingTime: record.blockFromMeetingTime,
      lastAccessedAt: record.lastAccessedAt
        ? record.lastAccessedAt.toISOString()
        : null,
      urls,
    };
  }

  async getTeamCalendarShare(
    viewer: ViewerContext,
    teamId: string,
    appBaseUrl: string
  ): Promise<TeamCalendarShareDTO> {
    const team = await this.teams.findById(teamId);
    if (!team) {
      throw DomainError.notFound("Mannschaft nicht gefunden.");
    }
    if (!isTeamStaff(viewer, team.id, team.clubId)) {
      throw DomainError.forbidden(
        "Nur Trainer, Betreuer und Admins können den Team-Kalender verwalten."
      );
    }

    let feed = await this.calendarRepo.findTeamFeedByTeamId(team.id);
    if (!feed) {
      const rawToken = this.crypto.generateOpaqueToken(32);
      feed = await this.calendarRepo.upsertTeamFeed({
        clubId: team.clubId,
        teamId: team.id,
        createdByUserId: viewer.userId,
        feedTokenHash: this.crypto.hashToken(rawToken),
        feedTokenEncrypted: this.crypto.encryptSecret(rawToken),
        isEnabled: false,
      });
    }

    return this.buildTeamShareDTO(feed, appBaseUrl);
  }

  async updateTeamCalendarShare(
    viewer: ViewerContext,
    teamId: string,
    rawInput: unknown,
    appBaseUrl: string
  ): Promise<TeamCalendarShareDTO> {
    const team = await this.teams.findById(teamId);
    if (!team) {
      throw DomainError.notFound("Mannschaft nicht gefunden.");
    }
    if (!isTeamStaff(viewer, team.id, team.clubId)) {
      throw DomainError.forbidden(
        "Nur Trainer, Betreuer und Admins können den Team-Kalender verwalten."
      );
    }

    const parsed = UpdateTeamCalendarShareSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw DomainError.validation(
        "Ungültige Team-Kalender-Einstellungen.",
        parsed.error.flatten().fieldErrors
      );
    }

    const existing = await this.calendarRepo.findTeamFeedByTeamId(team.id);
    const rawToken = existing
      ? this.crypto.decryptSecret(existing.feedTokenEncrypted)
      : this.crypto.generateOpaqueToken(32);

    const saved = await this.calendarRepo.upsertTeamFeed({
      clubId: team.clubId,
      teamId: team.id,
      createdByUserId: viewer.userId,
      feedTokenHash: existing
        ? existing.feedTokenHash
        : this.crypto.hashToken(rawToken),
      feedTokenEncrypted: existing
        ? existing.feedTokenEncrypted
        : this.crypto.encryptSecret(rawToken),
      ...parsed.data,
    });

    return this.buildTeamShareDTO(saved, appBaseUrl);
  }

  async rotateTeamFeedToken(
    viewer: ViewerContext,
    teamId: string,
    appBaseUrl: string
  ): Promise<TeamCalendarShareDTO> {
    const team = await this.teams.findById(teamId);
    if (!team) {
      throw DomainError.notFound("Mannschaft nicht gefunden.");
    }
    if (!isTeamStaff(viewer, team.id, team.clubId)) {
      throw DomainError.forbidden(
        "Nur Trainer, Betreuer und Admins können den Team-Kalender erneuern."
      );
    }

    const rawToken = this.crypto.generateOpaqueToken(32);
    const existing = await this.calendarRepo.findTeamFeedByTeamId(team.id);
    const saved = existing
      ? await this.calendarRepo.rotateTeamFeedToken(
          team.id,
          this.crypto.hashToken(rawToken),
          this.crypto.encryptSecret(rawToken)
        )
      : await this.calendarRepo.upsertTeamFeed({
          clubId: team.clubId,
          teamId: team.id,
          createdByUserId: viewer.userId,
          feedTokenHash: this.crypto.hashToken(rawToken),
          feedTokenEncrypted: this.crypto.encryptSecret(rawToken),
          isEnabled: false,
        });

    return this.buildTeamShareDTO(saved, appBaseUrl);
  }

  async getTeamPublicFeedByRawToken(
    rawTokenParam: string,
    appBaseUrl: string,
    now = new Date()
  ): Promise<GeneratedIcalFeedResult> {
    const cleanToken = stripIcsSuffix(rawTokenParam);
    if (!cleanToken || cleanToken.length < 16) {
      throw DomainError.notFound("Team-Kalender nicht gefunden.");
    }

    const tokenHash = this.crypto.hashToken(cleanToken);
    const feed = await this.calendarRepo.findTeamFeedByTokenHash(tokenHash);
    if (!feed || !feed.isEnabled) {
      throw DomainError.notFound("Team-Kalender nicht gefunden oder deaktiviert.");
    }

    const events = await this.calendarRepo.loadTeamPublicEvents(
      feed.teamId,
      buildFeedWindow(now)
    );
    const entries = projectTeamPublicCalendarEntries({
      events,
      includeTraining: feed.includeTraining,
      includeMatch: feed.includeMatch,
      includeTournament: feed.includeTournament,
      includeClubEvent: feed.includeClubEvent,
      blockFromMeetingTime: feed.blockFromMeetingTime,
      appBaseUrl,
    });

    const calendarName = `${feed.teamName} – ${feed.clubName}`;
    const ics = generateIcalCalendar(
      {
        calendarName,
        description: `Offizieller Mannschafts-Spielplan (${feed.clubName})`,
        now,
      },
      entries
    );

    if (
      !feed.lastAccessedAt ||
      now.getTime() - feed.lastAccessedAt.getTime() >= ACCESS_TOUCH_THROTTLE_MS
    ) {
      await this.calendarRepo.recordTeamFeedAccess(feed.teamId, now);
    }

    return {
      ics,
      etag: computeIcalEtag(ics),
      filename: `${slugifyFilename(feed.teamName)}-spielplan.ics`,
      calendarName,
      entryCount: entries.length,
    };
  }
}
