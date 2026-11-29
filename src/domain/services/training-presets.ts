import {
  LIBRARY_BLOCK_BY_KEY,
  LIBRARY_DRILL_BY_KEY,
  LIBRARY_PACK_BY_ID,
  LIBRARY_TEMPLATE_BY_KEY,
} from "../data/handball-library";
import type {
  CreateDrillInput,
  CreateTrainingBlockInput,
  CreateTrainingPlanInput,
  TrainingScope,
} from "../schemas/training";

/**
 * Kuratiertes Handball-Starterpaket für Hobby- & Jugendtrainer.
 * Wird aus dem zentralen `starter-compact`-Paket der Handball-Praxisbibliothek
 * gespeist (100 % abwärtskompatibel, inkl. Handballfeld-Aufbauskizzen).
 */

export interface StarterPackDefinition {
  drills: Array<Omit<CreateDrillInput, "teamScope" | "scope">>;
  blocks: Array<
    Omit<CreateTrainingBlockInput, "teamScope" | "scope" | "items"> & {
      drillTitles: Array<{
        drillTitle: string;
        durationOverride?: number;
        notes?: string;
      }>;
    }
  >;
  templates: Array<{
    catalogKey: string;
    title: string;
    focus: string;
    targetDurationMinutes: number;
    intensity: "LOW" | "MEDIUM" | "HIGH";
    hallSpace: "THIRD_COURT" | "HALF_COURT" | "FULL_COURT" | "OUTDOOR_GYM";
    tags: string[];
    teamNotice: string;
    coachPrepNotes: string;
    blockTitles: string[];
  }>;
}

const COMPACT_PACK = LIBRARY_PACK_BY_ID.get("starter-compact")!;

export const HANDBALL_STARTER_PACK: StarterPackDefinition = {
  drills: COMPACT_PACK.drillKeys
    .map((key) => LIBRARY_DRILL_BY_KEY.get(key))
    .filter((d): d is NonNullable<typeof d> => Boolean(d))
    .map((d) => ({
      title: d.title,
      description: d.description,
      coachingPoints: d.coachingPoints,
      variations: d.variations,
      phase: d.phase,
      durationMinutes: d.durationMinutes,
      minPlayers: d.minPlayers,
      maxPlayers: d.maxPlayers,
      hallSpace: d.hallSpace,
      intensity: d.intensity,
      tags: [...d.tags],
      equipment: d.equipment,
      referenceUrl: null,
      catalogKey: d.catalogKey,
      courtMode: d.courtMode,
      diagramData: d.diagramData,
      tacticPlayId: null,
    })),
  blocks: COMPACT_PACK.blockKeys
    .map((key) => LIBRARY_BLOCK_BY_KEY.get(key))
    .filter((b): b is NonNullable<typeof b> => Boolean(b))
    .map((b) => ({
      catalogKey: b.catalogKey,
      title: b.title,
      description: b.description,
      phase: b.phase,
      tags: [...b.tags],
      drillTitles: b.drills
        .map((ref) => {
          const drill = LIBRARY_DRILL_BY_KEY.get(ref.drillKey);
          if (!drill) return null;
          return {
            drillTitle: drill.title,
            durationOverride: ref.durationOverride,
            notes: ref.notes,
          };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null),
    })),
  templates: COMPACT_PACK.templateKeys
    .map((key) => LIBRARY_TEMPLATE_BY_KEY.get(key))
    .filter((t): t is NonNullable<typeof t> => Boolean(t))
    .map((t) => ({
      catalogKey: t.catalogKey,
      title: t.title,
      focus: t.focus,
      targetDurationMinutes: t.targetDurationMinutes,
      intensity: t.intensity,
      hallSpace: t.hallSpace,
      tags: [...t.tags],
      teamNotice: t.teamNotice,
      coachPrepNotes: t.coachPrepNotes,
      blockTitles: t.blockKeys
        .map((bk) => LIBRARY_BLOCK_BY_KEY.get(bk)?.title)
        .filter((title): title is string => Boolean(title)),
    })),
};

export function buildStarterDrillInput(
  drill: StarterPackDefinition["drills"][number],
  scope: TrainingScope
): CreateDrillInput {
  return {
    ...drill,
    scope,
    teamScope: scope,
  };
}

export function buildStarterTemplateDefaults(
  tpl: StarterPackDefinition["templates"][number],
  scope: TrainingScope
): Omit<CreateTrainingPlanInput, "blocks" | "phases"> {
  return {
    title: tpl.title,
    focus: tpl.focus,
    eventId: null,
    sourceTemplateId: null,
    catalogKey: tpl.catalogKey,
    isTemplate: true,
    scope,
    status: "PLANNED",
    tags: tpl.tags,
    intensity: tpl.intensity,
    hallSpace: tpl.hallSpace,
    targetDurationMinutes: tpl.targetDurationMinutes,
    isSharedWithTeam: false,
    teamNotice: tpl.teamNotice,
    coachPrepNotes: tpl.coachPrepNotes,
    sessionRating: null,
  };
}
