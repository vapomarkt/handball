import { z } from "zod";
import type {
  CompetitionPhaseType,
  TeamCompetitionStatus,
  TeamCompetitionSummaryDTO,
} from "./competition";
import type { LeagueProviderType, SyncStatus } from "./league";
import type { LeagueAgeGroup } from "./league-catalog";

export const LeagueStandingsStatusSchema = z.enum([
  "AVAILABLE",
  "NOT_APPLICABLE_YOUTH",
  "UNSUPPORTED_COMPETITION",
  "UNAVAILABLE",
]);
export type LeagueStandingsStatus = z.infer<typeof LeagueStandingsStatusSchema>;

export const LeagueStandingEntryStatusSchema = z.enum([
  "ACTIVE",
  "OUT_OF_COMPETITION",
  "WITHDRAWN",
]);
export type LeagueStandingEntryStatus = z.infer<
  typeof LeagueStandingEntryStatusSchema
>;

export const StandingZoneTypeSchema = z.enum([
  "PROMOTION",
  "PLAYOFF",
  "RELEGATION",
]);
export type StandingZoneType = z.infer<typeof StandingZoneTypeSchema>;

export const TeamStandingsAvailabilitySchema = z.enum([
  "AVAILABLE",
  "HIDDEN_BY_TEAM",
  "NOT_APPLICABLE_YOUTH",
  "NO_LEAGUE_LINK",
  "UNSUPPORTED_COMPETITION",
  "UNAVAILABLE",
]);
export type TeamStandingsAvailability = z.infer<
  typeof TeamStandingsAvailabilitySchema
>;

export const StandingsZoneConfigSchema = z
  .object({
    promotionRanks: z.array(z.number().int().min(1).max(30)).max(10).default([]),
    relegationPlayoffRanks: z
      .array(z.number().int().min(1).max(30))
      .max(10)
      .default([]),
    relegationRanks: z
      .array(z.number().int().min(1).max(30))
      .max(10)
      .default([]),
  })
  .strict();
export type StandingsZoneConfig = z.infer<typeof StandingsZoneConfigSchema>;

export const UpdateTeamStandingsSettingsSchema = z.object({
  showStandings: z.boolean().optional(),
  zoneConfig: StandingsZoneConfigSchema.nullable().optional(),
  autoCompetitionSync: z.boolean().optional(),
});
export type UpdateTeamStandingsSettingsInput = z.infer<
  typeof UpdateTeamStandingsSettingsSchema
>;

export const STANDING_ZONE_LABELS: Record<StandingZoneType, string> = {
  PROMOTION: "Aufstiegsplatz",
  PLAYOFF: "Relegation",
  RELEGATION: "Abstiegsplatz",
};

export const STANDING_ENTRY_STATUS_LABELS: Record<
  LeagueStandingEntryStatus,
  string
> = {
  ACTIVE: "Aktiv",
  OUT_OF_COMPETITION: "Außer Konkurrenz (a.K.)",
  WITHDRAWN: "Zurückgezogen",
};

export interface StandingDirectMatchDTO {
  eventId: string;
  startAt: string;
  isHome: boolean;
  isFinished: boolean;
  ownScore: number | null;
  opponentScore: number | null;
  scoreText: string | null;
  outcome: "WIN" | "DRAW" | "LOSS" | null;
}

export interface LeagueStandingRowDTO {
  id: string;
  position: number;
  rank: number | null;
  rankLabel: string | null;
  status: LeagueStandingEntryStatus;
  leagueGroupTeamId: string | null;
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
  zoneType: StandingZoneType | null;
  avgGoalsFor: number | null;
  avgGoalsAgainst: number | null;
  isOwnTeam: boolean;
  isNextOpponent: boolean;
  nextMatchAt: string | null;
  directMatches: StandingDirectMatchDTO[];
}

export interface StandingsGroupMetaDTO {
  id: string;
  name: string;
  seasonName: string;
  federationCode: string;
  provider: LeagueProviderType;
  externalUrl: string | null;
}

export interface StandingsStaleHintDTO {
  hasNewerLocalResult: boolean;
  latestLocalMatchOpponent: string;
  latestLocalMatchScore: string;
  latestLocalMatchAt: string;
}

export const LeagueGroupMatchStatusSchema = z.enum([
  "SCHEDULED",
  "FINISHED",
  "CANCELLED",
  "POSTPONED",
  "BYE",
  "FORFEIT",
]);
export type LeagueGroupMatchStatus = z.infer<
  typeof LeagueGroupMatchStatusSchema
>;

export const MatchDecidedBySchema = z.enum([
  "REGULAR",
  "OVERTIME",
  "PENALTIES",
  "FORFEIT",
  "BYE",
]);
export type MatchDecidedBy = z.infer<typeof MatchDecidedBySchema>;

