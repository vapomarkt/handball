import { LeagueProviderRegistry } from "../adapters/league-data-provider";
import type {
  ClubTeamStandingsRecord,
  StandingsRepository,
  StoredLeagueGroupMatchRow,
  StoredLeagueGroupStandingRow,
  TeamMatchSnapshotForStandings,
  TeamStandingsContextRecord,
  UpsertLeagueGroupMatchInput,
  UpsertLeagueGroupStandingRowInput,
} from "../adapters/standings-repository";
import { DomainError } from "../errors";
import {
  canManageClub,
  canManageEvents,
  canViewTeam,
  isTeamStaff,
  type ViewerContext,
} from "../policies/rbac";
import type { LeagueAgeGroup } from "../schemas/league-catalog";
import {
  type ClubStandingsOverviewDTO,
  type ClubTeamStandingSummaryDTO,
  type CompetitionMatchDTO,
  type CupOverviewDTO,
  type CupRoundDTO,
  type LeagueStandingRowDTO,
  type StandingDirectMatchDTO,
  type StandingsStaleHintDTO,
  type StandingsZoneConfig,
  type StandingZoneType,
  type TeamStandingsAvailability,
  type TeamStandingsOverviewDTO,
  UpdateTeamStandingsSettingsSchema,
} from "../schemas/standings";
import {
  canRenderKnockoutBracket,
  deriveCupStatusSummary,
  normalizeCupRound,
} from "./nuliga-group-matches-parser";
import { toBerlinDateKey } from "./nuliga-match-results";
import { teamNamesMatch } from "./nuliga-opponent-players";

const UPCOMING_CUTOFF_MS = 2 * 60 * 60 * 1000;
const STALE_CLUB_SYNC_MS = 48 * 60 * 60 * 1000;
const MANUAL_REFRESH_COOLDOWN_MS = 5 * 60 * 1000;
const READ_TIME_PROMOTION_LEAD_MS = 3 * 24 * 60 * 60 * 1000;

export function isYouthNoTableAgeGroup(
  ageGroup: LeagueAgeGroup | null | undefined
): boolean {
  return ageGroup === "YOUTH_F_MINI";
}

function roundOneDecimal(value: number): number {
  return Math.round(value * 10) / 10;
}

function resolveZoneType(
  row: Pick<StoredLeagueGroupStandingRow, "rank" | "status" | "zoneType">,
  zoneConfig: StandingsZoneConfig | null
): StandingZoneType | null {
  if (row.status !== "ACTIVE" || row.rank === null) return null;

  if (zoneConfig) {
    if (zoneConfig.promotionRanks.includes(row.rank)) return "PROMOTION";
    if (zoneConfig.relegationPlayoffRanks.includes(row.rank)) return "PLAYOFF";
    if (zoneConfig.relegationRanks.includes(row.rank)) return "RELEGATION";
    // Wenn Staff explizit eine Zonen-Konfiguration gepflegt hat, gilt diese maßgeblich
    const hasCustomZones =
      zoneConfig.promotionRanks.length > 0 ||
      zoneConfig.relegationPlayoffRanks.length > 0 ||
      zoneConfig.relegationRanks.length > 0;
    if (hasCustomZones) return null;
  }

  return row.zoneType ?? null;
}

function findOwnRow(
  rows: readonly StoredLeagueGroupStandingRow[],
  hints: {
    leagueGroupTeamId?: string | null;
    externalTeamId?: string | null;
    groupTeamName?: string | null;
    teamNameMatchHint?: string | null;
    teamName?: string | null;
  }
): StoredLeagueGroupStandingRow | null {
  if (rows.length === 0) return null;

  if (hints.leagueGroupTeamId) {
    const byLink = rows.find(
      (r) => r.leagueGroupTeamId === hints.leagueGroupTeamId
    );
    if (byLink) return byLink;
  }

  if (hints.externalTeamId) {
    const byExt = rows.find((r) => r.externalTeamId === hints.externalTeamId);
    if (byExt) return byExt;
  }

  const nameCandidates = [
    hints.groupTeamName,
    hints.teamNameMatchHint,
    hints.teamName,
  ].filter((n): n is string => Boolean(n && n.trim().length > 0));

  for (const candidate of nameCandidates) {
    const found = rows.find((r) => teamNamesMatch(r.teamName, candidate));
    if (found) return found;
  }

  return null;
}

/**
 * Findet die passende Tabellenzeile für einen Gegnernamen (z. B. aus Nächstes Punktspiel,
 * EventDetailDialog oder ScoutingPanel) mit tolerantem Teamnamen-Matching.
 */
export function findStandingRowForOpponent(
  rows: readonly LeagueStandingRowDTO[],
  opponentName: string | null | undefined
): LeagueStandingRowDTO | null {
  if (!opponentName || rows.length === 0) return null;
  const trimmed = opponentName.trim();
  if (!trimmed) return null;
  return (
    rows.find((r) => !r.isOwnTeam && teamNamesMatch(r.teamName, trimmed)) ??
    null
  );
}

/**
 * Berechnet einen knappen, praxisnahen Direkter-Vergleich-Hinweis für Trainer
 * auf Basis bereits gespielter Saison-Duelle gegen einen Tabellengegner.
 */
export function computeHeadToHeadHint(
  directMatches: readonly StandingDirectMatchDTO[]
): string | null {
  const finished = directMatches.filter(
    (m) =>
      m.isFinished &&
      m.ownScore !== null &&
      m.opponentScore !== null
  );
  if (finished.length === 0) return null;

  if (finished.length === 1) {
    const m = finished[0];
    const diff = m.ownScore! - m.opponentScore!;
    if (diff > 0) {
      return `Hinspiel ${m.ownScore}:${m.opponentScore} gewonnen (+${diff}) · im Rückspiel reicht eine Niederlage mit max. ${diff - 1} ${diff - 1 === 1 ? "Tor" : "Toren"} für den direkten Vergleich (bei gleicher Tordifferenz gilt die Verbands-Durchführungsbestimmung).`;
    }
    if (diff < 0) {
      const deficit = Math.abs(diff);
      return `Hinspiel ${m.ownScore}:${m.opponentScore} verloren (${diff}) · ab +${deficit + 1} Toren im Rückspiel liegt der direkte Vergleich sicher bei uns.`;
    }
    return `Hinspiel ${m.ownScore}:${m.opponentScore} unentschieden · ein Sieg im Rückspiel entscheidet den direkten Vergleich für uns.`;
  }

  const totalOwn = finished.reduce((sum, m) => sum + (m.ownScore ?? 0), 0);
  const totalOpp = finished.reduce((sum, m) => sum + (m.opponentScore ?? 0), 0);
  const diff = totalOwn - totalOpp;
  if (diff > 0) {
    return `Direkter Vergleich gewonnen (${totalOwn}:${totalOpp} Tore, +${diff}).`;
  }
  if (diff < 0) {
    return `Direkter Vergleich verloren (${totalOwn}:${totalOpp} Tore, ${diff}).`;
  }
  return `Direkter Vergleich ausgeglichen (${totalOwn}:${totalOpp} Tore).`;
}

