import { z } from "zod";
import {
  CourtModeSchema,
  TacticBoardDataSchema,
  type CourtMode,
  type TacticBoardData,
} from "./tactic";

export const TrainingPhaseTypeSchema = z.enum([
  "WARMUP",
  "TECHNIQUE",
  "TACTICS",
  "GAME_FORM",
  "COOLDOWN",
]);
export type TrainingPhaseType = z.infer<typeof TrainingPhaseTypeSchema>;

export const TRAINING_PHASE_ORDER: readonly TrainingPhaseType[] = [
  "WARMUP",
  "TECHNIQUE",
  "TACTICS",
  "GAME_FORM",
  "COOLDOWN",
];

export const TRAINING_PHASE_LABELS: Record<TrainingPhaseType, string> = {
  WARMUP: "Aufwärmen",
  TECHNIQUE: "Technik / Koordination",
  TACTICS: "Taktik / Kooperation",
  GAME_FORM: "Spielform",
  COOLDOWN: "Cool-down",
};

export const HallSpaceSchema = z.enum([
  "THIRD_COURT",
  "HALF_COURT",
  "FULL_COURT",
  "OUTDOOR_GYM",
]);
export type HallSpace = z.infer<typeof HallSpaceSchema>;

export const HALL_SPACE_LABELS: Record<HallSpace, string> = {
  THIRD_COURT: "Drittelhalle",
  HALF_COURT: "Halbe Halle",
  FULL_COURT: "Ganze Halle",
  OUTDOOR_GYM: "Draußen / Athletik",
};

export const TrainingIntensitySchema = z.enum(["LOW", "MEDIUM", "HIGH"]);
export type TrainingIntensity = z.infer<typeof TrainingIntensitySchema>;

export const TRAINING_INTENSITY_LABELS: Record<TrainingIntensity, string> = {
  LOW: "Locker",
  MEDIUM: "Normal",
  HIGH: "Intensiv",
};

export const TrainingScopeSchema = z.enum(["TEAM", "CLUB"]);
export type TrainingScope = z.infer<typeof TrainingScopeSchema>;

export const TRAINING_SCOPE_LABELS: Record<TrainingScope, string> = {
  TEAM: "Nur dieses Team",
  CLUB: "Vereinsweit",
};

export const TrainingSessionStatusSchema = z.enum([
  "DRAFT",
  "PLANNED",
  "COMPLETED",
]);
export type TrainingSessionStatus = z.infer<typeof TrainingSessionStatusSchema>;

export const TRAINING_SESSION_STATUS_LABELS: Record<
  TrainingSessionStatus,
  string
> = {
  DRAFT: "Entwurf",
  PLANNED: "Geplant",
  COMPLETED: "Durchgeführt",
};

export const TrainingNoteCategorySchema = z.enum([
  "GENERAL",
  "SITUATION",
  "SPORTING",
  "NEXT_TIME",
  "HEALTH_LOAD",
]);
export type TrainingNoteCategory = z.infer<typeof TrainingNoteCategorySchema>;

export const TRAINING_NOTE_CATEGORY_LABELS: Record<
  TrainingNoteCategory,
  string
> = {
  GENERAL: "Allgemein",
  SITUATION: "Besondere Situation",
  SPORTING: "Sportliches Fazit",
  NEXT_TIME: "Fürs nächste Training",
  HEALTH_LOAD: "Belastung / Verletzung",
};

export const HANDBALL_DRILL_TAGS = [
  "Torwart",
  "Gegenstoß",
  "2. Welle",
  "6:0-Abwehr",
  "5:1-Abwehr",
  "3:2:1-Abwehr",
  "1:5-Abwehr",
  "1-gegen-1",
  "Überzahl",
  "Unterzahl",
  "7-gegen-6",
  "Wurftraining",
  "Außenwurf",
  "Kreisläufer",
  "Kreisanspiel",
  "Sperre-Absetzen",
  "Koordination",
  "Stoßen",
  "Rückzugsverhalten",
  "Schnelle Mitte",
  "Passen & Fangen",
  "Spilintelligens",
  "Kinderhandball",
  "Crunchtime",
  "Prävention",
  "Athletik",
] as const;

