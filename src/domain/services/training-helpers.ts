import { formatGermanTime, GERMAN_TIME_ZONE } from "../date-time";
import {
  CORE_TRAINING_BALANCE_TAGS,
  DrillDTO,
  TRAINING_PHASE_LABELS,
  TRAINING_PHASE_ORDER,
  TrainingBlockDTO,
  TrainingExerciseItem,
  TrainingExerciseItemSchema,
  TrainingPhaseItem,
  TrainingPhaseItemSchema,
  TrainingPhaseType,
  TrainingPlanBlock,
  TrainingPlanBlockSchema,
  TrainingPlanDTO,
} from "../schemas/training";

/**
 * Konvertiert gespeicherte `blocks` (oder legacy `phases`) in die kanonische
 * Block-Struktur, ohne Bestandsdaten zu verlieren.
 */
export function normalizePlanBlocks(
  rawBlocks: unknown,
  rawLegacyPhases: unknown = []
): TrainingPlanBlock[] {
  if (Array.isArray(rawBlocks) && rawBlocks.length > 0) {
    const parsed: TrainingPlanBlock[] = [];
    for (const candidate of rawBlocks) {
      const res = TrainingPlanBlockSchema.safeParse(candidate);
      if (res.success) {
        parsed.push(res.data);
      }
    }
    if (parsed.length > 0) return parsed;
  }

  if (Array.isArray(rawLegacyPhases) && rawLegacyPhases.length > 0) {
    const legacyItems: TrainingPhaseItem[] = [];
    for (const candidate of rawLegacyPhases) {
      const res = TrainingPhaseItemSchema.safeParse(candidate);
      if (res.success) legacyItems.push(res.data);
    }
    return liftLegacyPhasesToBlocks(legacyItems);
  }

  return [];
}

/**
 * Gruppiert flache Legacy-Phasen-Einträge in saubere Blöcke (aufeinanderfolgende
 * Einträge derselben Phase werden zu einem Block zusammengefasst).
 */
export function liftLegacyPhasesToBlocks(
  phases: readonly TrainingPhaseItem[]
): TrainingPlanBlock[] {
  const blocks: TrainingPlanBlock[] = [];
  for (const ph of phases) {
    const exercise: TrainingExerciseItem = {
      id: ph.id,
      title: ph.title,
      phase: ph.phase,
      durationMinutes: ph.durationMinutes,
      drillId: ph.drillId ?? null,
      equipment: ph.equipment ?? null,
      notes: ph.notes ?? null,
      tags: [],
    };
    const last = blocks[blocks.length - 1];
    if (last && last.phase === ph.phase) {
      last.exercises.push(exercise);
    } else {
      blocks.push({
        id: `blk-${ph.id}`,
        title: TRAINING_PHASE_LABELS[ph.phase],
        phase: ph.phase,
        sourceBlockId: null,
        assignedCoachMemberId: null,
        assignedCoachName: null,
        stationLabel: null,
        coachNotes: null,
        exercises: [exercise],
      });
    }
  }
  return blocks;
}

/**
 * Flacht Blöcke für Abwärtskompatibilität in die Legacy-`phases`-Liste ab.
 */
export function flattenBlocksToPhases(
  blocks: readonly TrainingPlanBlock[]
): TrainingPhaseItem[] {
  const result: TrainingPhaseItem[] = [];
  for (const block of blocks) {
    for (const ex of block.exercises) {
      result.push({
        id: ex.id,
        phase: ex.phase ?? block.phase,
        title: ex.title,
        durationMinutes: ex.durationMinutes,
        drillId: ex.drillId ?? null,
        equipment: ex.equipment ?? null,
        notes: ex.notes ?? null,
      });
    }
  }
  return result;
}

export function parseExerciseItemsJson(raw: unknown): TrainingExerciseItem[] {
  if (!Array.isArray(raw)) return [];
  const items: TrainingExerciseItem[] = [];
  for (const candidate of raw) {
    const res = TrainingExerciseItemSchema.safeParse(candidate);
    if (res.success) items.push(res.data);
  }
  return items;
}

export function computeBlocksTotalMinutes(
  blocks: readonly TrainingPlanBlock[]
): number {
  let total = 0;
  for (const block of blocks) {
    for (const ex of block.exercises) {
      total += ex.durationMinutes;
    }
  }
  return total;
}