/**
 * Formatiert den vereinsweiten Tabellen-Kurzbericht als sauberen Klartext
 * für Vorstand, Pressewart oder WhatsApp-Mitteilungen.
 */
export function formatClubStandingsClipboardSummary(
  clubName: string,
  teams: readonly ClubTeamStandingSummaryDTO[]
): string {
  const withTable = teams.filter(
    (t) =>
      t.availability === "AVAILABLE" &&
      t.rank !== null &&
      t.plusPoints !== null &&
      t.minusPoints !== null
  );

  const lines: string[] = [`Tabellenstand · ${clubName}`];
  if (withTable.length === 0) {
    lines.push("Aktuell liegen noch keine synchronisierten Tabellenstände vor.");
    return lines.join("\n");
  }

  for (const t of withTable) {
    const diff =
      t.goalDiff !== null
        ? t.goalDiff > 0
          ? `+${t.goalDiff}`
          : String(t.goalDiff)
        : "0";
    const leaguePart = t.groupName ?? t.leagueName ?? "";
    const gamesPart = t.played !== null ? ` · ${t.played} Sp.` : "";
    lines.push(
      `• ${t.teamName}${leaguePart ? ` (${leaguePart})` : ""}: Platz ${t.rank}/${t.activeTeamCount} · ${t.plusPoints}:${t.minusPoints} Pkt. (${diff}${gamesPart})`
    );
  }

  return lines.join("\n");
}

function buildDirectMatchesForTeam(
  rowTeamName: string,
  matches: readonly TeamMatchSnapshotForStandings[]
): StandingDirectMatchDTO[] {
  return matches
    .filter((m) => !m.isCancelled && teamNamesMatch(m.opponentName, rowTeamName))
    .sort((a, b) => a.startAt.getTime() - b.startAt.getTime())
    .map((m) => {
      const hasScore =
        m.homeScoreFull !== null && m.awayScoreFull !== null;
      const ownScore = hasScore
        ? m.isHome
          ? m.homeScoreFull!
          : m.awayScoreFull!
        : null;
      const opponentScore = hasScore
        ? m.isHome
          ? m.awayScoreFull!
          : m.homeScoreFull!
        : null;
      const outcome: "WIN" | "DRAW" | "LOSS" | null =
        ownScore !== null && opponentScore !== null
          ? ownScore > opponentScore
            ? "WIN"
            : ownScore < opponentScore
              ? "LOSS"
              : "DRAW"
          : null;

      return {
        eventId: m.eventId,
        startAt: m.startAt.toISOString(),
        isHome: m.isHome,
        isFinished: hasScore,
        ownScore,
        opponentScore,
        scoreText:
          ownScore !== null && opponentScore !== null
            ? `${ownScore}:${opponentScore}`
            : null,
        outcome,
      };
    });
}

function computeStaleHint(
  matches: readonly TeamMatchSnapshotForStandings[],
  syncedAt: Date | null,
  ownStanding: LeagueStandingRowDTO | null
): StandingsStaleHintDTO | null {
  if (!ownStanding) return null;

  const finishedMatches = matches
    .filter(
      (m) =>
        !m.isCancelled &&
        m.homeScoreFull !== null &&
        m.awayScoreFull !== null
    )
    .sort((a, b) => b.startAt.getTime() - a.startAt.getTime());

  if (finishedMatches.length === 0) return null;
  const latest = finishedMatches[0];

  const latestOwn = latest.isHome ? latest.homeScoreFull! : latest.awayScoreFull!;
  const latestOpp = latest.isHome ? latest.awayScoreFull! : latest.homeScoreFull!;

  const moreLocalGamesThanTable = finishedMatches.length > ownStanding.played;

  // Wenn alle lokal abgeschlossenen Spiele exakt zur offiziellen Tabelle passen
  // (Spiele, eigene Tore und Gegentore stimmen überein), ist das Ergebnis sicher verrechnet.
  if (finishedMatches.length === ownStanding.played) {
    let localGoalsFor = 0;
    let localGoalsAgainst = 0;
    for (const m of finishedMatches) {
      localGoalsFor += m.isHome ? m.homeScoreFull! : m.awayScoreFull!;
      localGoalsAgainst += m.isHome ? m.awayScoreFull! : m.homeScoreFull!;
    }
    if (
      localGoalsFor === ownStanding.goalsFor &&
      localGoalsAgainst === ownStanding.goalsAgainst
    ) {
      return null;
    }
  }

  const syncedMs = syncedAt ? syncedAt.getTime() : 0;
  const latestScoreMs = (latest.scoreUpdatedAt ?? latest.startAt).getTime();

  // Zeitstempel-Warnung nur für manuell gepflegte / noch nicht offiziell bestätigte Ergebnisse –
  // nicht wenn z. B. Kader, Trikots, Notizen oder ein Sync/Deploy `matchDetails.updatedAt` aktualisiert haben.
  const isManualOrUnconfirmedScore =
    latest.scoreManuallyEdited === true ||
    (latest.hasOfficialScore !== true && latest.scoreManuallyEdited !== false);
  const newerLocalScoreThanSync =
    syncedAt !== null &&
    latestScoreMs > syncedMs &&
    isManualOrUnconfirmedScore;

  if (!moreLocalGamesThanTable && !newerLocalScoreThanSync) {
    return null;
  }

  return {
    hasNewerLocalResult: true,
    latestLocalMatchOpponent: latest.opponentName,
    latestLocalMatchScore: `${latestOwn}:${latestOpp}`,
    latestLocalMatchAt: latest.startAt.toISOString(),
  };
}

export interface StandingsSyncPort {
  syncGroupStandings(
    leagueGroupId: string,
    options?: { bestEffort?: boolean; now?: Date }
  ): Promise<void>;
  syncGroupMatches?(
    leagueGroupId: string,
    options?: { bestEffort?: boolean; now?: Date }
  ): Promise<void>;
}