/** Kernthemen für den 6-Wochen-Themen-Rückblick (Trainings-Balance). */
export const CORE_TRAINING_BALANCE_TAGS = [
  "Torwart",
  "Gegenstoß",
  "6:0-Abwehr",
  "1-gegen-1",
  "Überzahl",
  "Wurftraining",
  "Rückzugsverhalten",
  "Koordination",
] as const;

const optionalTrimmed = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .transform((v) => (v === "" ? null : v))
    .optional();

const optionalHttpUrl = z
  .string()
  .trim()
  .max(500)
  .nullable()
  .transform((v) => (v === "" ? null : v))
  .refine(
    (v) => v === null || /^https?:\/\/.+/i.test(v),
    "Bitte eine gültige http(s)-URL angeben."
  )
  .optional();

const optionalPlayerCount = z
  .number()
  .int()
  .min(1)
  .max(40)
  .nullable()
  .optional();

// ============================================================================
// Ebene 1: Einzelne Übung (Drill)
// ============================================================================

export const CreateDrillSchema = z
  .object({
    title: z.string().trim().min(2, "Übungstitel erforderlich.").max(120),
    description: optionalTrimmed(2000),
    coachingPoints: optionalTrimmed(1500),
    variations: optionalTrimmed(1000),
    phase: TrainingPhaseTypeSchema.default("TECHNIQUE"),
    durationMinutes: z.number().int().min(1).max(120).default(15),
    minPlayers: optionalPlayerCount,
    maxPlayers: optionalPlayerCount,
    hallSpace: HallSpaceSchema.nullable().optional(),
    intensity: TrainingIntensitySchema.default("MEDIUM"),
    tags: z.array(z.string().trim().min(1).max(40)).max(12).default([]),
    equipment: optionalTrimmed(300),
    referenceUrl: optionalHttpUrl,
    catalogKey: optionalTrimmed(80),
    courtMode: CourtModeSchema.nullable().optional(),
    diagramData: TacticBoardDataSchema.nullable().optional(),
    tacticPlayId: z
      .string()
      .trim()
      .nullable()
      .transform((v) => (v === "" ? null : v))
      .optional(),
    teamScope: TrainingScopeSchema.default("CLUB"),
    scope: TrainingScopeSchema.optional(),
  })
  .refine(
    (data) =>
      data.minPlayers == null ||
      data.maxPlayers == null ||
      data.minPlayers <= data.maxPlayers,
    {
      message: "Minimale Spielerzahl darf nicht größer als maximale sein.",
      path: ["maxPlayers"],
    }
  );
export type CreateDrillInput = z.infer<typeof CreateDrillSchema>;

export const UpdateDrillSchema = z
  .object({
    title: z.string().trim().min(2, "Übungstitel erforderlich.").max(120).optional(),
    description: optionalTrimmed(2000),
    coachingPoints: optionalTrimmed(1500),
    variations: optionalTrimmed(1000),
    phase: TrainingPhaseTypeSchema.optional(),
    durationMinutes: z.number().int().min(1).max(120).optional(),
    minPlayers: optionalPlayerCount,
    maxPlayers: optionalPlayerCount,
    hallSpace: HallSpaceSchema.nullable().optional(),
    intensity: TrainingIntensitySchema.optional(),
    tags: z.array(z.string().trim().min(1).max(40)).max(12).optional(),
    equipment: optionalTrimmed(300),
    referenceUrl: optionalHttpUrl,
    courtMode: CourtModeSchema.nullable().optional(),
    diagramData: TacticBoardDataSchema.nullable().optional(),
    tacticPlayId: z
      .string()
      .trim()
      .nullable()
      .transform((v) => (v === "" ? null : v))
      .optional(),
    teamScope: TrainingScopeSchema.optional(),
    scope: TrainingScopeSchema.optional(),
  })
  .refine(
    (data) =>
      data.minPlayers == null ||
      data.maxPlayers == null ||
      data.minPlayers <= data.maxPlayers,
    {
      message: "Minimale Spielerzahl darf nicht größer als maximale sein.",
      path: ["maxPlayers"],
    }
  );
