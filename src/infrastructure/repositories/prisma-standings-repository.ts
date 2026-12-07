import { Prisma } from "@prisma/client";
import type {
  ClubTeamStandingsRecord,
  LeagueGroupStandingsTargetRecord,
  StandingsRepository,
  StoredLeagueGroupStandingRow,
  TeamStandingsContextRecord,
  UpsertLeagueGroupStandingRowInput,
} from "@/domain/adapters/standings-repository";
import {
  type LeagueStandingsStatus,
  type StandingsZoneConfig,
  StandingsZoneConfigSchema,
  type StandingZoneType,
} from "@/domain/schemas/standings";
import { prisma } from "../db/prisma";

function parseZoneConfig(raw: Prisma.JsonValue | null): StandingsZoneConfig | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const parsed = StandingsZoneConfigSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

function parseZoneType(raw: string | null): StandingZoneType | null {
  if (raw === "PROMOTION" || raw === "PLAYOFF" || raw === "RELEGATION") {
    return raw;
  }
  return null;
}

function mapStandingRow(row: {
  id: string;
  leagueGroupId: string;
  leagueGroupTeamId: string | null;
  position: number;
  rank: number | null;
  rankLabel: string | null;
  status: "ACTIVE" | "OUT_OF_COMPETITION" | "WITHDRAWN";
  externalTeamId: string | null;
  teamName: string;
  externalUrl: string | null;
  played: number;
  wins: number;
  draws: number;
  losses: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDiff: number;
  plusPoints: number;
  minusPoints: number;
  pointAdjustmentNote: string | null;
  zoneType: string | null;
  updatedAt: Date;
}): StoredLeagueGroupStandingRow {
  return {
    id: row.id,
    leagueGroupId: row.leagueGroupId,
    leagueGroupTeamId: row.leagueGroupTeamId,
    position: row.position,
    rank: row.rank,
    rankLabel: row.rankLabel,
    status: row.status,
    externalTeamId: row.externalTeamId,
    teamName: row.teamName,
    externalUrl: row.externalUrl,
    played: row.played,
    wins: row.wins,
    draws: row.draws,
    losses: row.losses,
    goalsFor: row.goalsFor,
    goalsAgainst: row.goalsAgainst,
    goalDiff: row.goalDiff,
    plusPoints: row.plusPoints,
    minusPoints: row.minusPoints,
    pointAdjustmentNote: row.pointAdjustmentNote,
    zoneType: parseZoneType(row.zoneType),
    updatedAt: row.updatedAt,
  };
}

export class PrismaStandingsRepository implements StandingsRepository {
  async findGroupForStandingsSync(
    leagueGroupId: string
  ): Promise<LeagueGroupStandingsTargetRecord | null> {
    const group = await prisma.leagueGroup.findUnique({
      where: { id: leagueGroupId },
      include: {
        teams: {
          where: { isActive: true },
          select: {
            id: true,
            externalTeamId: true,
            name: true,
            clubName: true,
            externalUrl: true,
          },
        },
      },
    });
    if (!group) return null;

    return {
      id: group.id,
      name: group.name,
      seasonName: group.seasonName,
      countryCode: group.countryCode,
      federationCode: group.federationCode,
      ageGroup: group.ageGroup,
      gender: group.gender,
      externalProvider: group.externalProvider,
      externalGroupId: group.externalGroupId,
      externalUrl: group.externalUrl,
      standingsStatus: group.standingsStatus,
      standingsSyncedAt: group.standingsSyncedAt,
      standingsError: group.standingsError,
      teams: group.teams,
    };
  }

  async replaceGroupStandings(input: {
    leagueGroupId: string;
    status: LeagueStandingsStatus;
    syncedAt: Date;
    rows: UpsertLeagueGroupStandingRowInput[];
    resolvedExternalUrl?: string | null;
    resolvedExternalGroupId?: string | null;
  }): Promise<void> {
    await prisma.$transaction(async (tx) => {
      await tx.leagueGroupStanding.deleteMany({
        where: { leagueGroupId: input.leagueGroupId },
      });

      if (input.rows.length > 0) {
        await tx.leagueGroupStanding.createMany({
          data: input.rows.map((r) => ({
            leagueGroupId: input.leagueGroupId,
            leagueGroupTeamId: r.leagueGroupTeamId ?? null,
            position: r.position,
            rank: r.rank,
            rankLabel: r.rankLabel ?? null,
            status: r.status,
            externalTeamId: r.externalTeamId ?? null,
            teamName: r.teamName,
            externalUrl: r.externalUrl ?? null,
            played: r.played,
            wins: r.wins,
            draws: r.draws,
            losses: r.losses,
            goalsFor: r.goalsFor,
            goalsAgainst: r.goalsAgainst,
            goalDiff: r.goalDiff,
            plusPoints: r.plusPoints,
            minusPoints: r.minusPoints,
            pointAdjustmentNote: r.pointAdjustmentNote ?? null,
            zoneType: r.zoneType ?? null,
          })),
        });
      }

      await tx.leagueGroup.update({
        where: { id: input.leagueGroupId },
        data: {
          standingsStatus: input.status,
          standingsSyncedAt: input.syncedAt,
          standingsError: null,
          ...(input.resolvedExternalUrl
            ? { externalUrl: input.resolvedExternalUrl }
            : {}),
          ...(input.resolvedExternalGroupId
            ? { externalGroupId: input.resolvedExternalGroupId }
            : {}),
        },
      });
    });
  }

