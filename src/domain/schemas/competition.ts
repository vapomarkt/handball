import { z } from "zod";
import type { LeagueStandingsStatus } from "./standings";

export const TeamCompetitionRoleSchema = z.enum([
  "PRIMARY",
  "SECONDARY",
  "ARCHIVED",
]);
export type TeamCompetitionRole = z.infer<typeof TeamCompetitionRoleSchema>;

export const TeamCompetitionStatusSchema = z.enum([
  "ACTIVE",
  "UPCOMING",
  "ARCHIVED",
  "PENDING_REVIEW",
  "DISMISSED",
]);
export type TeamCompetitionStatus = z.infer<typeof TeamCompetitionStatusSchema>;

export const CompetitionPhaseTypeSchema = z.enum([
  "QUALIFICATION",
  "PRELIMINARY",
  "REGULAR",
  "MAIN_ROUND",
  "PLACEMENT",
  "CUP",
]);
export type CompetitionPhaseType = z.infer<typeof CompetitionPhaseTypeSchema>;

export const TeamCompetitionLinkOriginSchema = z.enum([
  "ONBOARDING",
  "MANUAL",
  "AUTO_DISCOVERY",
  "AUTO_TRANSITION",
]);
export type TeamCompetitionLinkOrigin = z.infer<
  typeof TeamCompetitionLinkOriginSchema
>;

export const COMPETITION_PHASE_LABELS: Record<CompetitionPhaseType, string> = {
  QUALIFICATION: "Qualifikation",
  PRELIMINARY: "Vorrunde",
  REGULAR: "Liga-Staffel",
  MAIN_ROUND: "Hauptrunde",
  PLACEMENT: "Platzierungsrunde",
  CUP: "Pokal",
};

export const COMPETITION_STATUS_LABELS: Record<TeamCompetitionStatus, string> = {
  ACTIVE: "Aktuell",
  UPCOMING: "Bevorstehend",
  ARCHIVED: "Abgeschlossen",
  PENDING_REVIEW: "Bitte prüfen",
  DISMISSED: "Ignoriert",
};

export const UpdateTeamCompetitionActionSchema = z.object({
  action: z.enum(["SET_PRIMARY", "CONFIRM", "DISMISS", "ACKNOWLEDGE"]),
});
export type UpdateTeamCompetitionActionInput = z.infer<
  typeof UpdateTeamCompetitionActionSchema
>;

export const CompetitionKindSchema = z.enum([
  "LEAGUE",
  "CUP_GROUP",
  "CUP_KO",
]);
export type CompetitionKind = z.infer<typeof CompetitionKindSchema>;

export interface TeamCompetitionSummaryDTO {
  id: string;
  teamId: string;
  leagueGroupTeamId: string;
  leagueGroupId: string;
  groupName: string;
  regionName: string;
  federationCode: string;
  seasonName: string;
  officialTeamName: string;
  role: TeamCompetitionRole;
  status: TeamCompetitionStatus;
  phaseType: CompetitionPhaseType;
  competitionKind?: CompetitionKind;
  origin: TeamCompetitionLinkOrigin;
  isManualPrimary: boolean;
  hasTable: boolean;
  standingsStatus: LeagueStandingsStatus;
  matchConfidence: number | null;
  firstMatchAt: string | null;
  lastMatchAt: string | null;
  linkedAt: string;
  promotedAt: string | null;
  archivedAt: string | null;
  acknowledgedByStaffAt: string | null;
}

export interface CompetitionReconcileSummaryDTO {
  teamsChecked: number;
  autoLinkedCount: number;
  pendingReviewCount: number;
  promotedCount: number;
  notificationsSent: number;
}