export function computeBlockDuration(block: Pick<TrainingPlanBlock, "exercises">): number {
  return block.exercises.reduce((sum, ex) => sum + ex.durationMinutes, 0);
}

/**
 * Zerlegt und dedupliziert alle Materialangaben aus Übungen für eine
 * praxisnahe Hallen-Checkliste (Geräteraum-Check).
 */
export function aggregateEquipmentFromExercises(
  exercises: ReadonlyArray<{ equipment?: string | null }>
): string[] {
  const seen = new Map<string, string>();
  for (const ex of exercises) {
    if (!ex.equipment) continue;
    const parts = ex.equipment
      .split(/[,;\n+]+/)
      .map((s) => s.trim())
      .filter((s) => s.length > 0);
    for (const part of parts) {
      const key = part.toLowerCase();
      if (!seen.has(key)) {
        seen.set(key, part);
      }
    }
  }
  return Array.from(seen.values());
}

export function aggregateTrainingEquipment(
  blocks: readonly TrainingPlanBlock[]
): string[] {
  const allExercises: Array<{ equipment?: string | null }> = [];
  for (const block of blocks) {
    for (const ex of block.exercises) {
      allExercises.push(ex);
    }
  }
  return aggregateEquipmentFromExercises(allExercises);
}

export function collectPlanTags(
  blocks: readonly TrainingPlanBlock[],
  explicitTags: readonly string[] = []
): string[] {
  const seen = new Map<string, string>();
  for (const t of explicitTags) {
    const trimmed = t.trim();
    if (trimmed) seen.set(trimmed.toLowerCase(), trimmed);
  }
  for (const block of blocks) {
    for (const ex of block.exercises) {
      for (const t of ex.tags ?? []) {
        const trimmed = t.trim();
        if (trimmed && !seen.has(trimmed.toLowerCase())) {
          seen.set(trimmed.toLowerCase(), trimmed);
        }
      }
    }
  }
  return Array.from(seen.values()).slice(0, 15);
}

/**
 * Wandelt eine Bibliotheks-Übung in ein bearbeitbares Snapshot-Item für Block/Plan um.
 */
export function createExerciseItemFromDrill(
  drill: DrillDTO,
  idSuffix: string
): TrainingExerciseItem {
  return {
    id: `ex-${idSuffix}`,
    title: drill.title,
    phase: drill.phase,
    durationMinutes: drill.durationMinutes,
    drillId: drill.id,
    catalogKey: drill.catalogKey ?? null,
    courtMode: drill.courtMode ?? null,
    diagramData: drill.diagramData ?? null,
    tacticPlayId: drill.tacticPlayId ?? null,
    tacticPlayTitle: drill.tacticPlayTitle ?? null,
    description: drill.description ?? null,
    coachingPoints: drill.coachingPoints ?? null,
    variations: drill.variations ?? null,
    equipment: drill.equipment ?? null,
    minPlayers: drill.minPlayers ?? null,
    maxPlayers: drill.maxPlayers ?? null,
    hallSpace: drill.hallSpace ?? null,
    intensity: drill.intensity ?? null,
    tags: [...drill.tags],
    referenceUrl: drill.referenceUrl ?? null,
    notes: null,
    coachNotes: null,
  };
}

/**
 * Wandelt einen Bibliotheks-Block in einen bearbeitbaren Snapshot-Block für einen Plan um.
 */
export function createPlanBlockFromLibraryBlock(
  block: TrainingBlockDTO,
  idPrefix: string
): TrainingPlanBlock {
  return {
    id: `blk-${idPrefix}`,
    title: block.title,
    phase: block.phase,
    sourceBlockId: block.id,
    assignedCoachMemberId: null,
    assignedCoachName: null,
    stationLabel: null,
    coachNotes: null,
    exercises: block.items.map((item, idx) => ({
      ...item,
      id: `ex-${idPrefix}-${idx}`,
      tags: [...(item.tags ?? [])],
    })),
  };
}

// ============================================================================
// Live-Zeitplan mit echten Hallen-Uhrzeiten
// ============================================================================

export interface ScheduledExerciseSlot {
  exercise: TrainingExerciseItem;
  offsetStartMin: number;
  offsetEndMin: number;
  clockRange: string | null;
}

export interface ScheduledBlockSlot {
  block: TrainingPlanBlock;
  durationMinutes: number;
  offsetStartMin: number;
  offsetEndMin: number;
  clockRange: string | null;
  exercises: ScheduledExerciseSlot[];
}