  async recordGroupStandingsError(
    leagueGroupId: string,
    errorMessage: string
  ): Promise<void> {
    await prisma.leagueGroup.update({
      where: { id: leagueGroupId },
      data: {
        standingsError: errorMessage.slice(0, 500),
      },
    });
  }

  async findTeamStandingsContext(
    teamId: string,
    options?: { competitionId?: string | null }
  ): Promise<TeamStandingsContextRecord | null> {
    const team = await prisma.team.findUnique({
      where: { id: teamId },
      include: {
        season: { select: { id: true, name: true } },
        leagueGroupTeam: {
          include: {
            leagueGroup: {
              include: {
                standings: {
                  orderBy: { position: "asc" },
                },
              },
            },
          },
        },
        competitionLinks: {
          where: { status: { not: "DISMISSED" } },
          orderBy: [{ role: "asc" }, { linkedAt: "desc" }],
          include: {
            leagueGroup: {
              include: {
                standings: {
                  orderBy: { position: "asc" },
                },
              },
            },
            leagueGroupTeam: true,
          },
        },
        leagueImportSources: {
          orderBy: [{ isEnabled: "desc" }, { updatedAt: "desc" }],
          select: {
            leagueGroupTeamId: true,
            teamNameMatch: true,
            lastSyncStatus: true,
            lastSyncError: true,
          },
        },
        events: {
          where: { type: "MATCH" },
          include: {
            matchDetails: {
              select: {
                opponentName: true,
                isHome: true,
                homeScoreFull: true,
                awayScoreFull: true,
                updatedAt: true,
              },
            },
          },
          orderBy: { startAt: "asc" },
        },
      },
    });

    if (!team) return null;

    const requestedCompetitionId = options?.competitionId?.trim() || null;
    const activeLinks = team.competitionLinks.filter(
      (l) => l.status !== "PENDING_REVIEW" && l.status !== "DISMISSED"
    );

    const selectedLink =
      (requestedCompetitionId
        ? activeLinks.find((l) => l.id === requestedCompetitionId)
        : null) ??
      activeLinks.find((l) => l.role === "PRIMARY") ??
      activeLinks.find((l) => l.phaseType !== "CUP") ??
      null;

    const groupTeam = selectedLink?.leagueGroupTeam ?? team.leagueGroupTeam;
    const group = selectedLink?.leagueGroup ?? team.leagueGroupTeam?.leagueGroup ?? null;

    const matchingSource =
      (groupTeam
        ? team.leagueImportSources.find(
            (s) => s.leagueGroupTeamId === groupTeam.id
          )
        : null) ??
      team.leagueImportSources[0] ??
      null;

    return {
      teamId: team.id,
      clubId: team.clubId,
      teamName: team.name,
      seasonId: team.season.id,
      seasonName: team.season.name,
      ageGroup: team.ageGroup,
      leagueName: team.leagueName,
      showStandings: team.showStandings,
      autoCompetitionSync: team.autoCompetitionSync,
      standingsZoneConfig: parseZoneConfig(team.standingsZoneConfig),
      activeCompetitionId: selectedLink?.id ?? null,
      competitions: team.competitionLinks.map((l) => ({
        id: l.id,
        teamId: l.teamId,
        leagueGroupTeamId: l.leagueGroupTeamId,
        leagueGroupId: l.leagueGroupId,
        groupName: l.leagueGroup.name,
        regionName: l.leagueGroup.regionName,
        federationCode: l.leagueGroup.federationCode,
        seasonName: l.leagueGroup.seasonName,
        officialTeamName: l.leagueGroupTeam.name,
        role: l.role,
        status: l.status,
        phaseType: l.phaseType,
        origin: l.origin,
        isManualPrimary: l.isManualPrimary,
        hasTable: l.phaseType !== "CUP",
        standingsStatus: l.leagueGroup.standingsStatus,
        matchConfidence: l.matchConfidence,
        firstMatchAt: l.firstMatchAt ? l.firstMatchAt.toISOString() : null,
        lastMatchAt: l.lastMatchAt ? l.lastMatchAt.toISOString() : null,
        linkedAt: l.linkedAt.toISOString(),
        promotedAt: l.promotedAt ? l.promotedAt.toISOString() : null,
        archivedAt: l.archivedAt ? l.archivedAt.toISOString() : null,
        acknowledgedByStaffAt: l.acknowledgedByStaffAt
          ? l.acknowledgedByStaffAt.toISOString()
          : null,
      })),
      leagueGroupTeam:
        groupTeam && group
          ? {
              id: groupTeam.id,
              externalTeamId: groupTeam.externalTeamId,
              name: groupTeam.name,
              clubName: groupTeam.clubName,
              externalUrl: groupTeam.externalUrl,
              group: {
                id: group.id,
                name: group.name,
                seasonName: group.seasonName,
                federationCode: group.federationCode,
                externalProvider: group.externalProvider,
                externalGroupId: group.externalGroupId,
                externalUrl: group.externalUrl,
                standingsStatus: group.standingsStatus,
                standingsSyncedAt: group.standingsSyncedAt,
                standingsError: group.standingsError,
              },
            }
          : null,
      teamNameMatchHint: matchingSource?.teamNameMatch ?? null,
      primarySourceStatus: matchingSource?.lastSyncStatus ?? null,
      primarySourceError: matchingSource?.lastSyncError ?? null,
      rows: group ? group.standings.map(mapStandingRow) : [],
      matches: team.events
        .filter((e) => e.matchDetails !== null)
        .map((e) => ({
          eventId: e.id,
          leagueGroupId: e.leagueGroupId ?? null,
          startAt: e.startAt,
          isCancelled: e.isCancelled,
          opponentName: e.matchDetails!.opponentName,
          isHome: e.matchDetails!.isHome,
          homeScoreFull: e.matchDetails!.homeScoreFull,
          awayScoreFull: e.matchDetails!.awayScoreFull,
          scoreUpdatedAt: e.matchDetails!.updatedAt,
        })),
    };
  }

