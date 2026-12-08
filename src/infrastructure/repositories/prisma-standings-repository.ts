import { Prisma } from "@prisma/client";
import type {
  ClubTeamStandingsRecord,
  LeagueGroupStandingsTargetRecord,
  StandingsRepository,
  StoredLeagueGroupMatchRow,
  StoredLeagueGroupStandingRow,
  TeamStandingsContextRecord,
  UpsertLeagueGroupMatchInput,
  UpsertLeagueGroupStandingRowInput,
} from "@/domain/adapters/standings-repository";
import type { CompetitionKind } from "@/domain/schemas/competition";
import {
  type LeagueStandingsStatus,
  type StandingsZoneConfig,
  StandingsZoneConfigSchema,
  type StandingZoneType,
} from "@/domain/schemas/standings";
import { areSameExternalCompetitionGroup } from "@/domain/services/competition-identity";
import { resolveCompetitionHasTable } from "@/domain/services/competition-phase";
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

function parseWinnerSide(raw: string | null): "HOME" | "AWAY" | null {
  if (raw === "HOME" || raw === "AWAY") return raw;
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

function mapGroupMatchRow(row: {
  id: string;
  leagueGroupId: string;
  externalMatchId: string;
  matchNumber: string | null;
  roundName: string | null;
  roundOrder: number | null;
  bracketSlot: number | null;
  startsAt: Date | null;
  timeTbd: boolean;
  venueName: string | null;
  homeGroupTeamId: string | null;
  awayGroupTeamId: string | null;
  homeTeamName: string;
  awayTeamName: string;
  status: "SCHEDULED" | "FINISHED" | "CANCELLED" | "POSTPONED" | "BYE" | "FORFEIT";
  homeScoreHalf: number | null;
  awayScoreHalf: number | null;
  homeScoreFull: number | null;
  awayScoreFull: number | null;
  decidedBy: "REGULAR" | "OVERTIME" | "PENALTIES" | "FORFEIT" | "BYE";
  winnerSide: string | null;
  updatedAt: Date;
}): StoredLeagueGroupMatchRow {
  return {
    id: row.id,
    leagueGroupId: row.leagueGroupId,
    externalMatchId: row.externalMatchId,
    matchNumber: row.matchNumber,
    roundName: row.roundName,
    roundOrder: row.roundOrder,
    bracketSlot: row.bracketSlot,
    startsAt: row.startsAt,
    timeTbd: row.timeTbd,
    venueName: row.venueName,
    homeGroupTeamId: row.homeGroupTeamId,
    awayGroupTeamId: row.awayGroupTeamId,
    homeTeamName: row.homeTeamName,
    awayTeamName: row.awayTeamName,
    status: row.status,
    homeScoreHalf: row.homeScoreHalf,
    awayScoreHalf: row.awayScoreHalf,
    homeScoreFull: row.homeScoreFull,
    awayScoreFull: row.awayScoreFull,
    decidedBy: row.decidedBy,
    winnerSide: parseWinnerSide(row.winnerSide),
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
      matchesSyncedAt: group.matchesSyncedAt,
      matchesError: group.matchesError,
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

  async replaceGroupMatches(input: {
    leagueGroupId: string;
    syncedAt: Date;
    matches: UpsertLeagueGroupMatchInput[];
  }): Promise<void> {
    await prisma.$transaction(async (tx) => {
      await tx.leagueGroupMatch.deleteMany({
        where: { leagueGroupId: input.leagueGroupId },
      });

      if (input.matches.length > 0) {
        await tx.leagueGroupMatch.createMany({
          data: input.matches.map((m) => ({
            leagueGroupId: input.leagueGroupId,
            externalMatchId: m.externalMatchId,
            matchNumber: m.matchNumber ?? null,
            roundName: m.roundName ?? null,
            roundOrder: m.roundOrder ?? null,
            bracketSlot: m.bracketSlot ?? null,
            startsAt: m.startsAt ?? null,
            timeTbd: m.timeTbd ?? false,
            venueName: m.venueName ?? null,
            homeGroupTeamId: m.homeGroupTeamId ?? null,
            awayGroupTeamId: m.awayGroupTeamId ?? null,
            homeTeamName: m.homeTeamName,
            awayTeamName: m.awayTeamName,
            status: m.status,
            homeScoreHalf: m.homeScoreHalf ?? null,
            awayScoreHalf: m.awayScoreHalf ?? null,
            homeScoreFull: m.homeScoreFull ?? null,
            awayScoreFull: m.awayScoreFull ?? null,
            decidedBy: m.decidedBy,
            winnerSide: m.winnerSide ?? null,
          })),
        });
      }

      await tx.leagueGroup.update({
        where: { id: input.leagueGroupId },
        data: {
          matchesSyncedAt: input.syncedAt,
          matchesError: null,
        },
      });
    });
  }

  async recordGroupMatchesError(
    leagueGroupId: string,
    errorMessage: string
  ): Promise<void> {
    await prisma.leagueGroup.update({
      where: { id: leagueGroupId },
      data: {
        matchesError: errorMessage.slice(0, 500),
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
            leagueGroup: true,
          },
        },
        competitionLinks: {
          where: { status: { not: "DISMISSED" } },
          orderBy: [{ role: "asc" }, { linkedAt: "desc" }],
          include: {
            leagueGroup: true,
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
            venue: { select: { name: true } },
            matchDetails: {
              select: {
                opponentName: true,
                isHome: true,
                homeScoreHalf: true,
                awayScoreHalf: true,
                homeScoreFull: true,
                awayScoreFull: true,
                scoreManuallyEdited: true,
                officialHomeScoreFull: true,
                officialAwayScoreFull: true,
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

    // Defensiv-Deduplizierung für den Fall, dass Alt-/Seed-Link und Live-Link auf dieselbe externe Staffel zeigen
    const linkPriority = (l: (typeof team.competitionLinks)[number]): number => {
      let score = 0;
      if (l.leagueGroup.isActive) score += 1000;
      if (l.status !== "PENDING_REVIEW" && l.status !== "DISMISSED") score += 200;
      if (l.leagueGroup.standingsStatus === "AVAILABLE") score += 100;
      if (l.role === "PRIMARY") score += 50;
      if (l.status === "ACTIVE") score += 25;
      return score;
    };

    const dedupedLinks: Array<(typeof team.competitionLinks)[number]> = [];
    const mergedLinkIdToWinnerId = new Map<string, string>();
    const mergedGroupIdToWinnerGroupId = new Map<string, string>();

    const sortedForDedup = [...team.competitionLinks].sort((a, b) => {
      const diff = linkPriority(b) - linkPriority(a);
      if (diff !== 0) return diff;
      return b.linkedAt.getTime() - a.linkedAt.getTime();
    });

    for (const candidate of sortedForDedup) {
      const existingWinner = dedupedLinks.find((w) =>
        areSameExternalCompetitionGroup(
          {
            id: w.leagueGroupId,
            federationCode: w.leagueGroup.federationCode,
            seasonName: w.leagueGroup.seasonName,
            name: w.leagueGroup.name,
            externalGroupId: w.leagueGroup.externalGroupId,
            externalUrl: w.leagueGroup.externalUrl,
            isActive: w.leagueGroup.isActive,
          },
          {
            id: candidate.leagueGroupId,
            federationCode: candidate.leagueGroup.federationCode,
            seasonName: candidate.leagueGroup.seasonName,
            name: candidate.leagueGroup.name,
            externalGroupId: candidate.leagueGroup.externalGroupId,
            externalUrl: candidate.leagueGroup.externalUrl,
            isActive: candidate.leagueGroup.isActive,
          }
        )
      );

      if (existingWinner) {
        mergedLinkIdToWinnerId.set(candidate.id, existingWinner.id);
        mergedGroupIdToWinnerGroupId.set(
          candidate.leagueGroupId,
          existingWinner.leagueGroupId
        );
        // Falls der weggefallene Alt-Link PRIMARY/ACTIVE war, Status sauber auf den aktiven Live-Gewinner heben
        if (
          candidate.role === "PRIMARY" &&
          existingWinner.role !== "PRIMARY" &&
          existingWinner.phaseType !== "CUP"
        ) {
          existingWinner.role = "PRIMARY";
          existingWinner.status = "ACTIVE";
        }
        continue;
      }

      dedupedLinks.push(candidate);
    }

    const effectiveRequestedCompetitionId = requestedCompetitionId
      ? (mergedLinkIdToWinnerId.get(requestedCompetitionId) ??
        requestedCompetitionId)
      : null;

    const activeLinks = dedupedLinks.filter(
      (l) => l.status !== "PENDING_REVIEW" && l.status !== "DISMISSED"
    );

    const selectedLink =
      (effectiveRequestedCompetitionId
        ? activeLinks.find((l) => l.id === effectiveRequestedCompetitionId)
        : null) ??
      activeLinks.find((l) => l.role === "PRIMARY") ??
      activeLinks.find((l) => l.phaseType !== "CUP") ??
      activeLinks[0] ??
      null;

    const groupTeam = selectedLink?.leagueGroupTeam ?? team.leagueGroupTeam;
    const group =
      selectedLink?.leagueGroup ?? team.leagueGroupTeam?.leagueGroup ?? null;

    // Gezielt nur für die ausgewählte Gruppe Tabellenzeilen + Gruppenspiele laden (kein Overfetching)
    const [standingRows, groupMatchRows] = group
      ? await Promise.all([
          prisma.leagueGroupStanding.findMany({
            where: { leagueGroupId: group.id },
            orderBy: { position: "asc" },
          }),
          prisma.leagueGroupMatch.findMany({
            where: { leagueGroupId: group.id },
            orderBy: [
              { roundOrder: "asc" },
              { bracketSlot: "asc" },
              { startsAt: "asc" },
            ],
          }),
        ])
      : [[], []];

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
      competitions: dedupedLinks.map((l) => {
        const hasTable = resolveCompetitionHasTable(
          l.phaseType,
          l.leagueGroup.standingsStatus
        );
        const competitionKind: CompetitionKind =
          l.phaseType === "CUP"
            ? hasTable
              ? "CUP_GROUP"
              : "CUP_KO"
            : "LEAGUE";
        return {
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
          competitionKind,
          origin: l.origin,
          isManualPrimary: l.isManualPrimary,
          hasTable,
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
        };
      }),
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
                matchesSyncedAt: group.matchesSyncedAt,
                matchesError: group.matchesError,
              },
            }
          : null,
      teamNameMatchHint: matchingSource?.teamNameMatch ?? null,
      primarySourceStatus: matchingSource?.lastSyncStatus ?? null,
      primarySourceError: matchingSource?.lastSyncError ?? null,
      rows: standingRows.map(mapStandingRow),
      groupMatches: groupMatchRows.map(mapGroupMatchRow),
      matches: team.events
        .filter((e) => e.matchDetails !== null)
        .map((e) => ({
          eventId: e.id,
          leagueGroupId: e.leagueGroupId
            ? (mergedGroupIdToWinnerGroupId.get(e.leagueGroupId) ??
              e.leagueGroupId)
            : null,
          startAt: e.startAt,
          isCancelled: e.isCancelled,
          opponentName: e.matchDetails!.opponentName,
          isHome: e.matchDetails!.isHome,
          venueName: e.venue?.name ?? null,
          homeScoreHalf: e.matchDetails!.homeScoreHalf ?? null,
          awayScoreHalf: e.matchDetails!.awayScoreHalf ?? null,
          homeScoreFull: e.matchDetails!.homeScoreFull,
          awayScoreFull: e.matchDetails!.awayScoreFull,
          scoreUpdatedAt: e.matchDetails!.updatedAt,
          scoreManuallyEdited: e.matchDetails!.scoreManuallyEdited,
          hasOfficialScore:
            e.matchDetails!.officialHomeScoreFull !== null &&
            e.matchDetails!.officialAwayScoreFull !== null,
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