function isOwnGroupMatchSide(
  teamId: string | null,
  teamName: string,
  ownHints: {
    leagueGroupTeamId?: string | null;
    candidates: readonly string[];
  }
): boolean {
  if (ownHints.leagueGroupTeamId && teamId === ownHints.leagueGroupTeamId) {
    return true;
  }
  return ownHints.candidates.some((c) => teamNamesMatch(teamName, c));
}

function mapLocalMatchToCompetitionMatch(
  m: TeamMatchSnapshotForStandings,
  ownTeamLabel: string,
  defaultRound: { roundName: string | null; roundOrder: number | null }
): CompetitionMatchDTO {
  const hasScore = m.homeScoreFull !== null && m.awayScoreFull !== null;
  const homeTeamName = m.isHome ? ownTeamLabel : m.opponentName;
  const awayTeamName = m.isHome ? m.opponentName : ownTeamLabel;
  const winnerSide: "HOME" | "AWAY" | null =
    hasScore && m.homeScoreFull !== m.awayScoreFull
      ? m.homeScoreFull! > m.awayScoreFull!
        ? "HOME"
        : "AWAY"
      : null;

  return {
    id: `local-${m.eventId}`,
    externalMatchId: null,
    eventId: m.eventId,
    matchNumber: null,
    roundName: defaultRound.roundName,
    roundOrder: defaultRound.roundOrder,
    bracketSlot: null,
    startsAt: m.startAt.toISOString(),
    timeTbd: false,
    venueName: m.venueName ?? null,
    homeTeamName,
    awayTeamName,
    isOwnMatch: true,
    isOwnHome: m.isHome,
    status: m.isCancelled ? "CANCELLED" : hasScore ? "FINISHED" : "SCHEDULED",
    homeScoreHalf: m.homeScoreHalf ?? null,
    awayScoreHalf: m.awayScoreHalf ?? null,
    homeScoreFull: m.homeScoreFull,
    awayScoreFull: m.awayScoreFull,
    decidedBy: "REGULAR",
    winnerSide,
  };
}

function findMatchingLocalEventId(
  gm: StoredLeagueGroupMatchRow,
  isOwnHome: boolean,
  localMatches: readonly TeamMatchSnapshotForStandings[]
): string | null {
  const opponentName = isOwnHome ? gm.awayTeamName : gm.homeTeamName;
  const gmDateKey = gm.startsAt ? toBerlinDateKey(gm.startsAt) : null;

  const exactDate = gmDateKey
    ? localMatches.find(
        (m) =>
          toBerlinDateKey(m.startAt) === gmDateKey &&
          teamNamesMatch(m.opponentName, opponentName)
      )
    : undefined;
  if (exactDate) return exactDate.eventId;

  const byOpponent = localMatches.find(
    (m) =>
      m.isHome === isOwnHome && teamNamesMatch(m.opponentName, opponentName)
  );
  return byOpponent?.eventId ?? null;
}

function buildCupRoundsFromMatches(
  matches: readonly CompetitionMatchDTO[],
  fallbackRoundName: string
): CupRoundDTO[] {
  const map = new Map<
    string,
    {
      roundKey: string;
      roundName: string;
      roundOrder: number;
      matches: CompetitionMatchDTO[];
    }
  >();

  for (const m of matches) {
    const roundName = m.roundName?.trim() || fallbackRoundName;
    const roundOrder = m.roundOrder ?? 50;
    const roundKey = `${roundOrder}:${roundName.toLowerCase()}`;
    let bucket = map.get(roundKey);
    if (!bucket) {
      bucket = { roundKey, roundName, roundOrder, matches: [] };
      map.set(roundKey, bucket);
    }
    bucket.matches.push(m);
  }

  return Array.from(map.values())
    .sort((a, b) => a.roundOrder - b.roundOrder)
    .map((bucket) => ({
      roundKey: bucket.roundKey,
      roundName: bucket.roundName,
      roundOrder: bucket.roundOrder,
      matches: [...bucket.matches].sort((a, b) => {
        const slotDiff = (a.bracketSlot ?? 999) - (b.bracketSlot ?? 999);
        if (slotDiff !== 0) return slotDiff;
        return (a.startsAt ?? "").localeCompare(b.startsAt ?? "");
      }),
      hasOwnMatch: bucket.matches.some((m) => m.isOwnMatch),
    }));
}

export class StandingsService implements StandingsSyncPort {
  private primaryReevaluator?: (teamId: string) => Promise<void>;

  constructor(
    private readonly repo: StandingsRepository,
    private readonly providerRegistry: LeagueProviderRegistry
  ) {}

  setPrimaryReevaluator(fn: (teamId: string) => Promise<void>): void {
    this.primaryReevaluator = fn;
  }

  async syncGroupStandings(
    leagueGroupId: string,
    options?: { bestEffort?: boolean; now?: Date }
  ): Promise<void> {
    const group = await this.repo.findGroupForStandingsSync(leagueGroupId);
    if (!group) return;
    const syncedAt = options?.now ?? new Date();

    const provider = this.providerRegistry.get(group.externalProvider);
    if (!provider || !provider.fetchGroupStandings) {
      await this.repo.replaceGroupStandings({
        leagueGroupId: group.id,
        status: isYouthNoTableAgeGroup(group.ageGroup)
          ? "NOT_APPLICABLE_YOUTH"
          : "UNAVAILABLE",
        syncedAt,
        rows: [],
      });
      return;
    }

    try {
      const sampleTeamUrl =
        group.teams.find((t) => Boolean(t.externalUrl))?.externalUrl ?? null;

      const fetched = await provider.fetchGroupStandings({
        groupId: group.id,
        groupName: group.name,
        seasonName: group.seasonName,
        federationCode: group.federationCode,
        ageGroup: group.ageGroup,
        gender: group.gender,
        externalGroupId: group.externalGroupId,
        externalUrl: group.externalUrl,
        sampleTeamUrl,
        clubNames: group.teams
          .map((t) => t.clubName || t.name)
          .filter((n) => n.trim().length >= 2),
      });

      const byExternalId = new Map(
        group.teams.map((t) => [t.externalTeamId, t.id] as const)
      );

      const mappedRows: UpsertLeagueGroupStandingRowInput[] = fetched.rows.map(
        (r) => {
          let matchedGroupTeamId: string | null = null;
          if (r.externalTeamId && byExternalId.has(r.externalTeamId)) {
            matchedGroupTeamId = byExternalId.get(r.externalTeamId) ?? null;
          } else {
            const byName = group.teams.find(
              (t) =>
                teamNamesMatch(t.name, r.teamName) ||
                teamNamesMatch(t.clubName, r.teamName)
            );
            matchedGroupTeamId = byName?.id ?? null;
          }

          return {
            leagueGroupTeamId: matchedGroupTeamId,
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
          };
        }
      );

      // Falls Self-Healing über clubSearch/clubTeams eine aktuellere Staffelseite gefunden hat, dauerhaft speichern
      let resolvedExternalUrl: string | null | undefined;
      let resolvedExternalGroupId: string | null | undefined;
      if (
        fetched.sourceUrl &&
        fetched.sourceUrl !== group.externalUrl &&
        fetched.sourceUrl.includes("groupPage")
      ) {
        resolvedExternalUrl = fetched.sourceUrl;
        const matchGroupId = fetched.sourceUrl.match(/[?&]group=(\d+)/i)?.[1];
        if (matchGroupId) resolvedExternalGroupId = matchGroupId;
      }

      await this.repo.replaceGroupStandings({
        leagueGroupId: group.id,
        status: fetched.status,
        syncedAt,
        rows: mappedRows,
        ...(resolvedExternalUrl ? { resolvedExternalUrl } : {}),
        ...(resolvedExternalGroupId ? { resolvedExternalGroupId } : {}),
      });
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Tabellen-Abruf fehlgeschlagen.";
      await this.repo.recordGroupStandingsError(group.id, message);
      if (!options?.bestEffort) {
        throw err;
      }
    }
  }

