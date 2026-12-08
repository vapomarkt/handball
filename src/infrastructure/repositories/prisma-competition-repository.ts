import type {
  AutoSyncEligibleTeamRecord,
  CandidateDirectoryGroupTeamRecord,
  TeamCompetitionLinkRecord,
  TeamCompetitionRepository,
  TeamDirectoryIdentityUpdate,
  TeamGroupMatchStats,
  UpdateTeamCompetitionLinkInput,
  UpsertTeamCompetitionLinkInput,
} from "@/domain/adapters/competition-repository";
import { resolveFederationByNuligaHost } from "@/domain/data/federation-registry";
import type { TeamGender } from "@/domain/schemas/handball";
import type { LeagueAgeGroup } from "@/domain/schemas/league-catalog";
import { prisma } from "../db/prisma";

function inferFederationFromSources(
  sources: Array<{ sourceUrl: string | null }>
): string | null {
  for (const s of sources) {
    if (!s.sourceUrl) continue;
    const fed = resolveFederationByNuligaHost(s.sourceUrl);
    if (fed) return fed.federationCode;
  }
  return null;
}

const LINK_INCLUDE = {
  leagueGroup: {
    select: {
      id: true,
      name: true,
      regionCode: true,
      regionName: true,
      federationCode: true,
      seasonName: true,
      leagueId: true,
      standingsStatus: true,
      externalGroupId: true,
      externalUrl: true,
      isActive: true,
    },
  },
  leagueGroupTeam: {
    select: {
      id: true,
      name: true,
      clubName: true,
      externalClubId: true,
    },
  },
} as const;

type LinkRowWithRelations = {
  id: string;
  clubId: string;
  teamId: string;
  leagueGroupTeamId: string;
  leagueGroupId: string;
  role: TeamCompetitionLinkRecord["role"];
  status: TeamCompetitionLinkRecord["status"];
  phaseType: TeamCompetitionLinkRecord["phaseType"];
  origin: TeamCompetitionLinkRecord["origin"];
  isManualPrimary: boolean;
  matchConfidence: number | null;
  firstMatchAt: Date | null;
  lastMatchAt: Date | null;
  linkedAt: Date;
  promotedAt: Date | null;
  archivedAt: Date | null;
  acknowledgedByStaffAt: Date | null;
  leagueGroup: TeamCompetitionLinkRecord["group"];
  leagueGroupTeam: TeamCompetitionLinkRecord["groupTeam"];
};

function mapLink(row: LinkRowWithRelations): TeamCompetitionLinkRecord {
  return {
    id: row.id,
    clubId: row.clubId,
    teamId: row.teamId,
    leagueGroupTeamId: row.leagueGroupTeamId,
    leagueGroupId: row.leagueGroupId,
    role: row.role,
    status: row.status,
    phaseType: row.phaseType,
    origin: row.origin,
    isManualPrimary: row.isManualPrimary,
    matchConfidence: row.matchConfidence,
    firstMatchAt: row.firstMatchAt,
    lastMatchAt: row.lastMatchAt,
    linkedAt: row.linkedAt,
    promotedAt: row.promotedAt,
    archivedAt: row.archivedAt,
    acknowledgedByStaffAt: row.acknowledgedByStaffAt,
    group: row.leagueGroup,
    groupTeam: row.leagueGroupTeam,
  };
}