export type UpdateDrillInput = z.infer<typeof UpdateDrillSchema>;

export interface DrillDTO {
  id: string;
  clubId: string;
  teamId: string | null;
  catalogKey?: string | null;
  scope: TrainingScope;
  ownerTeamName: string | null;
  title: string;
  description: string | null;
  coachingPoints: string | null;
  variations: string | null;
  phase: TrainingPhaseType;
  durationMinutes: number;
  minPlayers: number | null;
  maxPlayers: number | null;
  hallSpace: HallSpace | null;
  intensity: TrainingIntensity;
  tags: string[];
  equipment: string | null;
  referenceUrl: string | null;
  courtMode?: CourtMode | null;
  diagramData?: TacticBoardData | null;
  tacticPlayId: string | null;
  tacticPlayTitle: string | null;
  createdAt: string;
  updatedAt: string;
}

// ============================================================================
// Übungen & Blöcke innerhalb von Blöcken / Trainingsplänen
// ============================================================================

export const TrainingExerciseItemSchema = z.object({
  id: z.string().min(1),
  title: z.string().trim().min(1, "Übungstitel erforderlich.").max(120),
  phase: TrainingPhaseTypeSchema.default("TECHNIQUE"),
  durationMinutes: z.number().int().min(1).max(120),
  drillId: z.string().nullable().optional(),
  catalogKey: z.string().trim().max(80).nullable().optional(),
  courtMode: CourtModeSchema.nullable().optional(),
  diagramData: TacticBoardDataSchema.nullable().optional(),
  tacticPlayId: z.string().nullable().optional(),
  tacticPlayTitle: z.string().trim().max(120).nullable().optional(),
  description: z.string().trim().max(2000).nullable().optional(),
  coachingPoints: z.string().trim().max(1500).nullable().optional(),
  variations: z.string().trim().max(1000).nullable().optional(),
  equipment: z.string().trim().max(300).nullable().optional(),
  minPlayers: optionalPlayerCount,
  maxPlayers: optionalPlayerCount,
  hallSpace: HallSpaceSchema.nullable().optional(),
  intensity: TrainingIntensitySchema.nullable().optional(),
  tags: z.array(z.string().trim().min(1).max(40)).max(12).optional().default([]),
  referenceUrl: optionalHttpUrl,
  notes: z.string().trim().max(500).nullable().optional(),
  coachNotes: z.string().trim().max(800).nullable().optional(),
});
export type TrainingExerciseItem = z.infer<typeof TrainingExerciseItemSchema>;

export const TrainingPlanBlockSchema = z.object({
  id: z.string().min(1),
  title: z.string().trim().min(1, "Blocktitel erforderlich.").max(120),
  phase: TrainingPhaseTypeSchema.default("TECHNIQUE"),
  sourceBlockId: z.string().nullable().optional(),
  assignedCoachMemberId: z.string().nullable().optional(),
  assignedCoachName: z.string().trim().max(100).nullable().optional(),
  stationLabel: z.string().trim().max(80).nullable().optional(),
  coachNotes: z.string().trim().max(800).nullable().optional(),
  exercises: z.array(TrainingExerciseItemSchema).max(25).default([]),
});
export type TrainingPlanBlock = z.infer<typeof TrainingPlanBlockSchema>;

// Legacy flaches Phasen-Item (100% abwärtskompatibel)
export const TrainingPhaseItemSchema = z.object({
  id: z.string().min(1),
  phase: TrainingPhaseTypeSchema,
  title: z.string().trim().min(1, "Phasentitel erforderlich.").max(120),
  durationMinutes: z.number().int().min(1).max(120),
  drillId: z.string().nullable().optional(),
  equipment: z.string().trim().max(300).nullable().optional(),
  notes: z.string().trim().max(500).nullable().optional(),
});
export type TrainingPhaseItem = z.infer<typeof TrainingPhaseItemSchema>;

// ============================================================================
// Ebene 2: Wiederverwendbarer Übungsblock (TrainingBlock)
// ============================================================================