  async updateTeamStandingsSettings(
    teamId: string,
    input: {
      showStandings?: boolean;
      standingsZoneConfig?: StandingsZoneConfig | null;
      autoCompetitionSync?: boolean;
    }
  ): Promise<void> {
    await prisma.team.update({
      where: { id: teamId },
      data: {
        ...(input.showStandings !== undefined
          ? { showStandings: input.showStandings }
          : {}),
        ...(input.standingsZoneConfig !== undefined
          ? {
              standingsZoneConfig:
                input.standingsZoneConfig === null
                  ? Prisma.DbNull
                  : (input.standingsZoneConfig as Prisma.InputJsonValue),
            }
          : {}),
        ...(input.autoCompetitionSync !== undefined
          ? { autoCompetitionSync: input.autoCompetitionSync }
          : {}),
      },
    });
  }

  async listClubTeamsWithStandings(
    clubId: string
  ): Promise<ClubTeamStandingsRecord[]> {
    const teams = await prisma.team.findMany({
      where: { clubId },
      include: {
        season: { select: { id: true, name: true, isActive: true } },
        leagueGroupTeam: {
          include: {
            leagueGroup: {
              include: {
                standings: {
                  orderBy: { position: "asc" },
                },
              },
            },
          },
        },
        leagueImportSources: {
          orderBy: [{ isEnabled: "desc" }, { updatedAt: "desc" }],
          take: 1,
          select: {
            teamNameMatch: true,
            lastSyncStatus: true,
            lastSyncError: true,
          },
        },
      },
      orderBy: [{ season: { isActive: "desc" } }, { name: "asc" }],
    });

    return teams.map((team) => {
      const primarySource = team.leagueImportSources[0] ?? null;
      const gt = team.leagueGroupTeam;
      const group = gt?.leagueGroup ?? null;

      return {
        teamId: team.id,
        teamName: team.name,
        seasonId: team.season.id,
        seasonName: team.season.name,
        ageGroup: team.ageGroup,
        leagueName: team.leagueName,
        showStandings: team.showStandings,
        teamNameMatchHint: primarySource?.teamNameMatch ?? null,
        primarySourceStatus: primarySource?.lastSyncStatus ?? null,
        primarySourceError: primarySource?.lastSyncError ?? null,
        leagueGroupTeam:
          gt && group
            ? {
                id: gt.id,
                externalTeamId: gt.externalTeamId,
                name: gt.name,
                group: {
                  id: group.id,
                  name: group.name,
                  externalUrl: group.externalUrl,
                  standingsStatus: group.standingsStatus,
                  standingsSyncedAt: group.standingsSyncedAt,
                  standingsError: group.standingsError,
                  standings: group.standings.map(mapStandingRow),
                },
              }
            : null,
      };
    });
  }
}
