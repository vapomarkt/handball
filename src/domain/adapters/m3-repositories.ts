import {
  CreateMatchdayInput,
  CreateWorkDutyInput,
  DutyAssignmentStatus,
  DutyScope,
  MatchdayDTO,
  WorkDutyAssignmentDTO,
  WorkDutyDTO,
} from "../schemas/duty";
import {
  CarryOverNoteDTO,
  CreateDrillInput,
  CreateTrainingBlockInput,
  CreateTrainingSessionNoteInput,
  DrillDTO,
  HallSpace,
  TrainingBlockDTO,
  TrainingIntensity,
  TrainingPhaseItem,
  TrainingPlanBlock,
  TrainingPlanDTO,
  TrainingScope,
  TrainingSessionNoteDTO,
  TrainingSessionStatus,
  UpdateDrillInput,
  UpdateTrainingBlockInput,
  UpdateTrainingSessionNoteInput,
} from "../schemas/training";

export interface DutyRepository {
  listMatchdaysByClub(clubId: string): Promise<MatchdayDTO[]>;
  createMatchday(
    clubId: string,
    input: CreateMatchdayInput
  ): Promise<MatchdayDTO>;

  listDutiesByClub(
    clubId: string,
    filter?: { teamId?: string; scope?: DutyScope; matchdayId?: string }
  ): Promise<WorkDutyDTO[]>;
  findDutyById(dutyId: string): Promise<WorkDutyDTO | null>;
  createDuty(clubId: string, input: CreateWorkDutyInput): Promise<WorkDutyDTO>;
  deleteDuty(dutyId: string): Promise<void>;

  findAssignmentById(assignmentId: string): Promise<{
    id: string;
    dutyId: string;
    clubId: string;
    teamId: string | null;
    assignedTeamId: string | null;
    assignedMemberId: string | null;
    assignedMemberUserId: string | null;
    status: DutyAssignmentStatus;
    hoursCredit: number;
  } | null>;
  createAssignment(input: {
    dutyId: string;
    assignedMemberId: string;
    status: DutyAssignmentStatus;
  }): Promise<WorkDutyAssignmentDTO>;
  updateAssignment(
    assignmentId: string,
    input: {
      assignedMemberId?: string | null;
      status?: DutyAssignmentStatus;
      swapNote?: string | null;
      completedAt?: Date | null;
    }
  ): Promise<WorkDutyAssignmentDTO>;

  listAssignmentsForTeamMembers(teamId: string): Promise<
    Array<{
      memberId: string;
      status: DutyAssignmentStatus;
      hoursCredit: number;
    }>
  >;
}

export interface CreateTrainingPlanRecordInput {
  clubId: string;
  teamId: string;
  createdByUserId: string;
  updatedByUserId: string;
  updatedByName: string;
  eventId: string | null;
  sourceTemplateId: string | null;
  catalogKey?: string | null;
  isTemplate: boolean;
  scope: TrainingScope;
  status: TrainingSessionStatus;
  title: string;
  focus: string | null;
  tags: string[];
  intensity: TrainingIntensity;
  hallSpace: HallSpace | null;
  targetDurationMinutes: number;
  blocks: TrainingPlanBlock[];
  phases: TrainingPhaseItem[];
  isSharedWithTeam: boolean;
  sharedAt: Date | null;
  teamNotice: string | null;
  coachPrepNotes: string | null;
  completedAt: Date | null;
  sessionRating: number | null;
}

export interface UpdateTrainingPlanRecordInput {
  updatedByUserId: string;
  updatedByName: string;
  eventId?: string | null;
  isTemplate?: boolean;
  scope?: TrainingScope;
  status?: TrainingSessionStatus;
  title?: string;
  focus?: string | null;
  tags?: string[];
  intensity?: TrainingIntensity;
  hallSpace?: HallSpace | null;
  targetDurationMinutes?: number;
  blocks?: TrainingPlanBlock[];
  phases?: TrainingPhaseItem[];
  isSharedWithTeam?: boolean;
  sharedAt?: Date | null;
  teamNotice?: string | null;
  coachPrepNotes?: string | null;
  completedAt?: Date | null;
  sessionRating?: number | null;
}

export interface TrainingRepository {
  // Ebene 1: Einzelne Übungen (Drills)
  listDrills(clubId: string, teamId: string): Promise<DrillDTO[]>;
  findDrillById(drillId: string): Promise<DrillDTO | null>;
  createDrill(
    clubId: string,
    teamId: string | null,
    userId: string,
    input: CreateDrillInput
  ): Promise<DrillDTO>;
  updateDrill(
    drillId: string,
    teamId: string | null | undefined,
    userId: string,
    input: UpdateDrillInput
  ): Promise<DrillDTO>;
  deleteDrill(drillId: string): Promise<void>;

  // Ebene 2: Übungsblöcke (TrainingBlocks)
  listBlocks(clubId: string, teamId: string): Promise<TrainingBlockDTO[]>;
  findBlockById(blockId: string): Promise<TrainingBlockDTO | null>;
  createBlock(
    clubId: string,
    teamId: string | null,
    userId: string,
    input: CreateTrainingBlockInput
  ): Promise<TrainingBlockDTO>;
  updateBlock(
    blockId: string,
    teamId: string | null | undefined,
    userId: string,
    input: UpdateTrainingBlockInput
  ): Promise<TrainingBlockDTO>;
  deleteBlock(blockId: string): Promise<void>;

  // Ebene 3: Trainingsvorlagen & konkrete Einheiten am Termin (TrainingPlans)
  listTrainingPlansByTeam(
    clubId: string,
    teamId: string,
    options: {
      onlyShared: boolean;
      includeClubTemplates: boolean;
      mode?: "all" | "templates" | "sessions";
    }
  ): Promise<TrainingPlanDTO[]>;
  findTrainingPlanById(planId: string): Promise<TrainingPlanDTO | null>;
  findTrainingPlanByEventId(eventId: string): Promise<TrainingPlanDTO | null>;
  createTrainingPlan(
    input: CreateTrainingPlanRecordInput
  ): Promise<TrainingPlanDTO>;
  updateTrainingPlan(
    planId: string,
    input: UpdateTrainingPlanRecordInput
  ): Promise<TrainingPlanDTO>;
  deleteTrainingPlan(planId: string): Promise<void>;

  // Nachbereitungs-Tagebuch (TrainingSessionNotes)
  createSessionNote(input: {
    clubId: string;
    teamId: string;
    trainingPlanId: string;
    authorUserId: string;
    authorName: string;
    data: CreateTrainingSessionNoteInput;
  }): Promise<TrainingSessionNoteDTO>;
  findSessionNoteById(noteId: string): Promise<
    (TrainingSessionNoteDTO & {
      clubId: string;
      teamId: string;
    }) | null
  >;
  updateSessionNote(
    noteId: string,
    input: UpdateTrainingSessionNoteInput
  ): Promise<TrainingSessionNoteDTO>;
  deleteSessionNote(noteId: string): Promise<void>;
  listCarryOverNotesByTeam(
    teamId: string,
    options?: { excludePlanId?: string; limit?: number }
  ): Promise<CarryOverNoteDTO[]>;
}
