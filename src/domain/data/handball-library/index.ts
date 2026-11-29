import type {
  CreateDrillInput,
  CreateTrainingPlanInput,
  HallSpace,
  TrainingExerciseItem,
  TrainingPhaseType,
  TrainingPlanBlock,
  TrainingScope,
} from "../../schemas/training";
import type {
  LibraryAgeTier,
  LibraryBlock,
  LibraryDrill,
  LibraryMethodology,
  LibraryPack,
  LibraryPracticeContext,
  LibraryTacticPlay,
  LibraryTemplate,
} from "../../schemas/training-library";
import { aggregateEquipmentFromExercises } from "../../services/training-helpers";
import { LIBRARY_BLOCKS } from "./blocks";
import { LIBRARY_GAME_AND_COOLDOWN_DRILLS } from "./drills-game-and-cooldown";
import { LIBRARY_TACTICS_DRILLS } from "./drills-tactics";
import { LIBRARY_TECHNIQUE_DRILLS } from "./drills-technique";
import { LIBRARY_WARMUP_DRILLS } from "./drills-warmup";
import { LIBRARY_PACKS } from "./packs";
import { LIBRARY_TACTIC_PLAYS } from "./tactic-plays";
import { LIBRARY_TEMPLATES } from "./templates";

// ============================================================================
// Gesamt-Collections der kuratierten Handball-Praxisbibliothek
// ============================================================================

export const HANDBALL_LIBRARY_DRILLS: readonly LibraryDrill[] = [
  ...LIBRARY_WARMUP_DRILLS,
  ...LIBRARY_TECHNIQUE_DRILLS,
  ...LIBRARY_TACTICS_DRILLS,
  ...LIBRARY_GAME_AND_COOLDOWN_DRILLS,
];

export const HANDBALL_LIBRARY_BLOCKS: readonly LibraryBlock[] = LIBRARY_BLOCKS;

export const HANDBALL_LIBRARY_TEMPLATES: readonly LibraryTemplate[] =
  LIBRARY_TEMPLATES;

export const HANDBALL_LIBRARY_PACKS: readonly LibraryPack[] = LIBRARY_PACKS;

export const HANDBALL_LIBRARY_TACTIC_PLAYS: readonly LibraryTacticPlay[] =
  LIBRARY_TACTIC_PLAYS;

// Lookup-Maps für schnellen O(1)-Zugriff
export const LIBRARY_DRILL_BY_KEY = new Map<string, LibraryDrill>(
  HANDBALL_LIBRARY_DRILLS.map((d) => [d.catalogKey, d])
);

export const LIBRARY_BLOCK_BY_KEY = new Map<string, LibraryBlock>(
  HANDBALL_LIBRARY_BLOCKS.map((b) => [b.catalogKey, b])
);

export const LIBRARY_TEMPLATE_BY_KEY = new Map<string, LibraryTemplate>(
  HANDBALL_LIBRARY_TEMPLATES.map((t) => [t.catalogKey, t])
);

export const LIBRARY_PACK_BY_ID = new Map<string, LibraryPack>(
  HANDBALL_LIBRARY_PACKS.map((p) => [p.packId, p])
);

export const LIBRARY_TACTIC_PLAY_BY_KEY = new Map<string, LibraryTacticPlay>(
  HANDBALL_LIBRARY_TACTIC_PLAYS.map((p) => [p.catalogKey, p])
);

// ============================================================================
// Filter-Logik für Stöber-Katalog & Inline-Picker
// ============================================================================

export interface LibraryFilterOptions {
  methodology?: "ALL" | LibraryMethodology;
  ageTier?: "ALL" | LibraryAgeTier;
  practiceContext?: "ALL" | LibraryPracticeContext;
  phase?: "ALL" | TrainingPhaseType;
  hallSpace?: "ALL" | HallSpace;
  tag?: "ALL" | string;
  query?: string;
}

