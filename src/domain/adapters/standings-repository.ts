import type { TeamCompetitionSummaryDTO } from "../schemas/competition";
import type { TeamGender } from "../schemas/handball";
import type { LeagueProviderType, SyncStatus } from "../schemas/league";
import type { LeagueAgeGroup } from "../schemas/league-catalog";
import type {
  LeagueGroupMatchStatus,
  LeagueStandingEntryStatus,
  LeagueStandingsStatus,
  MatchDecidedBy,
  StandingsZoneConfig,
  StandingZoneType,
} from "../schemas/standings";

export interface StoredLeagueGroupStandingRow {
  id: string;
  leagueGroupId: string;
  leagueGroupTeamId: string | null;
  position: number;
  rank: number | null;
  rankLabel: string | null;
  status: LeagueStandingEntryStatus;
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
  updatedAt: Date;
}

export interface UpsertLeagueGroupStandingRowInput {
  leagueGroupTeamId?: string | null;
  position: number;
  rank: number | null;
  rankLabel?: string | null;
  status: LeagueStandingEntryStatus;
  externalTeamId?: string | null;
  teamName: string;
  externalUrl?: string | null;
  played: number;
  wins: number;
  draws: number;
  losses: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDiff: number;
  plusPoints: number;
  minusPoints: number;
  pointAdjustmentNote?: string | null;
  zoneType?: StandingZoneType | null;
}

export interface StoredLeagueGroupMatchRow {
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
  status: LeagueGroupMatchStatus;
  homeScoreHalf: number | null;
  awayScoreHalf: number | null;
  homeScoreFull: number | null;
  awayScoreFull: number | null;
  decidedBy: MatchDecidedBy;
  winnerSide: "HOME" | "AWAY" | null;
  updatedAt: Date;
}

export interface UpsertLeagueGroupMatchInput {
  externalMatchId: string;
  matchNumber?: string | null;
  roundName?: string | null;
  roundOrder?: number | null;
  bracketSlot?: number | null;
  startsAt?: Date | null;
  timeTbd?: boolean;
  venueName?: string | null;
  homeGroupTeamId?: string | null;
  awayGroupTeamId?: string | null;
  homeTeamName: string;
  awayTeamName: string;
  status: LeagueGroupMatchStatus;
  homeScoreHalf?: number | null;
  awayScoreHalf?: number | null;
  homeScoreFull?: number | null;
  awayScoreFull?: number | null;
  decidedBy: MatchDecidedBy;
  winnerSide?: "HOME" | "AWAY" | null;
}

export interface LeagueGroupStandingsTargetRecord {
  id: string;
  name: string;
  seasonName: string;
  countryCode: string;
  federationCode: string;
  ageGroup: LeagueAgeGroup;
  gender?: TeamGender;
  externalProvider: LeagueProviderType;
  externalGroupId: string | null;
  externalUrl: string | null;
  standingsStatus: LeagueStandingsStatus;
  standingsSyncedAt: Date | null;
  standingsError: string | null;
  matchesSyncedAt?: Date | null;
  matchesError?: string | null;
  teams: Array<{
    id: string;
    externalTeamId: string;
    name: string;
    clubName: string;
    externalUrl: string | null;
  }>;
}

export interface TeamMatchSnapshotForStandings {
  eventId: string;
  leagueGroupId?: string | null;
  startAt: Date;
  isCancelled: boolean;
  opponentName: string;
  isHome: boolean;
  venueName?: string | null;
  homeScoreHalf?: number | null;
  awayScoreHalf?: number | null;
  homeScoreFull: number | null;
  awayScoreFull: number | null;
  scoreUpdatedAt: Date | null;
  scoreManuallyEdited?: boolean;
  hasOfficialScore?: boolean;
}

export interface TeamStandingsContextRecord {
  teamId: string;
  clubId: string;
  teamName: string;
  seasonId: string;
  seasonName: string;
  ageGroup: LeagueAgeGroup | null;
  leagueName: string | null;
  showStandings: boolean;
  autoCompetitionSync?: boolean;
  standingsZoneConfig: StandingsZoneConfig | null;
  activeCompetitionId?: string | null;
  competitions?: TeamCompetitionSummaryDTO[];
  leagueGroupTeam: {
    id: string;
    externalTeamId: string;
    name: string;
    clubName: string;
    externalUrl: string | null;
    group: {
      id: string;
      name: string;
      seasonName: string;
      federationCode: string;
      externalProvider: LeagueProviderType;
      externalGroupId: string | null;
      externalUrl: string | null;
      standingsStatus: LeagueStandingsStatus;
      standingsSyncedAt: Date | null;
      standingsError: string | null;
      matchesSyncedAt?: Date | null;
      matchesError?: string | null;
    };
  } | null;
  teamNameMatchHint: string | null;
  primarySourceStatus: SyncStatus | null;
  primarySourceError: string | null;
  rows: StoredLeagueGroupStandingRow[];
  groupMatches?: StoredLeagueGroupMatchRow[];
  matches: TeamMatchSnapshotForStandings[];
}

export interface ClubTeamStandingsRecord {
  teamId: string;
  teamName: string;
  seasonId: string;
  seasonName: string;
  ageGroup: LeagueAgeGroup | null;
  leagueName: string | null;
  showStandings: boolean;
  teamNameMatchHint: string | null;
  primarySourceStatus: SyncStatus | null;
  primarySourceError: string | null;
  leagueGroupTeam: {
    id: string;
    externalTeamId: string;
    name: string;
    group: {
      id: string;
      name: string;
      externalUrl: string | null;
      standingsStatus: LeagueStandingsStatus;
      standingsSyncedAt: Date | null;
      standingsError: string | null;
      standings: StoredLeagueGroupStandingRow[];
    };
  } | null;
}

export interface StandingsRepository {
  findGroupForStandingsSync(
    leagueGroupId: string
  ): Promise<LeagueGroupStandingsTargetRecord | null>;

  replaceGroupStandings(input: {
    leagueGroupId: string;
    status: LeagueStandingsStatus;
    syncedAt: Date;
    rows: UpsertLeagueGroupStandingRowInput[];
    resolvedExternalUrl?: string | null;
    resolvedExternalGroupId?: string | null;
  }): Promise<void>;

  recordGroupStandingsError(
    leagueGroupId: string,
    errorMessage: string
  ): Promise<void>;

  replaceGroupMatches?(input: {
    leagueGroupId: string;
    syncedAt: Date;
    matches: UpsertLeagueGroupMatchInput[];
  }): Promise<void>;

  recordGroupMatchesError?(
    leagueGroupId: string,
    errorMessage: string
  ): Promise<void>;

  findTeamStandingsContext(
    teamId: string,
    options?: { competitionId?: string | null }
  ): Promise<TeamStandingsContextRecord | null>;

  updateTeamStandingsSettings(
    teamId: string,
    input: {
      showStandings?: boolean;
      standingsZoneConfig?: StandingsZoneConfig | null;
      autoCompetitionSync?: boolean;
    }
  ): Promise<void>;

  listClubTeamsWithStandings(
    clubId: string
  ): Promise<ClubTeamStandingsRecord[]>;
}
