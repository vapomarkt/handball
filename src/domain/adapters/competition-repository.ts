import type {
  CompetitionPhaseType,
  TeamCompetitionLinkOrigin,
  TeamCompetitionRole,
  TeamCompetitionStatus,
} from "../schemas/competition";
import type { TeamGender } from "../schemas/handball";
import type { LeagueAgeGroup } from "../schemas/league-catalog";
import type { LeagueStandingsStatus } from "../schemas/standings";

export interface TeamCompetitionLinkRecord {
  id: string;
  clubId: string;
  teamId: string;
  leagueGroupTeamId: string;
  leagueGroupId: string;
  role: TeamCompetitionRole;
  status: TeamCompetitionStatus;
  phaseType: CompetitionPhaseType;
  origin: TeamCompetitionLinkOrigin;
  isManualPrimary: boolean;
  matchConfidence: number | null;
  firstMatchAt: Date | null;
  lastMatchAt: Date | null;
  linkedAt: Date;
  promotedAt: Date | null;
  archivedAt: Date | null;
  acknowledgedByStaffAt: Date | null;
  group: {
    id: string;
    name: string;
    regionCode: string;
    regionName: string;
    federationCode: string;
    seasonName: string;
    leagueId: string | null;
    standingsStatus: LeagueStandingsStatus;
    externalGroupId?: string | null;
    externalUrl?: string | null;
    isActive?: boolean;
  };
  groupTeam: {
    id: string;
    name: string;
    clubName: string;
    externalClubId: string | null;
  };
}

export interface AutoSyncEligibleTeamRecord {
  teamId: string;
  clubId: string;
  teamName: string;
  clubName: string;
  seasonName: string;
  ageGroup: LeagueAgeGroup;
  gender: TeamGender;
  autoCompetitionSync: boolean;
  directoryFederationCode: string | null;
  directoryRegionCode: string | null;
  directoryExternalClubId: string | null;
  directoryClubName: string | null;
  directoryTeamOrdinal: number;
  directoryOutOfCompetition: boolean;
}

export interface CandidateDirectoryGroupTeamRecord {
  leagueGroupTeamId: string;
  leagueGroupId: string;
  name: string;
  clubName: string;
  externalClubId: string | null;
  groupName: string;
  federationCode: string;
  regionCode: string;
  regionName: string;
  seasonName: string;
  ageGroup: LeagueAgeGroup;
  gender: TeamGender;
  externalGroupId?: string | null;
  externalUrl?: string | null;
  isActive?: boolean;
}

export interface TeamGroupMatchStats {
  leagueGroupId: string;
  upcomingMatchCount: number;
  finishedMatchCount: number;
  firstMatchAt: Date | null;
  lastMatchAt: Date | null;
}

export interface UpsertTeamCompetitionLinkInput {
  clubId: string;
  teamId: string;
  leagueGroupTeamId: string;
  leagueGroupId: string;
  role: TeamCompetitionRole;
  status: TeamCompetitionStatus;
  phaseType: CompetitionPhaseType;
  origin: TeamCompetitionLinkOrigin;
  isManualPrimary?: boolean;
  matchConfidence?: number | null;
  firstMatchAt?: Date | null;
  lastMatchAt?: Date | null;
  promotedAt?: Date | null;
  archivedAt?: Date | null;
  acknowledgedByStaffAt?: Date | null;
}

export interface UpdateTeamCompetitionLinkInput {
  role?: TeamCompetitionRole;
  status?: TeamCompetitionStatus;
  phaseType?: CompetitionPhaseType;
  isManualPrimary?: boolean;
  firstMatchAt?: Date | null;
  lastMatchAt?: Date | null;
  promotedAt?: Date | null;
  archivedAt?: Date | null;
  acknowledgedByStaffAt?: Date | null;
}

export interface TeamDirectoryIdentityUpdate {
  autoCompetitionSync?: boolean;
  directoryFederationCode?: string | null;
  directoryRegionCode?: string | null;
  directoryExternalClubId?: string | null;
  directoryClubName?: string | null;
  directoryTeamOrdinal?: number;
  directoryOutOfCompetition?: boolean;
}

export interface TeamCompetitionRepository {
  listByTeam(teamId: string): Promise<TeamCompetitionLinkRecord[]>;
  findById(linkId: string): Promise<TeamCompetitionLinkRecord | null>;
  upsertLink(
    input: UpsertTeamCompetitionLinkInput
  ): Promise<TeamCompetitionLinkRecord>;
  updateLink(
    linkId: string,
    input: UpdateTeamCompetitionLinkInput
  ): Promise<TeamCompetitionLinkRecord>;
  deleteLink(linkId: string): Promise<void>;

  findAutoSyncTeamById(
    teamId: string
  ): Promise<AutoSyncEligibleTeamRecord | null>;
  listAutoSyncEligibleTeams(filter: {
    federationCode: string;
    seasonName: string;
  }): Promise<AutoSyncEligibleTeamRecord[]>;
  findCandidateGroupTeams(filter: {
    federationCode: string;
    seasonName: string;
    ageGroup: LeagueAgeGroup;
    gender: TeamGender;
  }): Promise<CandidateDirectoryGroupTeamRecord[]>;
  findOtherClubTeamLinksForGroupTeams(
    clubId: string,
    excludeTeamId: string,
    leagueGroupTeamIds: string[]
  ): Promise<string[]>;
  getTeamMatchStatsByLeagueGroup(
    teamId: string,
    now: Date
  ): Promise<TeamGroupMatchStats[]>;
  syncTeamPrimaryProjection(
    teamId: string,
    input: {
      leagueGroupTeamId: string | null;
      leagueName?: string | null;
      leagueId?: string | null;
    }
  ): Promise<void>;
  updateTeamDirectoryIdentity(
    teamId: string,
    input: TeamDirectoryIdentityUpdate
  ): Promise<void>;
  listStaffPushRecipientUserIds(
    teamId: string,
    clubId: string
  ): Promise<string[]>;
}

export interface CompetitionTransitionNotificationPayload {
  userIds: string[];
  teamId: string;
  teamName: string;
  title: string;
  body: string;
  url: string;
  competitionLinkId?: string;
}

export interface CompetitionNotificationPort {
  notifyStaffTransition(
    payload: CompetitionTransitionNotificationPayload
  ): Promise<void>;
}

export const NOOP_COMPETITION_NOTIFICATION_PORT: CompetitionNotificationPort = {
  async notifyStaffTransition() {},
};