export const CreateTrainingBlockSchema = z.object({
  title: z.string().trim().min(2, "Blockname erforderlich.").max(120),
  description: optionalTrimmed(1000),
  phase: TrainingPhaseTypeSchema.default("TECHNIQUE"),
  tags: z.array(z.string().trim().min(1).max(40)).max(12).default([]),
  items: z
    .array(TrainingExerciseItemSchema)
    .min(1, "Mindestens eine Übung im Block erforderlich.")
    .max(20),
  catalogKey: optionalTrimmed(80),
  scope: TrainingScopeSchema.optional(),
  teamScope: TrainingScopeSchema.default("CLUB"),
});
export type CreateTrainingBlockInput = z.infer<typeof CreateTrainingBlockSchema>;

export const UpdateTrainingBlockSchema = z.object({
  title: z.string().trim().min(2, "Blockname erforderlich.").max(120).optional(),
  description: optionalTrimmed(1000),
  phase: TrainingPhaseTypeSchema.optional(),
  tags: z.array(z.string().trim().min(1).max(40)).max(12).optional(),
  items: z
    .array(TrainingExerciseItemSchema)
    .min(1, "Mindestens eine Übung im Block erforderlich.")
    .max(20)
    .optional(),
  scope: TrainingScopeSchema.optional(),
  teamScope: TrainingScopeSchema.optional(),
});
export type UpdateTrainingBlockInput = z.infer<typeof UpdateTrainingBlockSchema>;

export interface TrainingBlockDTO {
  id: string;
  clubId: string;
  teamId: string | null;
  catalogKey?: string | null;
  scope: TrainingScope;
  ownerTeamName: string | null;
  title: string;
  description: string | null;
  phase: TrainingPhaseType;
  tags: string[];
  items: TrainingExerciseItem[];
  totalDurationMinutes: number;
  aggregatedEquipment: string[];
  createdAt: string;
  updatedAt: string;
}

// ============================================================================
// Ebene 3: Trainingsvorlage & Konkrete Trainingseinheit (TrainingPlan)
// ============================================================================

export const CreateTrainingPlanSchema = z.object({
  title: z.string().trim().min(2, "Trainingsplan-Titel erforderlich.").max(140),
  focus: optionalTrimmed(240),
  eventId: z.string().min(1).nullable().optional(),
  sourceTemplateId: z.string().min(1).nullable().optional(),
  catalogKey: optionalTrimmed(80),
  isTemplate: z.boolean().optional(),
  scope: TrainingScopeSchema.default("TEAM"),
  status: TrainingSessionStatusSchema.default("PLANNED"),
  tags: z.array(z.string().trim().min(1).max(40)).max(15).default([]),
  intensity: TrainingIntensitySchema.default("MEDIUM"),
  hallSpace: HallSpaceSchema.nullable().optional(),
  targetDurationMinutes: z.number().int().min(15).max(240).default(90),
  blocks: z.array(TrainingPlanBlockSchema).max(20).optional(),
  phases: z.array(TrainingPhaseItemSchema).max(30).default([]),
  isSharedWithTeam: z.boolean().default(false),
  teamNotice: optionalTrimmed(500),
  coachPrepNotes: optionalTrimmed(2000),
  sessionRating: z.number().int().min(1).max(5).nullable().optional(),
});
export type CreateTrainingPlanInput = z.infer<typeof CreateTrainingPlanSchema>;

export const UpdateTrainingPlanSchema = z.object({
  title: z.string().trim().min(2, "Trainingsplan-Titel erforderlich.").max(140).optional(),
  focus: optionalTrimmed(240),
  eventId: z.string().min(1).nullable().optional(),
  isTemplate: z.boolean().optional(),
  scope: TrainingScopeSchema.optional(),
  status: TrainingSessionStatusSchema.optional(),
  tags: z.array(z.string().trim().min(1).max(40)).max(15).optional(),
  intensity: TrainingIntensitySchema.optional(),
  hallSpace: HallSpaceSchema.nullable().optional(),
  targetDurationMinutes: z.number().int().min(15).max(240).optional(),
  blocks: z.array(TrainingPlanBlockSchema).max(20).optional(),
  phases: z.array(TrainingPhaseItemSchema).max(30).optional(),
  isSharedWithTeam: z.boolean().optional(),
  teamNotice: optionalTrimmed(500),
  coachPrepNotes: optionalTrimmed(2000),
  sessionRating: z.number().int().min(1).max(5).nullable().optional(),
});
export type UpdateTrainingPlanInput = z.infer<typeof UpdateTrainingPlanSchema>;