export function filterLibraryDrills(
  filters: LibraryFilterOptions,
  source: readonly LibraryDrill[] = HANDBALL_LIBRARY_DRILLS
): LibraryDrill[] {
  const q = (filters.query ?? "").trim().toLowerCase();
  return source.filter((d) => {
    if (
      filters.methodology &&
      filters.methodology !== "ALL" &&
      d.methodology !== filters.methodology
    ) {
      return false;
    }
    if (
      filters.ageTier &&
      filters.ageTier !== "ALL" &&
      !d.ageTiers.includes(filters.ageTier)
    ) {
      return false;
    }
    if (
      filters.practiceContext &&
      filters.practiceContext !== "ALL" &&
      !d.practiceContexts.includes(filters.practiceContext)
    ) {
      return false;
    }
    if (filters.phase && filters.phase !== "ALL" && d.phase !== filters.phase) {
      return false;
    }
    if (
      filters.hallSpace &&
      filters.hallSpace !== "ALL" &&
      d.hallSpace !== filters.hallSpace
    ) {
      return false;
    }
    if (filters.tag && filters.tag !== "ALL" && !d.tags.includes(filters.tag)) {
      return false;
    }
    if (q) {
      const hay = [
        d.title,
        d.subtitle ?? "",
        d.description,
        d.coachingPoints,
        d.equipment ?? "",
        ...d.tags,
      ]
        .join(" ")
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

export function filterLibraryBlocks(
  filters: Omit<LibraryFilterOptions, "hallSpace" | "tag">,
  source: readonly LibraryBlock[] = HANDBALL_LIBRARY_BLOCKS
): LibraryBlock[] {
  const q = (filters.query ?? "").trim().toLowerCase();
  return source.filter((b) => {
    if (
      filters.methodology &&
      filters.methodology !== "ALL" &&
      b.methodology !== filters.methodology
    ) {
      return false;
    }
    if (
      filters.ageTier &&
      filters.ageTier !== "ALL" &&
      !b.ageTiers.includes(filters.ageTier)
    ) {
      return false;
    }
    if (
      filters.practiceContext &&
      filters.practiceContext !== "ALL" &&
      !b.practiceContexts.includes(filters.practiceContext)
    ) {
      return false;
    }
    if (filters.phase && filters.phase !== "ALL" && b.phase !== filters.phase) {
      return false;
    }
    if (q) {
      const drillNames = b.drills
        .map((ref) => LIBRARY_DRILL_BY_KEY.get(ref.drillKey)?.title ?? "")
        .join(" ");
      const hay = [b.title, b.description, drillNames, ...b.tags]
        .join(" ")
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

export function filterLibraryTemplates(
  filters: Pick<
    LibraryFilterOptions,
    "methodology" | "ageTier" | "practiceContext" | "query"
  >,
  source: readonly LibraryTemplate[] = HANDBALL_LIBRARY_TEMPLATES
): LibraryTemplate[] {
  const q = (filters.query ?? "").trim().toLowerCase();
  return source.filter((t) => {
    if (
      filters.methodology &&
      filters.methodology !== "ALL" &&
      t.methodology !== filters.methodology
    ) {
      return false;
    }
    if (
      filters.ageTier &&
      filters.ageTier !== "ALL" &&
      !t.ageTiers.includes(filters.ageTier)
    ) {
      return false;
    }
    if (
      filters.practiceContext &&
      filters.practiceContext !== "ALL" &&
      !t.practiceContexts.includes(filters.practiceContext)
    ) {
      return false;
    }
    if (q) {
      const hay = [t.title, t.focus, ...t.tags].join(" ").toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

// ============================================================================
// Konvertierungs- & Auflösungs-Helfer (Katalog -> DB / Plan-Snapshot)
// ============================================================================

export function libraryDrillToCreateInput(
  drill: LibraryDrill,
  scope: TrainingScope,
  titleOverride?: string
): CreateDrillInput {
  return {
    title: titleOverride ?? drill.title,
    description: drill.description,
    coachingPoints: drill.coachingPoints,
    variations: drill.variations,
    phase: drill.phase,
    durationMinutes: drill.durationMinutes,
    minPlayers: drill.minPlayers,
    maxPlayers: drill.maxPlayers,
    hallSpace: drill.hallSpace,
    intensity: drill.intensity,
    tags: [...drill.tags],
    equipment: drill.equipment,
    referenceUrl: null,
    catalogKey: drill.catalogKey,
    courtMode: drill.courtMode,
    diagramData: drill.diagramData,
    tacticPlayId: null,
    scope,
    teamScope: scope,
  };
}

export function libraryDrillToExerciseItem(
  drill: LibraryDrill,
  idSuffix: string,
  options?: { durationOverride?: number; notes?: string; drillId?: string | null }
): TrainingExerciseItem {
  return {
    id: `lib-ex-${idSuffix}`,
    title: drill.title,
    phase: drill.phase,
    durationMinutes: options?.durationOverride ?? drill.durationMinutes,
    drillId: options?.drillId ?? null,
    catalogKey: drill.catalogKey,
    courtMode: drill.courtMode,
    diagramData: drill.diagramData,
    tacticPlayId: null,
    tacticPlayTitle: null,
    description: drill.description,
    coachingPoints: drill.coachingPoints,
    variations: drill.variations,
    equipment: drill.equipment,
    minPlayers: drill.minPlayers,
    maxPlayers: drill.maxPlayers,
    hallSpace: drill.hallSpace,
    intensity: drill.intensity,
    tags: [...drill.tags],
    referenceUrl: null,
    notes: options?.notes ?? null,
    coachNotes: null,
  };
}

export function resolveLibraryBlockItems(
  block: LibraryBlock,
  idPrefix: string,
  drillIdByCatalogKey?: ReadonlyMap<string, string>
): TrainingExerciseItem[] {
  const items: TrainingExerciseItem[] = [];
  block.drills.forEach((ref, idx) => {
    const drill = LIBRARY_DRILL_BY_KEY.get(ref.drillKey);
    if (!drill) return;
    items.push(
      libraryDrillToExerciseItem(drill, `${idPrefix}-${idx}`, {
        durationOverride: ref.durationOverride,
        notes: ref.notes,
        drillId: drillIdByCatalogKey?.get(drill.catalogKey) ?? null,
      })
    );
  });
  return items;
}

export function computeLibraryBlockSummary(block: LibraryBlock): {
  totalDurationMinutes: number;
  exerciseCount: number;
  equipment: string[];
} {
  const items = resolveLibraryBlockItems(block, "sum");
  return {
    totalDurationMinutes: items.reduce((s, i) => s + i.durationMinutes, 0),
    exerciseCount: items.length,
    equipment: aggregateEquipmentFromExercises(items),
  };
}

export function libraryBlockToPlanBlock(
  block: LibraryBlock,
  idPrefix: string,
  options?: {
    sourceBlockId?: string | null;
    drillIdByCatalogKey?: ReadonlyMap<string, string>;
  }
): TrainingPlanBlock {
  return {
    id: `lib-blk-${idPrefix}`,
    title: block.title,
    phase: block.phase,
    sourceBlockId: options?.sourceBlockId ?? null,
    assignedCoachMemberId: null,
    assignedCoachName: null,
    stationLabel: null,
    coachNotes: null,
    exercises: resolveLibraryBlockItems(
      block,
      idPrefix,
      options?.drillIdByCatalogKey
    ),
  };
}

export function resolveLibraryTemplateBlocks(
  tpl: LibraryTemplate,
  idPrefix: string,
  options?: {
    blockIdByCatalogKey?: ReadonlyMap<string, string>;
    drillIdByCatalogKey?: ReadonlyMap<string, string>;
  }
): TrainingPlanBlock[] {
  const planBlocks: TrainingPlanBlock[] = [];
  tpl.blockKeys.forEach((bk, idx) => {
    const libBlock = LIBRARY_BLOCK_BY_KEY.get(bk);
    if (!libBlock) return;
    planBlocks.push(
      libraryBlockToPlanBlock(libBlock, `${idPrefix}-${idx}`, {
        sourceBlockId: options?.blockIdByCatalogKey?.get(bk) ?? null,
        drillIdByCatalogKey: options?.drillIdByCatalogKey,
      })
    );
  });
  return planBlocks;
}

export function libraryTemplateToDefaults(
  tpl: LibraryTemplate,
  scope: TrainingScope,
  titleOverride?: string
): Omit<CreateTrainingPlanInput, "blocks" | "phases"> {
  return {
    title: titleOverride ?? tpl.title,
    focus: tpl.focus,
    eventId: null,
    sourceTemplateId: null,
    catalogKey: tpl.catalogKey,
    isTemplate: true,
    scope,
    status: "PLANNED",
    tags: [...tpl.tags],
    intensity: tpl.intensity,
    hallSpace: tpl.hallSpace,
    targetDurationMinutes: tpl.targetDurationMinutes,
    isSharedWithTeam: false,
    teamNotice: tpl.teamNotice,
    coachPrepNotes: tpl.coachPrepNotes,
    sessionRating: null,
  };
}