  async syncGroupMatches(
    leagueGroupId: string,
    options?: { bestEffort?: boolean; now?: Date }
  ): Promise<void> {
    if (!this.repo.replaceGroupMatches || !this.repo.recordGroupMatchesError) {
      return;
    }
    const group = await this.repo.findGroupForStandingsSync(leagueGroupId);
    if (!group) return;
    const syncedAt = options?.now ?? new Date();

    const provider = this.providerRegistry.get(group.externalProvider);
    if (!provider || !provider.fetchGroupMatches) {
      return;
    }

    try {
      const sampleTeamUrl =
        group.teams.find((t) => Boolean(t.externalUrl))?.externalUrl ?? null;

      const fetched = await provider.fetchGroupMatches({
        groupId: group.id,
        groupName: group.name,
        seasonName: group.seasonName,
        federationCode: group.federationCode,
        externalGroupId: group.externalGroupId,
        externalUrl: group.externalUrl,
        sampleTeamUrl,
      });

      const byExternalId = new Map(
        group.teams.map((t) => [t.externalTeamId, t.id] as const)
      );
      const resolveGroupTeamId = (
        externalId: string | null | undefined,
        teamName: string
      ): string | null => {
        if (externalId && byExternalId.has(externalId)) {
          return byExternalId.get(externalId) ?? null;
        }
        const byName = group.teams.find(
          (t) =>
            teamNamesMatch(t.name, teamName) ||
            teamNamesMatch(t.clubName, teamName)
        );
        return byName?.id ?? null;
      };

      const mappedMatches: UpsertLeagueGroupMatchInput[] = fetched.matches.map(
        (m) => ({
          externalMatchId: m.externalMatchId,
          matchNumber: m.matchNumber ?? null,
          roundName: m.roundName ?? null,
          roundOrder: m.roundOrder ?? null,
          bracketSlot: m.bracketSlot ?? null,
          startsAt: m.startsAt ?? null,
          timeTbd: m.timeTbd ?? false,
          venueName: m.venueName ?? null,
          homeGroupTeamId: resolveGroupTeamId(
            m.homeExternalTeamId,
            m.homeTeamName
          ),
          awayGroupTeamId: resolveGroupTeamId(
            m.awayExternalTeamId,
            m.awayTeamName
          ),
          homeTeamName: m.homeTeamName,
          awayTeamName: m.awayTeamName,
          status: m.status,
          homeScoreHalf: m.homeScoreHalf ?? null,
          awayScoreHalf: m.awayScoreHalf ?? null,
          homeScoreFull: m.homeScoreFull ?? null,
          awayScoreFull: m.awayScoreFull ?? null,
          decidedBy: m.decidedBy,
          winnerSide: m.winnerSide ?? null,
        })
      );

      await this.repo.replaceGroupMatches({
        leagueGroupId: group.id,
        syncedAt,
        matches: mappedMatches,
      });
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Pokal-/Spielrunden-Abruf fehlgeschlagen.";
      await this.repo.recordGroupMatchesError(group.id, message);
      if (!options?.bestEffort) {
        throw err;
      }
    }
  }

