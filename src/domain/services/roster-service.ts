import {
  CalendarSyncTriggerPort,
  NOOP_CALENDAR_SYNC_TRIGGER,
} from "../adapters/calendar-repositories";
import { LeagueDirectoryRepository } from "../adapters/league-directory-repository";
import {
  FetchTextFn,
  LeagueSyncRepository,
} from "../adapters/league-provider";
import { MemberRepository, TeamRepository } from "../adapters/repositories";
import { DomainError } from "../errors";
import { projectTeamMemberDTO } from "../policies/gdpr";
import {
  canDeleteMember,
  canManageRoster,
  canViewTeam,
  getMemberEditScope,
  isClubAdmin,
  ViewerContext,
} from "../policies/rbac";
import {
  getEffectiveRoles,
  getPrimaryMemberRole,
  hasMemberRole,
  normalizeMemberRoles,
  type AvailabilityStatus,
  type InjuryBodyArea,
  type InjuryTrainingCapability,
  type MemberRole,
} from "../schemas/handball";
import { LeagueAgeGroup } from "../schemas/league-catalog";
import {
  CreateTeamMemberSchema,
  NuligaRosterCandidateDTO,
  NuligaRosterImportResultDTO,
  NuligaRosterImportSchema,
  NuligaRosterPreviewResponseDTO,
  NuligaRosterPreviewSchema,
  SelfUpdateMemberSchema,
  TeamMemberEntity,
  TeamMemberResponseDTO,
  UpdateTeamMemberSchema,
} from "../schemas/member";
import {
  fetchNuligaTeamRoster,
  isAllowedNuligaUrl,
  normalizePlayerNameKey,
} from "./nuliga-opponent-players";

const YOUTH_AGE_GROUPS = new Set<LeagueAgeGroup>([
  "YOUTH_A",
  "YOUTH_B",
  "YOUTH_C",
  "YOUTH_D",
  "YOUTH_E",
  "YOUTH_F_MINI",
]);

function isYouthTeamAgeGroup(
  ageGroup: LeagueAgeGroup | null | undefined
): boolean {
  return Boolean(ageGroup && YOUTH_AGE_GROUPS.has(ageGroup));
}

function normalizeAvailabilityForCreate(
  input: ReturnType<typeof CreateTeamMemberSchema.parse>
) {
  if (input.availabilityStatus === "FIT") {
    return {
      ...input,
      injuryBodyArea: null,
      injuryCapability: null,
      medicalSportsBan: false,
      unavailableUntil: null,
    };
  }
  if (input.availabilityStatus === "UNAVAILABLE") {
    return {
      ...input,
      injuryBodyArea: null,
      injuryCapability: null,
      medicalSportsBan: false,
    };
  }
  return input;
}

function normalizeAvailabilityForUpdate<
  T extends {
    availabilityStatus?: AvailabilityStatus;
    injuryNote?: string | null;
    injuryBodyArea?: InjuryBodyArea | null;
    injuryCapability?: InjuryTrainingCapability | null;
    medicalSportsBan?: boolean;
    unavailableUntil?: string | null;
  },
>(existing: TeamMemberEntity, patch: T): T {
  const touchesAvailability =
    patch.availabilityStatus !== undefined ||
    patch.injuryBodyArea !== undefined ||
    patch.injuryCapability !== undefined ||
    patch.medicalSportsBan !== undefined ||
    patch.unavailableUntil !== undefined;
  if (!touchesAvailability) {
    return patch;
  }

  const nextStatus = patch.availabilityStatus ?? existing.availabilityStatus;
  const transitionedToFit =
    existing.availabilityStatus !== "FIT" && patch.availabilityStatus === "FIT";
  const transitionedFromInjuredToUnavailable =
    existing.availabilityStatus === "INJURED" &&
    patch.availabilityStatus === "UNAVAILABLE";

  if (nextStatus === "FIT") {
    return {
      ...patch,
      injuryBodyArea: null,
      injuryCapability: null,
      medicalSportsBan: false,
      unavailableUntil: null,
      ...(transitionedToFit && patch.injuryNote === undefined
        ? { injuryNote: null }
        : {}),
    };
  }

  if (nextStatus === "UNAVAILABLE") {
    return {
      ...patch,
      injuryBodyArea: null,
      injuryCapability: null,
      medicalSportsBan: false,
      ...(transitionedFromInjuredToUnavailable && patch.injuryNote === undefined
        ? { injuryNote: null }
        : {}),
    };
  }

  return patch;
}