export function computeTrainingSchedule(
  blocks: readonly TrainingPlanBlock[],
  eventStartAtIso?: string | null,
  timeZone: string = GERMAN_TIME_ZONE
): ScheduledBlockSlot[] {
  const baseDate = eventStartAtIso ? new Date(eventStartAtIso) : null;
  const hasValidStart = baseDate !== null && !Number.isNaN(baseDate.getTime());

  const formatRange = (startMin: number, endMin: number): string | null => {
    if (!hasValidStart || !baseDate) return null;
    const s = new Date(baseDate.getTime() + startMin * 60_000);
    const e = new Date(baseDate.getTime() + endMin * 60_000);
    return `${formatGermanTime(s, { timeZone })}–${formatGermanTime(e, { timeZone })}`;
  };

  let cursor = 0;
  const result: ScheduledBlockSlot[] = [];

  for (const block of blocks) {
    const blockStart = cursor;
    const scheduledExercises: ScheduledExerciseSlot[] = [];

    for (const ex of block.exercises) {
      const exStart = cursor;
      const exEnd = cursor + ex.durationMinutes;
      scheduledExercises.push({
        exercise: ex,
        offsetStartMin: exStart,
        offsetEndMin: exEnd,
        clockRange: formatRange(exStart, exEnd),
      });
      cursor = exEnd;
    }

    const blockEnd = cursor;
    result.push({
      block,
      durationMinutes: blockEnd - blockStart,
      offsetStartMin: blockStart,
      offsetEndMin: blockEnd,
      clockRange:
        blockEnd > blockStart ? formatRange(blockStart, blockEnd) : null,
      exercises: scheduledExercises,
    });
  }

  return result;
}

// ============================================================================
// Spielerzahl-Abgleich gegen aktuelle RSVP-Zusagen
// ============================================================================

export interface PlayerCountWarning {
  exerciseId: string;
  exerciseTitle: string;
  minPlayers: number;
  acceptedPlayers: number;
}

export function evaluatePlayerCountFit(
  blocks: readonly TrainingPlanBlock[],
  acceptedPlayers: number
): PlayerCountWarning[] {
  if (acceptedPlayers <= 0) return [];
  const warnings: PlayerCountWarning[] = [];
  for (const block of blocks) {
    for (const ex of block.exercises) {
      if (ex.minPlayers != null && ex.minPlayers > acceptedPlayers) {
        warnings.push({
          exerciseId: ex.id,
          exerciseTitle: ex.title,
          minPlayers: ex.minPlayers,
          acceptedPlayers,
        });
      }
    }
  }
  return warnings;
}

// ============================================================================
// Serverseitige Privacy-Projektion (Team vs. Trainer-Team)
// ============================================================================

/**
 * Strikt serverseitige Projektion eines Trainingsplans:
 * - Nicht-Trainer sehen NICHTS, wenn `isSharedWithTeam === false`.
 * - Bei `isSharedWithTeam === true` werden alle internen Trainer-Absprachen,
 *   Coaching-Punkte, Variationen, Bewertungen und Nachbereitungsnotizen entfernt.
 */
export function projectTrainingPlanForViewer(
  plan: TrainingPlanDTO,
  isCoachingStaff: boolean
): TrainingPlanDTO | null {
  if (isCoachingStaff) {
    return plan;
  }
  if (!plan.isSharedWithTeam || plan.isTemplate) {
    return null;
  }

  const sanitizedBlocks: TrainingPlanBlock[] = plan.blocks.map((block) => ({
    id: block.id,
    title: block.title,
    phase: block.phase,
    sourceBlockId: null,
    assignedCoachMemberId: null,
    assignedCoachName: null,
    stationLabel: block.stationLabel ?? null,
    coachNotes: null,
    exercises: block.exercises.map((ex) => ({
      id: ex.id,
      title: ex.title,
      phase: ex.phase,
      durationMinutes: ex.durationMinutes,
      drillId: ex.drillId ?? null,
      catalogKey: ex.catalogKey ?? null,
      courtMode: ex.courtMode ?? null,
      diagramData: ex.diagramData ?? null,
      tacticPlayId: ex.tacticPlayId ?? null,
      tacticPlayTitle: ex.tacticPlayTitle ?? null,
      description: ex.description ?? null,
      coachingPoints: null,
      variations: null,
      equipment: ex.equipment ?? null,
      minPlayers: null,
      maxPlayers: null,
      hallSpace: ex.hallSpace ?? null,
      intensity: ex.intensity ?? null,
      tags: [...(ex.tags ?? [])],
      referenceUrl: ex.referenceUrl ?? null,
      notes: ex.notes ?? null,
      coachNotes: null,
    })),
  }));

  return {
    ...plan,
    canEdit: false,
    blocks: sanitizedBlocks,
    phases: flattenBlocksToPhases(sanitizedBlocks),
    coachPrepNotes: null,
    updatedByName: null,
    sessionRating: null,
    sessionNotes: [],
  };
}