  async getTeamStandings(
    viewer: ViewerContext,
    teamId: string,
    nowMsOrOptions:
      | number
      | { competitionId?: string | null; nowMs?: number } = Date.now()
  ): Promise<TeamStandingsOverviewDTO> {
    const options =
      typeof nowMsOrOptions === "number"
        ? { nowMs: nowMsOrOptions, competitionId: null }
        : {
            nowMs: nowMsOrOptions.nowMs ?? Date.now(),
            competitionId: nowMsOrOptions.competitionId ?? null,
          };

    let ctx = await this.repo.findTeamStandingsContext(teamId, {
      competitionId: options.competitionId,
    });
    if (!ctx) {
      throw DomainError.notFound("Mannschaft nicht gefunden.");
    }
    if (!canViewTeam(viewer, ctx.teamId, ctx.clubId)) {
      throw DomainError.forbidden("Kein Zugriff auf diese Mannschaft.");
    }

    // Leichtgewichtiger Read-Time-Check: Falls kein expliziter Wettbewerb angefordert wurde
    // und eine UPCOMING-Folgephase das 3-Tage-Vorlauffenster erreicht hat (oder PRIMARY abgeschlossen ist),
    // einmalig sauber neu bewerten, damit man immer direkt in der aktuellen Staffel landet.
    if (!options.competitionId && this.primaryReevaluator && ctx.competitions?.length) {
      const upcomingReady = ctx.competitions.some(
        (c) =>
          c.status === "UPCOMING" &&
          c.phaseType !== "CUP" &&
          (c.firstMatchAt === null ||
            new Date(c.firstMatchAt).getTime() <=
              options.nowMs + READ_TIME_PROMOTION_LEAD_MS)
      );
      if (upcomingReady) {
        try {
          await this.primaryReevaluator(teamId);
          const reevaluated = await this.repo.findTeamStandingsContext(teamId, {
            competitionId: null,
          });
          if (reevaluated) ctx = reevaluated;
        } catch {
          // Best effort – bestehender Kontext bleibt nutzbar
        }
      }
    }

    // Einmaliger Best-Effort-Erstbezug (inkl. einmaliger Selbstheilung bei altem 404-Fehler)
    const initialGroup = ctx.leagueGroupTeam?.group;
    const currentActiveCompetitionId = ctx.activeCompetitionId;
    const activeCompetitionLink = ctx.competitions?.find(
      (c) => c.id === currentActiveCompetitionId
    );
    const isCupCompetition =
      activeCompetitionLink?.phaseType === "CUP" ||
      initialGroup?.standingsStatus === "UNSUPPORTED_COMPETITION";
    const isRetryableLegacy404 =
      initialGroup?.standingsError ===
      "Abruf der Liga-Quelle fehlgeschlagen (HTTP 404).";

    let didSync = false;
    if (
      initialGroup &&
      !initialGroup.standingsSyncedAt &&
      (!initialGroup.standingsError || isRetryableLegacy404) &&
      ctx.rows.length === 0 &&
      !isYouthNoTableAgeGroup(ctx.ageGroup) &&
      this.providerRegistry.get(initialGroup.externalProvider)
        ?.fetchGroupStandings
    ) {
      await this.syncGroupStandings(initialGroup.id, {
        bestEffort: true,
        now: new Date(options.nowMs),
      });
      didSync = true;
    }

    // Erstbezug aller Pokalrunden-Paarungen bei CUP-Wettbewerben
    if (
      initialGroup &&
      isCupCompetition &&
      !initialGroup.matchesSyncedAt &&
      !initialGroup.matchesError &&
      (ctx.groupMatches?.length ?? 0) === 0 &&
      this.providerRegistry.get(initialGroup.externalProvider)?.fetchGroupMatches
    ) {
      await this.syncGroupMatches(initialGroup.id, {
        bestEffort: true,
        now: new Date(options.nowMs),
      });
      didSync = true;
    }

    if (didSync) {
      const reloaded = await this.repo.findTeamStandingsContext(teamId, {
        competitionId: options.competitionId,
      });
      if (reloaded) ctx = reloaded;
    }

    const viewerIsStaff = isTeamStaff(viewer, ctx.teamId, ctx.clubId);
    return this.buildTeamStandingsOverview(ctx, viewerIsStaff, options.nowMs);
  }

  async refreshTeamStandings(
    viewer: ViewerContext,
    teamId: string,
    nowMsOrOptions:
      | number
      | { competitionId?: string | null; nowMs?: number } = Date.now()
  ): Promise<TeamStandingsOverviewDTO> {
    const options =
      typeof nowMsOrOptions === "number"
        ? { nowMs: nowMsOrOptions, competitionId: null }
        : {
            nowMs: nowMsOrOptions.nowMs ?? Date.now(),
            competitionId: nowMsOrOptions.competitionId ?? null,
          };

    const ctx = await this.repo.findTeamStandingsContext(teamId, {
      competitionId: options.competitionId,
    });
    if (!ctx) {
      throw DomainError.notFound("Mannschaft nicht gefunden.");
    }
    if (!canManageEvents(viewer, ctx.teamId, ctx.clubId)) {
      throw DomainError.forbidden(
        "Nur Trainer, Co-Trainer, Betreuer oder Vereins-Admins dürfen die Tabelle manuell aktualisieren."
      );
    }

    const group = ctx.leagueGroupTeam?.group;
    if (!group) {
      throw DomainError.validation(
        "Diese Mannschaft ist noch mit keiner offiziellen Verbandsstaffel verknüpft."
      );
    }

    const activeComp = ctx.competitions?.find(
      (c) => c.id === ctx.activeCompetitionId
    );
    const isCup =
      activeComp?.phaseType === "CUP" ||
      group.standingsStatus === "UNSUPPORTED_COMPETITION";
    const latestSyncDate =
      isCup && group.matchesSyncedAt
        ? group.standingsSyncedAt &&
          group.standingsSyncedAt.getTime() > group.matchesSyncedAt.getTime()
          ? group.standingsSyncedAt
          : group.matchesSyncedAt
        : group.standingsSyncedAt;

    if (
      latestSyncDate &&
      options.nowMs - latestSyncDate.getTime() < MANUAL_REFRESH_COOLDOWN_MS
    ) {
      const waitMinutes = Math.max(
        1,
        Math.ceil(
          (MANUAL_REFRESH_COOLDOWN_MS -
            (options.nowMs - latestSyncDate.getTime())) /
            60_000
        )
      );
      throw DomainError.validation(
        `Die Tabelle wurde gerade erst aktualisiert. Bitte in ca. ${waitMinutes} Min. erneut versuchen.`
      );
    }

    await this.syncGroupStandings(group.id, {
      bestEffort: isCup,
      now: new Date(options.nowMs),
    });

    if (isCup) {
      await this.syncGroupMatches(group.id, {
        bestEffort: false,
        now: new Date(options.nowMs),
      });
    }

    const refreshed = await this.repo.findTeamStandingsContext(teamId, {
      competitionId: options.competitionId,
    });
    if (!refreshed) {
      throw DomainError.notFound("Mannschaft nicht gefunden.");
    }
    return this.buildTeamStandingsOverview(refreshed, true, options.nowMs);
  }

  async updateTeamStandingsSettings(
    viewer: ViewerContext,
    teamId: string,
    rawInput: unknown
  ): Promise<TeamStandingsOverviewDTO> {
    const ctx = await this.repo.findTeamStandingsContext(teamId);
    if (!ctx) {
      throw DomainError.notFound("Mannschaft nicht gefunden.");
    }
    if (!canManageEvents(viewer, ctx.teamId, ctx.clubId)) {
      throw DomainError.forbidden(
        "Nur Trainer, Co-Trainer, Betreuer oder Vereins-Admins dürfen Tabellen-Einstellungen ändern."
      );
    }

    const parsed = UpdateTeamStandingsSettingsSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw DomainError.validation(
        "Ungültige Tabellen-Einstellungen.",
        parsed.error.flatten().fieldErrors
      );
    }

    await this.repo.updateTeamStandingsSettings(teamId, {
      ...(parsed.data.showStandings !== undefined
        ? { showStandings: parsed.data.showStandings }
        : {}),
      ...(parsed.data.zoneConfig !== undefined
        ? { standingsZoneConfig: parsed.data.zoneConfig }
        : {}),
      ...(parsed.data.autoCompetitionSync !== undefined
        ? { autoCompetitionSync: parsed.data.autoCompetitionSync }
        : {}),
    });