export class RosterService {
  constructor(
    private readonly teams: TeamRepository,
    private readonly members: MemberRepository,
    private readonly leagueDirectory?: LeagueDirectoryRepository,
    private readonly leagueSync?: LeagueSyncRepository,
    private readonly fetchText?: FetchTextFn,
    private readonly calendarSyncTrigger: CalendarSyncTriggerPort = NOOP_CALENDAR_SYNC_TRIGGER
  ) {}

  async listRoster(
    viewer: ViewerContext,
    teamId: string
  ): Promise<TeamMemberResponseDTO[]> {
    const team = await this.teams.findById(teamId);
    if (!team) {
      throw DomainError.notFound("Mannschaft nicht gefunden.");
    }
    if (!canViewTeam(viewer, team.id, team.clubId)) {
      throw DomainError.forbidden("Kein Zugriff auf diesen Kader.");
    }

    const roster = await this.members.findByTeamId(teamId);
    return roster.map((member) => projectTeamMemberDTO(viewer, member));
  }

  async getMember(
    viewer: ViewerContext,
    teamId: string,
    memberId: string
  ): Promise<TeamMemberResponseDTO> {
    const member = await this.members.findById(memberId);
    if (!member || member.teamId !== teamId) {
      throw DomainError.notFound("Kader-Mitglied nicht gefunden.");
    }
    if (!canViewTeam(viewer, member.teamId, member.clubId)) {
      throw DomainError.forbidden("Kein Zugriff auf dieses Profil.");
    }
    return projectTeamMemberDTO(viewer, member);
  }

  async addMember(
    viewer: ViewerContext,
    teamId: string,
    rawInput: unknown
  ): Promise<TeamMemberResponseDTO> {
    const team = await this.teams.findById(teamId);
    if (!team) {
      throw DomainError.notFound("Mannschaft nicht gefunden.");
    }
    if (!canManageRoster(viewer, team.id, team.clubId)) {
      throw DomainError.forbidden(
        "Nur Trainer, Co-Trainer, Betreuer oder Vereins-Admins dürfen Spieler anlegen."
      );
    }

    const parsed = CreateTeamMemberSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw DomainError.validation(
        "Ungültige Spielerdaten.",
        parsed.error.flatten().fieldErrors
      );
    }

    const resolvedRoles = normalizeMemberRoles({
      roles: parsed.data.roles,
      role: parsed.data.role,
      isClubAdmin: parsed.data.isClubAdmin,
    });
    const wantsClubAdmin = resolvedRoles.includes("CLUB_ADMIN");
    if (wantsClubAdmin && !isClubAdmin(viewer, team.clubId)) {
      throw DomainError.forbidden(
        "Nur Vereins-Admins dürfen Vereins-Admin-Rechte vergeben."
      );
    }

    const primaryRole = getPrimaryMemberRole(
      resolvedRoles,
      parsed.data.roles ? null : parsed.data.role
    );

    const normalized = normalizeAvailabilityForCreate(parsed.data);

    const created = await this.members.create(team.clubId, team.id, {
      ...normalized,
      role: primaryRole,
      roles: resolvedRoles,
      isClubAdmin: wantsClubAdmin,
      userId: null, // Entkoppeltes Profil bis zum Claim-Flow
    });

