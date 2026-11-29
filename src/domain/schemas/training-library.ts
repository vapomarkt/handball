import { z } from "zod";
import type { LeagueAgeGroup } from "./league-catalog";
import type { CourtMode, TacticBoardData, TacticCategory } from "./tactic";
import {
  TrainingScopeSchema,
  type HallSpace,
  type TrainingIntensity,
  type TrainingPhaseType,
  type TrainingScope,
} from "./training";

// ============================================================================
// Kuratierte Handball-Praxisbibliothek – Domänentypen & Taxonomie
// ============================================================================

export const LibraryMethodologySchema = z.enum(["DANISH", "GERMAN", "MODERN"]);
export type LibraryMethodology = z.infer<typeof LibraryMethodologySchema>;

export const LIBRARY_METHODOLOGY_ORDER: readonly LibraryMethodology[] = [
  "DANISH",
  "GERMAN",
  "MODERN",
];

export const LIBRARY_METHODOLOGY_LABELS: Record<LibraryMethodology, string> = {
  DANISH: "Dänische Schule",
  GERMAN: "Deutsche Schule",
  MODERN: "Moderner Handball",
};

export const LIBRARY_METHODOLOGY_SHORT_LABELS: Record<
  LibraryMethodology,
  string
> = {
  DANISH: "Dänisch",
  GERMAN: "Deutsch / DHB",
  MODERN: "Modern",
};

export const LIBRARY_METHODOLOGY_DESCRIPTIONS: Record<
  LibraryMethodology,
  string
> = {
  DANISH:
    "Spilintelligens, Kleingruppen-Kontinuum, Spielfluss ohne Standzeiten und freies Lesen von Räumen.",
  GERMAN:
    "DHB-Rahmentrainingskonzeption (RTK), bewährte Hallen-Klassiker, 1-gegen-1-Schule und strukturierte Abwehrsysteme.",
  MODERN:
    "Tempohandball, 7-gegen-6, Unterzahl, Crunchtime, Verletzungsprävention und Lösungen für den Amateur-Hallenalltag.",
};

export const LibraryAgeTierSchema = z.enum([
  "MINIS_E",
  "YOUTH_DC",
  "YOUTH_BA",
  "ADULT",
]);
export type LibraryAgeTier = z.infer<typeof LibraryAgeTierSchema>;

export const LIBRARY_AGE_TIER_ORDER: readonly LibraryAgeTier[] = [
  "MINIS_E",
  "YOUTH_DC",
  "YOUTH_BA",
  "ADULT",
];

export const LIBRARY_AGE_TIER_LABELS: Record<LibraryAgeTier, string> = {
  MINIS_E: "Minis & E-Jugend",
  YOUTH_DC: "D- & C-Jugend",
  YOUTH_BA: "B- & A-Jugend",
  ADULT: "Aktive / Senioren",
};

export const LibraryPracticeContextSchema = z.enum([
  "SMALL_GROUP",
  "HALF_OR_THIRD_COURT",
  "RESIN_FREE",
  "GOALKEEPER_FOCUS",
  "INJURY_PREVENTION",
]);
export type LibraryPracticeContext = z.infer<
  typeof LibraryPracticeContextSchema
>;

export const LIBRARY_PRACTICE_CONTEXT_ORDER: readonly LibraryPracticeContext[] =
  [
    "SMALL_GROUP",
    "HALF_OR_THIRD_COURT",
    "RESIN_FREE",
    "GOALKEEPER_FOCUS",
    "INJURY_PREVENTION",
  ];

export const LIBRARY_PRACTICE_CONTEXT_LABELS: Record<
  LibraryPracticeContext,
  string
> = {
  SMALL_GROUP: "Kleiner Kader (6–9 Spieler)",
  HALF_OR_THIRD_COURT: "Halbe / Drittelhalle",
  RESIN_FREE: "Harzfrei geeignet",
  GOALKEEPER_FOCUS: "Torwart-Fokus",
  INJURY_PREVENTION: "Schulter-/Knie-Prävention",
};

/**
 * Ordnet die Team-Altersklasse aus ThrowOff der passenden Bibliotheks-Stufe zu,
 * damit Trainer sofort altersgerechte Empfehlungen erhalten.
 */
export function mapLeagueAgeGroupToLibraryTier(
  ageGroup: LeagueAgeGroup | null | undefined
): LibraryAgeTier | null {
  switch (ageGroup) {
    case "YOUTH_F_MINI":
    case "YOUTH_E":
      return "MINIS_E";
    case "YOUTH_D":
    case "YOUTH_C":
      return "YOUTH_DC";
    case "YOUTH_B":
    case "YOUTH_A":
      return "YOUTH_BA";
    case "ADULT":
    case "SENIOR":
      return "ADULT";
    default:
      return null;
  }
}