export class PrismaTeamCompetitionRepository
  implements TeamCompetitionRepository
{
  async listByTeam(teamId: string): Promise<TeamCompetitionLinkRecord[]> {
    const rows = await prisma.teamCompetitionLink.findMany({
      where: { teamId },
      include: LINK_INCLUDE,
      orderBy: [{ role: "asc" }, { linkedAt: "desc" }],
    });
    return rows.map(mapLink);
  }

  async findById(linkId: string): Promise<TeamCompetitionLinkRecord | null> {
    const row = await prisma.teamCompetitionLink.findUnique({
      where: { id: linkId },
      include: LINK_INCLUDE,
    });
    return row ? mapLink(row) : null;
  }

  async upsertLink(
    input: UpsertTeamCompetitionLinkInput
  ): Promise<TeamCompetitionLinkRecord> {
    const row = await prisma.teamCompetitionLink.upsert({
      where: {
        teamId_leagueGroupTeamId: {
          teamId: input.teamId,
          leagueGroupTeamId: input.leagueGroupTeamId,
        },
      },
      update: {
        role: input.role,
        status: input.status,
        phaseType: input.phaseType,
        origin: input.origin,
        ...(input.isManualPrimary !== undefined
          ? { isManualPrimary: input.isManualPrimary }
          : {}),
        ...(input.matchConfidence !== undefined
          ? { matchConfidence: input.matchConfidence }
          : {}),
        ...(input.firstMatchAt !== undefined
          ? { firstMatchAt: input.firstMatchAt }
          : {}),
        ...(input.lastMatchAt !== undefined
          ? { lastMatchAt: input.lastMatchAt }
          : {}),
        ...(input.promotedAt !== undefined
          ? { promotedAt: input.promotedAt }
          : {}),
        ...(input.archivedAt !== undefined
          ? { archivedAt: input.archivedAt }
          : {}),
        ...(input.acknowledgedByStaffAt !== undefined
          ? { acknowledgedByStaffAt: input.acknowledgedByStaffAt }
          : {}),
      },
      create: {
        clubId: input.clubId,
        teamId: input.teamId,
        leagueGroupTeamId: input.leagueGroupTeamId,
        leagueGroupId: input.leagueGroupId,
        role: input.role,
        status: input.status,
        phaseType: input.phaseType,
        origin: input.origin,
        isManualPrimary: input.isManualPrimary ?? false,
        matchConfidence: input.matchConfidence ?? null,
        firstMatchAt: input.firstMatchAt ?? null,
        lastMatchAt: input.lastMatchAt ?? null,
        promotedAt: input.promotedAt ?? null,
        archivedAt: input.archivedAt ?? null,
        acknowledgedByStaffAt: input.acknowledgedByStaffAt ?? null,
      },
      include: LINK_INCLUDE,
    });
    return mapLink(row);
  }

  async updateLink(
    linkId: string,
    input: UpdateTeamCompetitionLinkInput
  ): Promise<TeamCompetitionLinkRecord> {
    const row = await prisma.teamCompetitionLink.update({
      where: { id: linkId },
      data: {
        ...(input.role !== undefined ? { role: input.role } : {}),
        ...(input.status !== undefined ? { status: input.status } : {}),
        ...(input.phaseType !== undefined ? { phaseType: input.phaseType } : {}),
        ...(input.isManualPrimary !== undefined
          ? { isManualPrimary: input.isManualPrimary }
          : {}),
        ...(input.firstMatchAt !== undefined
          ? { firstMatchAt: input.firstMatchAt }
          : {}),
        ...(input.lastMatchAt !== undefined
          ? { lastMatchAt: input.lastMatchAt }
          : {}),
        ...(input.promotedAt !== undefined
          ? { promotedAt: input.promotedAt }
          : {}),
        ...(input.archivedAt !== undefined
          ? { archivedAt: input.archivedAt }
          : {}),
        ...(input.acknowledgedByStaffAt !== undefined
          ? { acknowledgedByStaffAt: input.acknowledgedByStaffAt }
          : {}),
      },
      include: LINK_INCLUDE,
    });
    return mapLink(row);
  }

  async deleteLink(linkId: string): Promise<void> {
    await prisma.teamCompetitionLink.delete({ where: { id: linkId } });
  }

  async findAutoSyncTeamById(
    teamId: string
  ): Promise<AutoSyncEligibleTeamRecord | null> {
    const t = await prisma.team.findUnique({
      where: { id: teamId },
      include: {
        club: { select: { name: true } },
        season: { select: { name: true } },
        league: { select: { federationCode: true } },
        leagueImportSources: {
          where: { sourceUrl: { not: null } },
          select: { sourceUrl: true },
        },
      },
    });
    if (!t || !t.ageGroup) return null;

    const inferredFed =
      t.directoryFederationCode ??
      t.league?.federationCode ??
      inferFederationFromSources(t.leagueImportSources);

    return {
      teamId: t.id,
      clubId: t.clubId,
      teamName: t.name,
      clubName: t.club.name,
      seasonName: t.season.name,
      ageGroup: t.ageGroup,
      gender: t.gender,
      autoCompetitionSync: t.autoCompetitionSync,
      directoryFederationCode: inferredFed,
      directoryRegionCode: t.directoryRegionCode,
      directoryExternalClubId: t.directoryExternalClubId,
      directoryClubName: t.directoryClubName,
      directoryTeamOrdinal: t.directoryTeamOrdinal,
      directoryOutOfCompetition: t.directoryOutOfCompetition,
    };
  }

  async listAutoSyncEligibleTeams(filter: {
    federationCode: string;
    seasonName: string;
  }): Promise<AutoSyncEligibleTeamRecord[]> {
    const fed = filter.federationCode.toUpperCase();
    const rows = await prisma.team.findMany({
      where: {
        autoCompetitionSync: true,
        ageGroup: { not: null },
        season: { name: filter.seasonName },
        OR: [
          { directoryFederationCode: fed },
          { league: { federationCode: fed } },
          {
            directoryFederationCode: null,
            leagueGroupTeamId: null,
            leagueImportSources: { some: { sourceUrl: { not: null } } },
          },
        ],
      },
      include: {
        club: { select: { name: true } },
        season: { select: { name: true } },
        league: { select: { federationCode: true } },
        leagueImportSources: {
          where: { sourceUrl: { not: null } },
          select: { sourceUrl: true },
        },
      },
    });

    return rows
      .filter((t) => {
        if (t.ageGroup === null) return false;
        const resolvedFed =
          t.directoryFederationCode ??
          t.league?.federationCode ??
          inferFederationFromSources(t.leagueImportSources);
        return resolvedFed?.toUpperCase() === fed;
      })
      .map((t) => ({
        teamId: t.id,
        clubId: t.clubId,
        teamName: t.name,
        clubName: t.club.name,
        seasonName: t.season.name,
        ageGroup: t.ageGroup!,
        gender: t.gender,
        autoCompetitionSync: t.autoCompetitionSync,
        directoryFederationCode: fed,
        directoryRegionCode: t.directoryRegionCode,
        directoryExternalClubId: t.directoryExternalClubId,
        directoryClubName: t.directoryClubName,
        directoryTeamOrdinal: t.directoryTeamOrdinal,
        directoryOutOfCompetition: t.directoryOutOfCompetition,
      }));
  }

  async findCandidateGroupTeams(filter: {
    federationCode: string;
    seasonName: string;
    ageGroup: LeagueAgeGroup;
    gender: TeamGender;
  }): Promise<CandidateDirectoryGroupTeamRecord[]> {
    const rows = await prisma.leagueGroupTeam.findMany({
      where: {
        isActive: true,
        leagueGroup: {
          isActive: true,
          federationCode: filter.federationCode.toUpperCase(),
          seasonName: filter.seasonName,
          ageGroup: filter.ageGroup,
          gender: filter.gender,
        },
      },
      include: {
        leagueGroup: {
          select: {
            id: true,
            name: true,
            federationCode: true,
            regionCode: true,
            regionName: true,
            seasonName: true,
            ageGroup: true,
            gender: true,
            externalGroupId: true,
            externalUrl: true,
            isActive: true,
          },
        },
      },
    });

    return rows.map((r) => ({
      leagueGroupTeamId: r.id,
      leagueGroupId: r.leagueGroupId,
      name: r.name,
      clubName: r.clubName,
      externalClubId: r.externalClubId,
      groupName: r.leagueGroup.name,
      federationCode: r.leagueGroup.federationCode,
      regionCode: r.leagueGroup.regionCode,
      regionName: r.leagueGroup.regionName,
      seasonName: r.leagueGroup.seasonName,
      ageGroup: r.leagueGroup.ageGroup,
      gender: r.leagueGroup.gender,
      externalGroupId: r.leagueGroup.externalGroupId,
      externalUrl: r.leagueGroup.externalUrl,
      isActive: r.leagueGroup.isActive,
    }));
  }

  async findOtherClubTeamLinksForGroupTeams(
    clubId: string,
    excludeTeamId: string,
    leagueGroupTeamIds: string[]
  ): Promise<string[]> {
    if (leagueGroupTeamIds.length === 0) return [];
    const rows = await prisma.teamCompetitionLink.findMany({
      where: {
        clubId,
        teamId: { not: excludeTeamId },
        leagueGroupTeamId: { in: leagueGroupTeamIds },
        status: { not: "DISMISSED" },
      },
      select: { leagueGroupTeamId: true },
    });
    return rows.map((r) => r.leagueGroupTeamId);
  }

  async getTeamMatchStatsByLeagueGroup(
    teamId: string,
    now: Date
  ): Promise<TeamGroupMatchStats[]> {
    const events = await prisma.event.findMany({
      where: {
        teamId,
        type: "MATCH",
        isCancelled: false,
        leagueGroupId: { not: null },
      },
      select: {
        leagueGroupId: true,
        startAt: true,
        matchDetails: {
          select: {
            homeScoreFull: true,
            awayScoreFull: true,
          },
        },
      },
    });

    const cutoffMs = now.getTime() - 2 * 60 * 60 * 1000;
    const byGroup = new Map<string, TeamGroupMatchStats>();

    for (const ev of events) {
      if (!ev.leagueGroupId) continue;
      let stats = byGroup.get(ev.leagueGroupId);
      if (!stats) {
        stats = {
          leagueGroupId: ev.leagueGroupId,
          upcomingMatchCount: 0,
          finishedMatchCount: 0,
          firstMatchAt: null,
          lastMatchAt: null,
        };
        byGroup.set(ev.leagueGroupId, stats);
      }

      const hasScore =
        ev.matchDetails?.homeScoreFull !== null &&
        ev.matchDetails?.homeScoreFull !== undefined &&
        ev.matchDetails?.awayScoreFull !== null &&
        ev.matchDetails?.awayScoreFull !== undefined;

      if (hasScore) {
        stats.finishedMatchCount += 1;
      } else if (ev.startAt.getTime() >= cutoffMs) {
        stats.upcomingMatchCount += 1;
      }

      if (!stats.firstMatchAt || ev.startAt < stats.firstMatchAt) {
        stats.firstMatchAt = ev.startAt;
      }
      if (!stats.lastMatchAt || ev.startAt > stats.lastMatchAt) {
        stats.lastMatchAt = ev.startAt;
      }
    }

    return [...byGroup.values()];
  }

  async syncTeamPrimaryProjection(
    teamId: string,
    input: {
      leagueGroupTeamId: string | null;
      leagueName?: string | null;
      leagueId?: string | null;
    }
  ): Promise<void> {
    await prisma.team.update({
      where: { id: teamId },
      data: {
        leagueGroupTeamId: input.leagueGroupTeamId,
        ...(input.leagueName !== undefined
          ? { leagueName: input.leagueName }
          : {}),
        ...(input.leagueId !== undefined ? { leagueId: input.leagueId } : {}),
      },
    });
  }

  async updateTeamDirectoryIdentity(
    teamId: string,
    input: TeamDirectoryIdentityUpdate
  ): Promise<void> {
    await prisma.team.update({
      where: { id: teamId },
      data: {
        ...(input.autoCompetitionSync !== undefined
          ? { autoCompetitionSync: input.autoCompetitionSync }
          : {}),
        ...(input.directoryFederationCode !== undefined
          ? { directoryFederationCode: input.directoryFederationCode }
          : {}),
        ...(input.directoryRegionCode !== undefined
          ? { directoryRegionCode: input.directoryRegionCode }
          : {}),
        ...(input.directoryExternalClubId !== undefined
          ? { directoryExternalClubId: input.directoryExternalClubId }
          : {}),
        ...(input.directoryClubName !== undefined
          ? { directoryClubName: input.directoryClubName }
          : {}),
        ...(input.directoryTeamOrdinal !== undefined
          ? { directoryTeamOrdinal: input.directoryTeamOrdinal }
          : {}),
        ...(input.directoryOutOfCompetition !== undefined
          ? { directoryOutOfCompetition: input.directoryOutOfCompetition }
          : {}),
      },
    });
  }

  async listStaffPushRecipientUserIds(
    teamId: string,
    clubId: string
  ): Promise<string[]> {
    const members = await prisma.teamMember.findMany({
      where: {
        userId: { not: null },
        OR: [
          {
            teamId,
            OR: [
              { role: { in: ["COACH", "ASSISTANT_COACH", "CLUB_ADMIN"] } },
              { roles: { hasSome: ["COACH", "ASSISTANT_COACH", "CLUB_ADMIN"] } },
              { isClubAdmin: true },
            ],
          },
          {
            clubId,
            OR: [
              { role: "CLUB_ADMIN" },
              { roles: { has: "CLUB_ADMIN" } },
              { isClubAdmin: true },
            ],
          },
        ],
      },
      select: { userId: true },
    });

    const unique = new Set<string>();
    for (const m of members) {
      if (m.userId) unique.add(m.userId);
    }
    return [...unique];
  }
}