export const MATCH_DECIDED_BY_LABELS: Record<MatchDecidedBy, string> = {
  REGULAR: "",
  OVERTIME: "n.V.",
  PENALTIES: "n.7m",
  FORFEIT: "kampflos",
  BYE: "Freilos",
};

export interface CompetitionMatchDTO {
  id: string;
  externalMatchId: string | null;
  eventId: string | null;
  matchNumber: string | null;
  roundName: string | null;
  roundOrder: number | null;
  bracketSlot: number | null;
  startsAt: string | null;
  timeTbd: boolean;
  venueName: string | null;
  homeTeamName: string;
  awayTeamName: string;
  isOwnMatch: boolean;
  isOwnHome: boolean | null;
  status: LeagueGroupMatchStatus;
  homeScoreHalf: number | null;
  awayScoreHalf: number | null;
  homeScoreFull: number | null;
  awayScoreFull: number | null;
  decidedBy: MatchDecidedBy;
  winnerSide: "HOME" | "AWAY" | null;
}

export interface CupRoundDTO {
  roundKey: string;
  roundName: string;
  roundOrder: number;
  matches: CompetitionMatchDTO[];
  hasOwnMatch: boolean;
}

export interface CupOverviewDTO {
  competitionId: string | null;
  groupId: string;
  groupName: string;
  seasonName: string;
  federationCode: string;
  provider: LeagueProviderType;
  externalUrl: string | null;
  statusSummary: string | null;
  hasGroupTable: boolean;
  rounds: CupRoundDTO[];
  ownMatches: CompetitionMatchDTO[];
  canRenderBracket: boolean;
  matchesSyncedAt: string | null;
  matchesError: string | null;
  isOwnMatchesOnly: boolean;
}

export interface TeamStandingsOverviewDTO {
  teamId: string;
  teamName: string;
  ageGroup: LeagueAgeGroup | null;
  availability: TeamStandingsAvailability;
  showStandings: boolean;
  autoCompetitionSync?: boolean;
  isYouthWithoutTableByDefault: boolean;
  activeCompetitionId?: string | null;
  activeCompetitionPhase?: CompetitionPhaseType | null;
  activeCompetitionStatus?: TeamCompetitionStatus | null;
  competitions?: TeamCompetitionSummaryDTO[];
  /** Nur für Staff: neue, mehrdeutige Staffeln zur 1-Klick-Prüfung. */
  pendingTransitions?: TeamCompetitionSummaryDTO[];
  /** Nur für Staff: letzter unbestätigter automatischer Staffel-Wechsel zur kurzen Prüfung. */
  recentAutoTransition?: TeamCompetitionSummaryDTO | null;
  group: StandingsGroupMetaDTO | null;
  syncedAt: string | null;
  syncError: string | null;
  staleHint: StandingsStaleHintDTO | null;
  ownStanding: LeagueStandingRowDTO | null;
  nextOpponentStanding: LeagueStandingRowDTO | null;
  activeTeamCount: number;
  totalScheduledMatches: number | null;
  remainingMatches: number | null;
  hasOutOfCompetitionTeams: boolean;
  hasWithdrawnTeams: boolean;
  hasPointAdjustments: boolean;
  hasZones: boolean;
  zoneConfig: StandingsZoneConfig | null;
  rows: LeagueStandingRowDTO[];
  /** Pokal-Übersicht (Runden, Ergebnisse, optionaler K.O.-Baum) bei aktivem Pokal-Wettbewerb. */
  cupOverview?: CupOverviewDTO | null;
  /** Eigene Spiele im aktiven Wettbewerb (z. B. für Pokal-Fallback oder bevorstehende Staffel). */
  ownCompetitionMatches?: CompetitionMatchDTO[];
}

export interface ClubTeamStandingSummaryDTO {
  teamId: string;
  teamName: string;
  seasonId: string;
  seasonName: string;
  ageGroup: LeagueAgeGroup | null;
  leagueName: string | null;
  hasLeagueLink: boolean;
  showStandings: boolean;
  availability: TeamStandingsAvailability;
  groupName: string | null;
  groupExternalUrl: string | null;
  rank: number | null;
  activeTeamCount: number;
  played: number | null;
  plusPoints: number | null;
  minusPoints: number | null;
  goalDiff: number | null;
  syncedAt: string | null;
  syncStatus: SyncStatus | null;
  syncError: string | null;
  needsAttention: boolean;
  attentionReason: "NO_LEAGUE_LINK" | "SYNC_ERROR" | "STALE_SYNC" | null;
}

export interface ClubStandingsOverviewDTO {
  clubId: string;
  teams: ClubTeamStandingSummaryDTO[];
  withStandingsCount: number;
  withoutLeagueLinkCount: number;
  syncErrorCount: number;
  youthWithoutTableCount: number;
}