// ============================================================================
// Themen-Rückblick / 6-Wochen-Trainings-Balance
// ============================================================================

export interface PhaseBalanceEntry {
  phase: TrainingPhaseType;
  minutes: number;
  percentage: number;
}

export interface TagFrequencyEntry {
  tag: string;
  count: number;
  lastTrainedAt: string | null;
}

export interface TrainingBalanceSummary {
  windowDays: number;
  sessionsAnalyzed: number;
  completedSessions: number;
  totalMinutes: number;
  averageMinutes: number;
  phaseDistribution: PhaseBalanceEntry[];
  topTags: TagFrequencyEntry[];
  neglectedCoreTags: string[];
}

export function computeTrainingBalance(
  plans: readonly TrainingPlanDTO[],
  now: Date = new Date(),
  windowDays = 42
): TrainingBalanceSummary {
  const cutoffMs = now.getTime() - windowDays * 24 * 60 * 60 * 1000;
  const endMs = now.getTime() + 7 * 24 * 60 * 60 * 1000; // inkl. aktuelle Trainingswoche

  const relevant = plans.filter((p) => {
    if (p.isTemplate || !p.eventId) return false;
    if (p.event?.isCancelled) return false;
    const refIso = p.event?.startAt ?? p.updatedAt;
    const ts = new Date(refIso).getTime();
    if (Number.isNaN(ts)) return false;
    return ts >= cutoffMs && ts <= endMs;
  });

  const phaseMinutes: Record<TrainingPhaseType, number> = {
    WARMUP: 0,
    TECHNIQUE: 0,
    TACTICS: 0,
    GAME_FORM: 0,
    COOLDOWN: 0,
  };

  let totalMinutes = 0;
  let completedSessions = 0;
  const tagStats = new Map<string, { label: string; count: number; lastAt: string | null }>();

  for (const plan of relevant) {
    if (plan.status === "COMPLETED") completedSessions += 1;
    const refIso = plan.event?.startAt ?? plan.updatedAt;

    for (const block of plan.blocks) {
      for (const ex of block.exercises) {
        const phase = ex.phase ?? block.phase;
        phaseMinutes[phase] += ex.durationMinutes;
        totalMinutes += ex.durationMinutes;
      }
    }

    const planTags = collectPlanTags(plan.blocks, plan.tags);
    for (const tag of planTags) {
      const key = tag.toLowerCase();
      const existing = tagStats.get(key);
      if (existing) {
        existing.count += 1;
        if (!existing.lastAt || refIso > existing.lastAt) {
          existing.lastAt = refIso;
        }
      } else {
        tagStats.set(key, { label: tag, count: 1, lastAt: refIso });
      }
    }
  }

  const phaseDistribution: PhaseBalanceEntry[] = TRAINING_PHASE_ORDER.map(
    (phase) => ({
      phase,
      minutes: phaseMinutes[phase],
      percentage:
        totalMinutes > 0
          ? Math.round((phaseMinutes[phase] / totalMinutes) * 100)
          : 0,
    })
  );

  const topTags: TagFrequencyEntry[] = Array.from(tagStats.values())
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, "de"))
    .slice(0, 8)
    .map((entry) => ({
      tag: entry.label,
      count: entry.count,
      lastTrainedAt: entry.lastAt,
    }));

  const trainedTagKeys = new Set(tagStats.keys());
  const neglectedCoreTags =
    relevant.length > 0
      ? CORE_TRAINING_BALANCE_TAGS.filter(
          (core) => !trainedTagKeys.has(core.toLowerCase())
        ).slice(0, 4)
      : [];

  return {
    windowDays,
    sessionsAnalyzed: relevant.length,
    completedSessions,
    totalMinutes,
    averageMinutes:
      relevant.length > 0 ? Math.round(totalMinutes / relevant.length) : 0,
    phaseDistribution,
    topTags,
    neglectedCoreTags,
  };
}