// ============================================================================
// Katalog-Entitäten (Read-only im Code, optional 1-Klick-Übernahme in DB)
// ============================================================================

export interface LibraryDrill {
  catalogKey: string;
  title: string;
  subtitle?: string;
  methodology: LibraryMethodology;
  ageTiers: readonly LibraryAgeTier[];
  practiceContexts: readonly LibraryPracticeContext[];
  phase: TrainingPhaseType;
  durationMinutes: number;
  minPlayers: number;
  maxPlayers: number;
  hallSpace: HallSpace;
  intensity: TrainingIntensity;
  tags: readonly string[];
  equipment: string | null;
  description: string;
  coachingPoints: string;
  variations: string;
  courtMode: CourtMode;
  diagramData: TacticBoardData;
}

export interface LibraryBlockDrillRef {
  drillKey: string;
  durationOverride?: number;
  notes?: string;
}

export interface LibraryBlock {
  catalogKey: string;
  title: string;
  description: string;
  methodology: LibraryMethodology;
  ageTiers: readonly LibraryAgeTier[];
  practiceContexts: readonly LibraryPracticeContext[];
  phase: TrainingPhaseType;
  tags: readonly string[];
  drills: readonly LibraryBlockDrillRef[];
}

export interface LibraryTemplate {
  catalogKey: string;
  title: string;
  focus: string;
  methodology: LibraryMethodology;
  ageTiers: readonly LibraryAgeTier[];
  practiceContexts: readonly LibraryPracticeContext[];
  targetDurationMinutes: number;
  intensity: TrainingIntensity;
  hallSpace: HallSpace;
  tags: readonly string[];
  teamNotice: string;
  coachPrepNotes: string;
  blockKeys: readonly string[];
}

export interface LibraryPack {
  packId: string;
  title: string;
  description: string;
  methodology: LibraryMethodology;
  ageTiers: readonly LibraryAgeTier[];
  practiceContexts: readonly LibraryPracticeContext[];
  drillKeys: readonly string[];
  blockKeys: readonly string[];
  templateKeys: readonly string[];
}

export interface LibraryTacticPlay {
  catalogKey: string;
  title: string;
  description: string;
  coachingPoints: string;
  methodology: LibraryMethodology;
  ageTiers: readonly LibraryAgeTier[];
  category: TacticCategory;
  courtMode: CourtMode;
  tags: readonly string[];
  boardData: TacticBoardData;
}

// ============================================================================
// API-Schemas & DTOs für Status & 1-Klick-Übernahme
// ============================================================================

export const AdoptLibraryItemSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("drill"),
    catalogKey: z.string().trim().min(2).max(80),
    scope: TrainingScopeSchema.default("CLUB"),
    forceCopy: z.boolean().default(false),
  }),
  z.object({
    kind: z.literal("block"),
    catalogKey: z.string().trim().min(2).max(80),
    scope: TrainingScopeSchema.default("CLUB"),
    forceCopy: z.boolean().default(false),
  }),
  z.object({
    kind: z.literal("template"),
    catalogKey: z.string().trim().min(2).max(80),
    scope: TrainingScopeSchema.default("CLUB"),
    forceCopy: z.boolean().default(false),
    applyToEventId: z.string().trim().min(1).nullable().optional(),
    replaceExisting: z.boolean().default(false),
  }),
  z.object({
    kind: z.literal("pack"),
    packId: z.string().trim().min(2).max(80),
    scope: TrainingScopeSchema.default("CLUB"),
  }),
]);
export type AdoptLibraryItemInput = z.infer<typeof AdoptLibraryItemSchema>;

export const AdoptLibraryTacticPlaySchema = z.object({
  catalogKey: z.string().trim().min(2).max(80),
  forceCopy: z.boolean().default(false),
});
export type AdoptLibraryTacticPlayInput = z.infer<
  typeof AdoptLibraryTacticPlaySchema
>;

export interface TrainingLibraryAdoptedStatusDTO {
  drills: string[];
  blocks: string[];
  templates: string[];
}

export interface AdoptLibraryResultDTO {
  kind: "drill" | "block" | "template" | "pack";
  alreadyExisted: boolean;
  drillsCreated: number;
  blocksCreated: number;
  templatesCreated: number;
  createdId?: string;
  appliedPlanId?: string;
  scope: TrainingScope;
}