    return projectTeamMemberDTO(viewer, created);
  }

  async previewNuligaRoster(
    viewer: ViewerContext,
    teamId: string,
    rawInput: unknown = {}
  ): Promise<NuligaRosterPreviewResponseDTO> {
    const team = await this.teams.findById(teamId);
    if (!team) {
      throw DomainError.notFound("Mannschaft nicht gefunden.");
    }
    if (!canManageRoster(viewer, team.id, team.clubId)) {
      throw DomainError.forbidden(
        "Nur Trainer, Co-Trainer, Betreuer oder Vereins-Admins dürfen Spielberichte aus nuLiga abrufen."
      );
    }
    if (!this.fetchText) {
      throw DomainError.conflict(
        "Der nuLiga-Abruf ist in dieser Umgebung nicht konfiguriert."
      );
    }

    const parsed = NuligaRosterPreviewSchema.safeParse(rawInput ?? {});
    if (!parsed.success) {
      throw DomainError.validation(
        "Ungültige nuLiga-URL.",
        parsed.error.flatten().fieldErrors
      );
    }

    const manualUrl = parsed.data.sourceUrl ?? null;
    if (manualUrl && !isAllowedNuligaUrl(manualUrl)) {
      throw DomainError.validation(
        "Bitte eine gültige nuLiga-URL (https://...liga.nu/...) eingeben.",
        { sourceUrl: ["Es werden nur nuLiga-URLs (*.liga.nu) unterstützt."] }
      );
    }

    let directReportUrl: string | null = null;
    let teamUrl: string | null = null;
    let groupUrl: string | null = null;
    let officialTeamName: string | null = team.leagueOfficialTeamName ?? null;
    let clubName: string | null = team.clubName ?? null;

    const assignUrl = (url: string | null | undefined) => {
      if (!url || !isAllowedNuligaUrl(url)) return;
      if (url.includes("groupMeetingReport")) {
        if (!directReportUrl) directReportUrl = url;
      } else if (url.includes("teamPortrait")) {
        if (!teamUrl) teamUrl = url;
      } else if (!groupUrl) {
        groupUrl = url;
      }
    };

    assignUrl(manualUrl);

    if (team.leagueGroupTeamId && this.leagueDirectory) {
      const groupTeam = await this.leagueDirectory.findGroupTeamById(
        team.leagueGroupTeamId
      );
      if (groupTeam) {
        if (!officialTeamName) officialTeamName = groupTeam.name;
        if (!clubName) clubName = groupTeam.clubName;
        if (!manualUrl) {
          assignUrl(groupTeam.externalUrl);
          assignUrl(groupTeam.group.externalUrl);
        }
      }
    }

    if (!directReportUrl && !teamUrl && !groupUrl && this.leagueSync) {
      const sources = await this.leagueSync.listSourcesByTeam(teamId);
      for (const src of sources) {
        if (src.teamNameMatch && !officialTeamName) {
          officialTeamName = src.teamNameMatch;
        }
        assignUrl(src.sourceUrl);
      }
    }

    const fetched = await fetchNuligaTeamRoster(this.fetchText, {
      teamName: team.name,
      officialTeamName,
      clubName,
      groupUrl,
      teamUrl,
      directReportUrl,
      maxMatchReports: parsed.data.maxMatchReports,
    });

    const existingRoster = await this.members.findByTeamId(teamId);
    const existingByNameKey = new Map<string, TeamMemberEntity>();
    for (const m of existingRoster) {
      existingByNameKey.set(
        normalizePlayerNameKey(`${m.firstName} ${m.lastName}`),
        m
      );
    }

    const toCandidateDto = (
      candidate: (typeof fetched.players)[number]
    ): NuligaRosterCandidateDTO => {
      const match = existingByNameKey.get(
        normalizePlayerNameKey(`${candidate.firstName} ${candidate.lastName}`)
      );
      return {
        ...candidate,
        alreadyInRoster: Boolean(match),
        existingMemberId: match?.id ?? null,
        existingMemberJerseyNumber: match?.jerseyNumber ?? null,
      };
    };

    return {
      resolvedTeamUrl: fetched.resolvedTeamUrl,
      resolvedGroupUrl: fetched.resolvedGroupUrl,
      reportsAnalyzed: fetched.reportsAnalyzed,
      anonymizedDetected: fetched.anonymizedDetected,
      defaultIsMinor: isYouthTeamAgeGroup(team.ageGroup),
      warning: fetched.warning,
      players: fetched.players.map(toCandidateDto),
      officials: fetched.officials.map(toCandidateDto),
    };
  }

  async importNuligaRoster(
    viewer: ViewerContext,
    teamId: string,
    rawInput: unknown
  ): Promise<NuligaRosterImportResultDTO> {
    const team = await this.teams.findById(teamId);
    if (!team) {
      throw DomainError.notFound("Mannschaft nicht gefunden.");
    }
    if (!canManageRoster(viewer, team.id, team.clubId)) {
      throw DomainError.forbidden(
        "Nur Trainer, Co-Trainer, Betreuer oder Vereins-Admins dürfen Kader-Profile importieren."
      );
    }

    const parsed = NuligaRosterImportSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw DomainError.validation(
        "Ungültige Import-Auswahl.",
        parsed.error.flatten().fieldErrors
      );
    }

    const viewerIsClubAdmin = isClubAdmin(viewer, team.clubId);
    for (const item of parsed.data.members) {
      if (item.role === "CLUB_ADMIN" && !viewerIsClubAdmin) {
        throw DomainError.forbidden(
          "Nur Vereins-Admins dürfen Mitglieder mit der Rolle Vereins-Admin anlegen."
        );
      }
    }

    const existingRoster = await this.members.findByTeamId(teamId);
    const existingByNameKey = new Map<string, TeamMemberEntity>();
    for (const m of existingRoster) {
      existingByNameKey.set(
        normalizePlayerNameKey(`${m.firstName} ${m.lastName}`),
        m
      );
    }

    const defaultIsMinor = isYouthTeamAgeGroup(team.ageGroup);
    const seenInBatch = new Set<string>();
    let createdCount = 0;
    let updatedCount = 0;
    let skippedCount = 0;
    const saved: TeamMemberResponseDTO[] = [];

    for (const item of parsed.data.members) {
      const nameKey = normalizePlayerNameKey(
        `${item.firstName} ${item.lastName}`
      );
      if (!nameKey || seenInBatch.has(nameKey)) {
        skippedCount += 1;
        continue;
      }
      seenInBatch.add(nameKey);

      const existing = existingByNameKey.get(nameKey);
      if (existing) {
        if (
          parsed.data.updateExistingJerseyNumbers &&
          existing.jerseyNumber === null &&
          item.jerseyNumber !== null &&
          item.jerseyNumber !== undefined
        ) {
          const updated = await this.members.update(existing.id, {
            jerseyNumber: item.jerseyNumber,
            phone: undefined,
          });
          existingByNameKey.set(nameKey, updated);
          saved.push(projectTeamMemberDTO(viewer, updated));
          updatedCount += 1;
        } else {
          skippedCount += 1;
        }
        continue;
      }

      const isMinor =
        item.role === "PLAYER"
          ? (item.isMinor ?? defaultIsMinor)
          : false;

      const created = await this.members.create(team.clubId, team.id, {
        firstName: item.firstName,
        lastName: item.lastName,
        role: item.role,
        roles: [item.role],
        isClubAdmin: item.role === "CLUB_ADMIN",
        jerseyNumber: item.role === "PLAYER" ? (item.jerseyNumber ?? null) : null,
        primaryPosition: null,
        secondaryPosition: null,
        throwingHand: null,
        availabilityStatus: "FIT",
        teamRoles: [],
        isMinor,
        passNumber: null,
        injuryNote: null,
        emergencyContact: null,
        email: null,
        phone: null,
        userId: null,
      });

      existingByNameKey.set(nameKey, created);
      saved.push(projectTeamMemberDTO(viewer, created));
      createdCount += 1;
    }

    return {
      createdCount,
      updatedCount,
      skippedCount,
      members: saved,
    };
  }

  async updateMember(
    viewer: ViewerContext,
    teamId: string,
    memberId: string,
    rawInput: unknown
  ): Promise<TeamMemberResponseDTO> {
    const existing = await this.members.findById(memberId);
    if (!existing || existing.teamId !== teamId) {
      throw DomainError.notFound("Kader-Mitglied nicht gefunden.");
    }

    const scope = getMemberEditScope(viewer, existing);
    if (scope === "NONE") {
      throw DomainError.forbidden(
        "Keine Berechtigung zum Bearbeiten dieses Profils."
      );
    }

    if (scope === "FULL") {
      const parsed = UpdateTeamMemberSchema.safeParse(rawInput);
      if (!parsed.success) {
        throw DomainError.validation(
          "Ungültige Profildaten.",
          parsed.error.flatten().fieldErrors
        );
      }

      const existingRoles = getEffectiveRoles(existing);
      const existingIsAdmin = existingRoles.includes("CLUB_ADMIN");
      const hasRoleMutation =
        parsed.data.roles !== undefined ||
        parsed.data.role !== undefined ||
        parsed.data.isClubAdmin !== undefined;

      let updatePayload = parsed.data;

      if (hasRoleMutation) {
        let candidateRoles: MemberRole[];

        if (parsed.data.roles !== undefined) {
          candidateRoles = [...parsed.data.roles];
          if (
            parsed.data.isClubAdmin === true &&
            !candidateRoles.includes("CLUB_ADMIN")
          ) {
            candidateRoles.push("CLUB_ADMIN");
          } else if (parsed.data.isClubAdmin === false) {
            candidateRoles = candidateRoles.filter((r) => r !== "CLUB_ADMIN");
          }
        } else if (parsed.data.role !== undefined) {
          candidateRoles = [parsed.data.role];
          const shouldKeepAdmin =
            parsed.data.role === "CLUB_ADMIN"
              ? true
              : parsed.data.isClubAdmin !== undefined
                ? parsed.data.isClubAdmin
                : existing.role === "CLUB_ADMIN"
                  ? false
                  : existingIsAdmin;
          if (shouldKeepAdmin && !candidateRoles.includes("CLUB_ADMIN")) {
            candidateRoles.push("CLUB_ADMIN");
          }
        } else {
          // Nur isClubAdmin wurde umgeschaltet -> übrige Rollen bleiben erhalten
          candidateRoles = parsed.data.isClubAdmin
            ? [...existingRoles, "CLUB_ADMIN"]
            : existingRoles.filter((r) => r !== "CLUB_ADMIN");
        }

        if (candidateRoles.length === 0) {
          throw DomainError.validation(
            "Mindestens eine Rolle muss zugewiesen bleiben.",
            { roles: ["Mindestens eine Rolle erforderlich."] }
          );
        }

        const nextRoles = normalizeMemberRoles({ roles: candidateRoles });
        const nextIsAdmin = nextRoles.includes("CLUB_ADMIN");

        if (
          nextIsAdmin !== existingIsAdmin &&
          !isClubAdmin(viewer, existing.clubId)
        ) {
          throw DomainError.forbidden(
            "Nur Vereins-Admins dürfen Vereins-Admin-Rechte vergeben oder entziehen."
          );
        }

        const preferredRole =
          parsed.data.role ??
          (nextRoles.includes(existing.role) ? existing.role : null);
        const nextPrimaryRole = getPrimaryMemberRole(nextRoles, preferredRole);

        updatePayload = {
          ...parsed.data,
          role: nextPrimaryRole,
          roles: nextRoles,
          isClubAdmin: nextIsAdmin,
        };
      }

      const normalizedFull = normalizeAvailabilityForUpdate(
        existing,
        updatePayload
      );
      const updated = await this.members.update(memberId, normalizedFull);
      return projectTeamMemberDTO(viewer, updated);
    }

    // SELF_OR_GUARDIAN: nur erlaubte Profilfelder (Positionen nur bei Spielern)
    const parsed = SelfUpdateMemberSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw DomainError.validation(
        "Ungültige Profildaten.",
        parsed.error.flatten().fieldErrors
      );
    }
    const sanitized = hasMemberRole(existing, "PLAYER")
      ? parsed.data
      : {
          ...parsed.data,
          primaryPosition: undefined,
          secondaryPosition: undefined,
        };
    const normalizedSelf = normalizeAvailabilityForUpdate(existing, sanitized);
    const updated = await this.members.update(memberId, normalizedSelf);
    return projectTeamMemberDTO(viewer, updated);
  }

  async deleteMember(
    viewer: ViewerContext,
    teamId: string,
    memberId: string
  ): Promise<void> {
    const existing = await this.members.findById(memberId);
    if (!existing || existing.teamId !== teamId) {
      throw DomainError.notFound("Kader-Mitglied nicht gefunden.");
    }
    if (!canDeleteMember(viewer, existing.teamId, existing.clubId)) {
      throw DomainError.forbidden(
        "Nur Cheftrainer oder Vereins-Admins dürfen Kader-Profile entfernen."
      );
    }

    await this.members.delete(memberId);
    if (existing.userId) {
      await this.calendarSyncTrigger.notifyUsersChanged([existing.userId]);
    }
  }
}