export const ApplyTrainingPlanSchema = z.object({
  eventId: z.string().min(1, "Trainingstermin erforderlich."),
  replaceExisting: z.boolean().default(false),
  title: optionalTrimmed(140),
  targetDurationMinutes: z.number().int().min(15).max(240).optional(),
  isSharedWithTeam: z.boolean().default(false),
});
export type ApplyTrainingPlanInput = z.infer<typeof ApplyTrainingPlanSchema>;

export const SaveAsTemplateSchema = z.object({
  title: z.string().trim().min(2, "Vorlagenname erforderlich.").max(140),
  scope: TrainingScopeSchema.default("TEAM"),
  focus: optionalTrimmed(240),
});
export type SaveAsTemplateInput = z.infer<typeof SaveAsTemplateSchema>;

export const ImportStarterPackSchema = z.object({
  scope: TrainingScopeSchema.default("CLUB"),
  packId: z.string().trim().min(1).max(80).default("starter-compact"),
});
export type ImportStarterPackInput = z.infer<typeof ImportStarterPackSchema>;

// ============================================================================
// Nachbereitungs-Tagebuch (TrainingSessionNote)
// ============================================================================

export const CreateTrainingSessionNoteSchema = z.object({
  category: TrainingNoteCategorySchema.default("GENERAL"),
  content: z
    .string()
    .trim()
    .min(2, "Bitte eine kurze Anmerkung eingeben.")
    .max(2000),
});
export type CreateTrainingSessionNoteInput = z.infer<
  typeof CreateTrainingSessionNoteSchema
>;

export const UpdateTrainingSessionNoteSchema = z.object({
  category: TrainingNoteCategorySchema.optional(),
  content: z
    .string()
    .trim()
    .min(2, "Bitte eine kurze Anmerkung eingeben.")
    .max(2000)
    .optional(),
  isResolved: z.boolean().optional(),
});
export type UpdateTrainingSessionNoteInput = z.infer<
  typeof UpdateTrainingSessionNoteSchema
>;

export interface TrainingSessionNoteDTO {
  id: string;
  trainingPlanId: string;
  authorUserId: string;
  authorName: string;
  category: TrainingNoteCategory;
  content: string;
  isResolved: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CarryOverNoteDTO extends TrainingSessionNoteDTO {
  trainingPlanTitle: string;
  eventId: string | null;
  eventTitle: string | null;
  eventStartAt: string | null;
}

export interface TrainingPlanEventRefDTO {
  id: string;
  title: string;
  startAt: string;
  endAt: string | null;
  venueName: string | null;
  isCancelled: boolean;
}

export interface TrainingPlanDTO {
  id: string;
  clubId: string;
  teamId: string;
  ownerTeamName: string | null;
  canEdit: boolean;
  eventId: string | null;
  event: TrainingPlanEventRefDTO | null;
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
  totalPlannedMinutes: number;
  blocks: TrainingPlanBlock[];
  phases: TrainingPhaseItem[];
  aggregatedEquipment: string[];
  isSharedWithTeam: boolean;
  sharedAt: string | null;
  teamNotice: string | null;
  // Strikt Staff-only (serverseitig für Nicht-Trainer geleert)
  coachPrepNotes: string | null;
  updatedByName: string | null;
  completedAt: string | null;
  sessionRating: number | null;
  sessionNotes: TrainingSessionNoteDTO[];
  createdAt: string;
  updatedAt: string;
}

export interface EventTrainingSummaryDTO {
  planId: string;
  title: string;
  focus: string | null;
  status: TrainingSessionStatus | null;
  isSharedWithTeam: boolean;
  totalPlannedMinutes: number;
  targetDurationMinutes: number;
  teamNotice: string | null;
  notesCount: number;
}

export interface StarterPackImportResultDTO {
  drillsCreated: number;
  blocksCreated: number;
  templatesCreated: number;
}