    const updated = await this.repo.findTeamStandingsContext(teamId);
    if (!updated) {
      throw DomainError.notFound("Mannschaft nicht gefunden.");
    }
    return this.buildTeamStandingsOverview(updated, true);
  }

  async getClubStandings(
    viewer: ViewerContext,
    clubId: string,
    nowMs: number = Date.now()
  ): Promise<ClubStandingsOverviewDTO> {
    if (!canManageClub(viewer, clubId)) {
      throw DomainError.forbidden(
        "Nur Vereins-Admins dürfen den vereinsweiten Tabellen-Überblick abrufen."
      );
    }

    const teams = await this.repo.listClubTeamsWithStandings(clubId);
    const summaries: ClubTeamStandingSummaryDTO[] = teams.map((t) =>
      this.buildClubTeamSummary(t, nowMs)
    );

    return {
      clubId,
      teams: summaries,
      withStandingsCount: summaries.filter(
        (t) => t.availability === "AVAILABLE"
      ).length,
      withoutLeagueLinkCount: summaries.filter(
        (t) => t.attentionReason === "NO_LEAGUE_LINK"
      ).length,
      syncErrorCount: summaries.filter(
        (t) => t.attentionReason === "SYNC_ERROR"
      ).length,
      youthWithoutTableCount: summaries.filter(
        (t) => t.availability === "NOT_APPLICABLE_YOUTH"
      ).length,
    };
  }

  private buildTeamStandingsOverview(
    ctx: TeamStandingsContextRecord,
    viewerIsStaff: boolean,
    nowMs: number = Date.now()
  ): TeamStandingsOverviewDTO {
    const isYouthDefault = isYouthNoTableAgeGroup(ctx.ageGroup);
    const group = ctx.leagueGroupTeam?.group ?? null;

    const allCompetitions = ctx.competitions ?? [];
    const visibleCompetitions = allCompetitions.filter(
      (c) => c.status !== "DISMISSED" && c.status !== "PENDING_REVIEW"
    );
    const pendingTransitions = viewerIsStaff
      ? allCompetitions.filter((c) => c.status === "PENDING_REVIEW")
      : [];

    const activeCompetition =
      (ctx.activeCompetitionId
        ? visibleCompetitions.find((c) => c.id === ctx.activeCompetitionId)
        : null) ??
      visibleCompetitions.find((c) => c.role === "PRIMARY") ??
      visibleCompetitions[0] ??
      null;

    const isCupActive =
      activeCompetition?.phaseType === "CUP" ||
      group?.standingsStatus === "UNSUPPORTED_COMPETITION";

    // Letzter unbestätigter automatischer Übergang (nur für Staff zum einfachen Prüfen/Korrigieren)
    const recentAutoTransition = viewerIsStaff
      ? (visibleCompetitions.find(
          (c) =>
            !c.acknowledgedByStaffAt &&
            (c.origin === "AUTO_TRANSITION" ||
              c.origin === "AUTO_DISCOVERY" ||
              c.promotedAt !== null)
        ) ?? null)
      : null;

    const competitionMeta = {
      autoCompetitionSync: ctx.autoCompetitionSync ?? true,
      activeCompetitionId: activeCompetition?.id ?? ctx.activeCompetitionId ?? null,
      activeCompetitionPhase: activeCompetition?.phaseType ?? null,
      activeCompetitionStatus: activeCompetition?.status ?? null,
      competitions: visibleCompetitions,
      pendingTransitions,
      recentAutoTransition,
    };

    const isArchivedCompetition = activeCompetition?.status === "ARCHIVED";
    const cutoffMs = nowMs - UPCOMING_CUTOFF_MS;

    // Spiele sauber auf diesen Wettbewerb eingrenzen:
    // - Spiele, die explizit einer ANDEREN Staffel zugeordnet sind, niemals einmischen.
    // - Legacy-/Seed-Spiele ohne `leagueGroupId` bei mehreren Wettbewerben nur dann zuordnen,
    //   wenn der Gegner in dieser Tabelle vorkommt (und keine Datums-/Gegner-Dublette zu strikten Spielen besteht).
    const strictGroupMatches = group
      ? ctx.matches.filter((m) => m.leagueGroupId === group.id)
      : [];
    const unassignedMatches = group
      ? ctx.matches.filter(
          (m) => m.leagueGroupId === null || m.leagueGroupId === undefined
        )
      : [];
    const hasMultipleCompetitions = visibleCompetitions.length >= 2;
    const isDuplicateOfStrictMatch = (m: TeamMatchSnapshotForStandings) => {
      const mDate = toBerlinDateKey(m.startAt);
      return strictGroupMatches.some(
        (s) =>
          toBerlinDateKey(s.startAt) === mDate &&
          teamNamesMatch(s.opponentName, m.opponentName)
      );
    };
    const relevantUnassignedMatches =
      group && !isCupActive
        ? unassignedMatches.filter((m) => {
            if (isDuplicateOfStrictMatch(m)) return false;
            if (!hasMultipleCompetitions) return true;
            if (ctx.rows.length === 0) return false;
            const opponentInTable = ctx.rows.some((r) =>
              teamNamesMatch(r.teamName, m.opponentName)
            );
            if (!opponentInTable) return false;
            if (isArchivedCompetition) {
              const isFinished =
                m.homeScoreFull !== null && m.awayScoreFull !== null;
              return isFinished || m.startAt.getTime() < cutoffMs;
            }
            return true;
          })
        : [];
    const scopedMatches = group
      ? isCupActive
        ? strictGroupMatches
        : [...strictGroupMatches, ...relevantUnassignedMatches]
      : [];

    const ownTeamDisplayName =
      ctx.leagueGroupTeam?.name || ctx.teamNameMatchHint || ctx.teamName;
    const ownNameCandidates = [
      ctx.leagueGroupTeam?.name,
      ctx.teamNameMatchHint,
      ctx.teamName,
    ].filter((n): n is string => Boolean(n && n.trim().length > 0));

    const defaultRoundInfo = normalizeCupRound(group?.name);
    const ownCompetitionMatches: CompetitionMatchDTO[] = scopedMatches.map((m) =>
      mapLocalMatchToCompetitionMatch(m, ownTeamDisplayName, defaultRoundInfo)
    );

    const hasGroupTableVisible =
      Boolean(group) &&
      group!.standingsStatus === "AVAILABLE" &&
      ctx.rows.length > 0 &&
      (ctx.showStandings || viewerIsStaff);

    let cupOverview: CupOverviewDTO | null = null;
    if (group && (isCupActive || (ctx.groupMatches?.length ?? 0) > 0)) {
      const storedGroupMatches = ctx.groupMatches ?? [];
      const hasSyncedGroupMatches = storedGroupMatches.length > 0;

      const mappedCupMatches: CompetitionMatchDTO[] = hasSyncedGroupMatches
        ? storedGroupMatches.map((gm) => {
            const ownIsHome = isOwnGroupMatchSide(
              gm.homeGroupTeamId,
              gm.homeTeamName,
              {
                leagueGroupTeamId: ctx.leagueGroupTeam?.id,
                candidates: ownNameCandidates,
              }
            );
            const ownIsAway =
              !ownIsHome &&
              isOwnGroupMatchSide(gm.awayGroupTeamId, gm.awayTeamName, {
                leagueGroupTeamId: ctx.leagueGroupTeam?.id,
                candidates: ownNameCandidates,
              });
            const isOwnMatch = ownIsHome || ownIsAway;
            const linkedEventId = isOwnMatch
              ? findMatchingLocalEventId(gm, ownIsHome, scopedMatches)
              : null;

            return {
              id: gm.id,
              externalMatchId: gm.externalMatchId,
              eventId: linkedEventId,
              matchNumber: gm.matchNumber,
              roundName: gm.roundName,
              roundOrder: gm.roundOrder,
              bracketSlot: gm.bracketSlot,
              startsAt: gm.startsAt ? gm.startsAt.toISOString() : null,
              timeTbd: gm.timeTbd,
              venueName: gm.venueName,
              homeTeamName: gm.homeTeamName,
              awayTeamName: gm.awayTeamName,
              isOwnMatch,
              isOwnHome: isOwnMatch ? ownIsHome : null,
              status: gm.status,
              homeScoreHalf: gm.homeScoreHalf,
              awayScoreHalf: gm.awayScoreHalf,
              homeScoreFull: gm.homeScoreFull,
              awayScoreFull: gm.awayScoreFull,
              decidedBy: gm.decidedBy,
              winnerSide: gm.winnerSide,
            };
          })
        : ownCompetitionMatches;

      const rounds = buildCupRoundsFromMatches(
        mappedCupMatches,
        defaultRoundInfo.roundName ?? group.name
      );
      const ownCupMatches = mappedCupMatches.filter((m) => m.isOwnMatch);

      cupOverview = {
        competitionId: activeCompetition?.id ?? null,
        groupId: group.id,
        groupName: group.name,
        seasonName: group.seasonName,
        federationCode: group.federationCode,
        provider: group.externalProvider,
        externalUrl: group.externalUrl,
        statusSummary: deriveCupStatusSummary({
          rounds,
          ownMatches: ownCupMatches,
          hasGroupTable: hasGroupTableVisible,
        }),
        hasGroupTable: hasGroupTableVisible,
        rounds,
        ownMatches: ownCupMatches,
        canRenderBracket: canRenderKnockoutBracket(rounds),
        matchesSyncedAt: group.matchesSyncedAt
          ? group.matchesSyncedAt.toISOString()
          : null,
        matchesError: group.matchesError ?? null,
        isOwnMatchesOnly: !hasSyncedGroupMatches,
      };
    }

    const emptyBase = (
      availability: TeamStandingsAvailability
    ): TeamStandingsOverviewDTO => ({
      teamId: ctx.teamId,
      teamName: ctx.teamName,
      ageGroup: ctx.ageGroup,
      availability,
      showStandings: ctx.showStandings,
      ...competitionMeta,
      isYouthWithoutTableByDefault: isYouthDefault,
      group: group
        ? {
            id: group.id,
            name: group.name,
            seasonName: group.seasonName,
            federationCode: group.federationCode,
            provider: group.externalProvider,
            externalUrl: group.externalUrl,
          }
        : null,
      syncedAt: group?.standingsSyncedAt
        ? group.standingsSyncedAt.toISOString()
        : null,
      syncError: group?.standingsError ?? null,
      staleHint: null,
      ownStanding: null,
      nextOpponentStanding: null,
      activeTeamCount: 0,
      totalScheduledMatches: null,
      remainingMatches: null,
      hasOutOfCompetitionTeams: false,
      hasWithdrawnTeams: false,
      hasPointAdjustments: false,
      hasZones: false,
      zoneConfig: ctx.standingsZoneConfig,
      rows: [],
      cupOverview,
      ownCompetitionMatches,
    });

    if (!ctx.showStandings && !viewerIsStaff) {
      return emptyBase("HIDDEN_BY_TEAM");
    }

    if (!group) {
      return emptyBase(
        isYouthDefault ? "NOT_APPLICABLE_YOUTH" : "NO_LEAGUE_LINK"
      );
    }

    if (group.standingsStatus === "NOT_APPLICABLE_YOUTH") {
      return emptyBase("NOT_APPLICABLE_YOUTH");
    }
    if (group.standingsStatus === "UNSUPPORTED_COMPETITION") {
      return emptyBase("UNSUPPORTED_COMPETITION");
    }
    if (group.standingsStatus !== "AVAILABLE" || ctx.rows.length === 0) {
      return emptyBase(isYouthDefault ? "NOT_APPLICABLE_YOUTH" : "UNAVAILABLE");
    }

    const ownStored = findOwnRow(ctx.rows, {
      leagueGroupTeamId: ctx.leagueGroupTeam?.id,
      externalTeamId: ctx.leagueGroupTeam?.externalTeamId,
      groupTeamName: ctx.leagueGroupTeam?.name,
      teamNameMatchHint: ctx.teamNameMatchHint,
      teamName: ctx.teamName,
    });

    const nextMatchPool = isArchivedCompetition
      ? strictGroupMatches
      : scopedMatches;
    const nextMatch =
      nextMatchPool
        .filter((m) => !m.isCancelled && m.startAt.getTime() >= cutoffMs)
        .sort((a, b) => a.startAt.getTime() - b.startAt.getTime())[0] ?? null;

    const rows: LeagueStandingRowDTO[] = ctx.rows.map((r) => {
      const isOwnTeam = ownStored ? r.id === ownStored.id : false;
      const isNextOpponent =
        !isOwnTeam &&
        nextMatch !== null &&
        teamNamesMatch(r.teamName, nextMatch.opponentName);
      const zoneType = resolveZoneType(r, ctx.standingsZoneConfig);
      const avgGoalsFor =
        r.played > 0 ? roundOneDecimal(r.goalsFor / r.played) : null;
      const avgGoalsAgainst =
        r.played > 0 ? roundOneDecimal(r.goalsAgainst / r.played) : null;

      return {
        id: r.id,
        position: r.position,
        rank: r.rank,
        rankLabel: r.rankLabel,
        status: r.status,
        leagueGroupTeamId: r.leagueGroupTeamId,
        externalTeamId: r.externalTeamId,
        teamName: r.teamName,
        externalUrl: r.externalUrl,
        played: r.played,
        wins: r.wins,
        draws: r.draws,
        losses: r.losses,
        goalsFor: r.goalsFor,
        goalsAgainst: r.goalsAgainst,
        goalDiff: r.goalDiff,
        plusPoints: r.plusPoints,
        minusPoints: r.minusPoints,
        pointAdjustmentNote: r.pointAdjustmentNote,
        zoneType,
        avgGoalsFor,
        avgGoalsAgainst,
        isOwnTeam,
        isNextOpponent,
        nextMatchAt: isNextOpponent && nextMatch ? nextMatch.startAt.toISOString() : null,
        directMatches: isOwnTeam
          ? []
          : buildDirectMatchesForTeam(r.teamName, scopedMatches),
      };
    });

    const ownStanding = rows.find((r) => r.isOwnTeam) ?? null;
    const nextOpponentStanding = rows.find((r) => r.isNextOpponent) ?? null;
    const activeTeamCount = rows.filter((r) => r.status === "ACTIVE").length;

    const nonCancelledMatches = scopedMatches.filter((m) => !m.isCancelled);
    const totalScheduledMatches =
      nonCancelledMatches.length > 0
        ? Math.max(nonCancelledMatches.length, ownStanding?.played ?? 0)
        : null;
    const remainingMatches =
      totalScheduledMatches !== null && ownStanding !== null
        ? Math.max(0, totalScheduledMatches - ownStanding.played)
        : null;

    const staleHint = isArchivedCompetition
      ? null
      : computeStaleHint(scopedMatches, group.standingsSyncedAt, ownStanding);

    const availability: TeamStandingsAvailability = !ctx.showStandings
      ? "HIDDEN_BY_TEAM"
      : "AVAILABLE";

    return {
      teamId: ctx.teamId,
      teamName: ctx.teamName,
      ageGroup: ctx.ageGroup,
      availability,
      showStandings: ctx.showStandings,
      ...competitionMeta,
      isYouthWithoutTableByDefault: isYouthDefault,
      group: {
        id: group.id,
        name: group.name,
        seasonName: group.seasonName,
        federationCode: group.federationCode,
        provider: group.externalProvider,
        externalUrl: group.externalUrl,
      },
      syncedAt: group.standingsSyncedAt
        ? group.standingsSyncedAt.toISOString()
        : null,
      syncError: group.standingsError ?? null,
      staleHint,
      ownStanding,
      nextOpponentStanding,
      activeTeamCount,
      totalScheduledMatches,
      remainingMatches,
      hasOutOfCompetitionTeams: rows.some(
        (r) => r.status === "OUT_OF_COMPETITION"
      ),
      hasWithdrawnTeams: rows.some((r) => r.status === "WITHDRAWN"),
      hasPointAdjustments: rows.some((r) => Boolean(r.pointAdjustmentNote)),
      hasZones: rows.some((r) => r.zoneType !== null),
      zoneConfig: ctx.standingsZoneConfig,
      rows,
      cupOverview,
      ownCompetitionMatches,
    };
  }

  private buildClubTeamSummary(
    t: ClubTeamStandingsRecord,
    nowMs: number
  ): ClubTeamStandingSummaryDTO {
    const isYouthDefault = isYouthNoTableAgeGroup(t.ageGroup);
    const group = t.leagueGroupTeam?.group ?? null;

    let availability: TeamStandingsAvailability = "UNAVAILABLE";
    if (!group) {
      availability = isYouthDefault
        ? "NOT_APPLICABLE_YOUTH"
        : "NO_LEAGUE_LINK";
    } else if (group.standingsStatus === "NOT_APPLICABLE_YOUTH") {
      availability = "NOT_APPLICABLE_YOUTH";
    } else if (group.standingsStatus === "UNSUPPORTED_COMPETITION") {
      availability = "UNSUPPORTED_COMPETITION";
    } else if (
      group.standingsStatus === "AVAILABLE" &&
      group.standings.length > 0
    ) {
      availability = t.showStandings ? "AVAILABLE" : "HIDDEN_BY_TEAM";
    } else {
      availability = isYouthDefault ? "NOT_APPLICABLE_YOUTH" : "UNAVAILABLE";
    }

    const ownRow =
      group && group.standings.length > 0
        ? findOwnRow(group.standings, {
            leagueGroupTeamId: t.leagueGroupTeam?.id,
            externalTeamId: t.leagueGroupTeam?.externalTeamId,
            groupTeamName: t.leagueGroupTeam?.name,
            teamNameMatchHint: t.teamNameMatchHint,
            teamName: t.teamName,
          })
        : null;

    const activeTeamCount = group
      ? group.standings.filter((r) => r.status === "ACTIVE").length
      : 0;

    let attentionReason: "NO_LEAGUE_LINK" | "SYNC_ERROR" | "STALE_SYNC" | null =
      null;
    if (!group && !isYouthDefault) {
      attentionReason = "NO_LEAGUE_LINK";
    } else if (
      t.primarySourceStatus === "ERROR" ||
      Boolean(group?.standingsError)
    ) {
      attentionReason = "SYNC_ERROR";
    } else if (
      group &&
      availability === "AVAILABLE" &&
      group.standingsSyncedAt &&
      nowMs - group.standingsSyncedAt.getTime() > STALE_CLUB_SYNC_MS
    ) {
      attentionReason = "STALE_SYNC";
    }

    return {
      teamId: t.teamId,
      teamName: t.teamName,
      seasonId: t.seasonId,
      seasonName: t.seasonName,
      ageGroup: t.ageGroup,
      leagueName: t.leagueName,
      hasLeagueLink: Boolean(group),
      showStandings: t.showStandings,
      availability,
      groupName: group?.name ?? null,
      groupExternalUrl: group?.externalUrl ?? null,
      rank: ownRow?.rank ?? null,
      activeTeamCount,
      played: ownRow?.played ?? null,
      plusPoints: ownRow?.plusPoints ?? null,
      minusPoints: ownRow?.minusPoints ?? null,
      goalDiff: ownRow?.goalDiff ?? null,
      syncedAt: group?.standingsSyncedAt
        ? group.standingsSyncedAt.toISOString()
        : null,
      syncStatus: t.primarySourceStatus,
      syncError: group?.standingsError ?? t.primarySourceError ?? null,
      needsAttention: attentionReason !== null,
      attentionReason,
    };
  }
}
