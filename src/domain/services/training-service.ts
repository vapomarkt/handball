import { EventRepository } from "../adapters/event-repositories";
import { TrainingRepository } from "../adapters/m3-repositories";
import { TeamRepository } from "../adapters/repositories";
import { DomainError } from "../errors";
import {
  canManageTacticsAndTraining,
  canViewTeam,
  isTeamCoachingStaff,
  ViewerContext,
} from "../policies/rbac";
import {
  ApplyTrainingPlanSchema,
  CarryOverNoteDTO,
  CreateDrillSchema,
  CreateTrainingBlockSchema,
  CreateTrainingPlanSchema,
  CreateTrainingSessionNoteSchema,
  DrillDTO,
  ImportStarterPackSchema,
  SaveAsTemplateSchema,
  StarterPackImportResultDTO,
  TrainingBlockDTO,
  TrainingPlanBlock,
  TrainingPlanDTO,
  TrainingScope,
  TrainingSessionNoteDTO,
  UpdateDrillSchema,
  UpdateTrainingBlockSchema,
  UpdateTrainingPlanSchema,
  UpdateTrainingSessionNoteSchema,
} from "../schemas/training";
import {
  collectPlanTags,
  createExerciseItemFromDrill,
  createPlanBlockFromLibraryBlock,
  flattenBlocksToPhases,
  normalizePlanBlocks,
  projectTrainingPlanForViewer,
} from "./training-helpers";
import {
  buildStarterDrillInput,
  buildStarterTemplateDefaults,
  HANDBALL_STARTER_PACK,
} from "./training-presets";

function cloneBlocksWithFreshIds(
  blocks: readonly TrainingPlanBlock[],
  seed: string
): TrainingPlanBlock[] {
  return blocks.map((block, bIdx) => ({
    ...block,
    id: `blk-${seed}-${bIdx}`,
    exercises: block.exercises.map((ex, eIdx) => ({
      ...ex,
      id: `ex-${seed}-${bIdx}-${eIdx}`,
      tags: [...(ex.tags ?? [])],
    })),
  }));
}

function computeEventDurationMinutes(
  startAt: Date,
  endAt: Date | null
): number | null {
  if (!endAt) return null;
  const diffMin = Math.round((endAt.getTime() - startAt.getTime()) / 60_000);
  if (!Number.isFinite(diffMin) || diffMin < 15 || diffMin > 240) {
    return null;
  }
  return diffMin;
}

export class TrainingService {
  constructor(
    private readonly teams: TeamRepository,
    private readonly training: TrainingRepository,
    private readonly events?: EventRepository
  ) {}

  private canEditPlan(viewer: ViewerContext, plan: TrainingPlanDTO): boolean {
    return isTeamCoachingStaff(viewer, plan.teamId, plan.clubId);
  }

  private annotatePlanAccess(
    viewer: ViewerContext,
    plan: TrainingPlanDTO,
    coachingStaff: boolean
  ): TrainingPlanDTO | null {
    const projected = projectTrainingPlanForViewer(plan, coachingStaff);
    if (!projected) return null;
    return {
      ...projected,
      canEdit: coachingStaff && this.canEditPlan(viewer, plan),
    };
  }

  // ==========================================================================
  // Ebene 1: Einzelne Übungen (Drills)
  // ==========================================================================

  async listDrills(viewer: ViewerContext, teamId: string): Promise<DrillDTO[]> {
    const team = await this.teams.findById(teamId);
    if (!team) throw DomainError.notFound("Mannschaft nicht gefunden.");
    if (!canViewTeam(viewer, team.id, team.clubId)) {
      throw DomainError.forbidden("Kein Zugriff auf die Übungsbibliothek.");
    }
    return this.training.listDrills(team.clubId, team.id);
  }

  async createDrill(
    viewer: ViewerContext,
    teamId: string,
    rawInput: unknown
  ): Promise<DrillDTO> {
    const team = await this.teams.findById(teamId);
    if (!team) throw DomainError.notFound("Mannschaft nicht gefunden.");
    if (!canManageTacticsAndTraining(viewer, team.id, team.clubId)) {
      throw DomainError.forbidden(
        "Nur Trainer, Co-Trainer oder Vereins-Admins dürfen Übungen anlegen."
      );
    }

    const parsed = CreateDrillSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw DomainError.validation(
        "Ungültige Übungsdaten.",
        parsed.error.flatten().fieldErrors
      );
    }

    const scope: TrainingScope = parsed.data.scope ?? parsed.data.teamScope;
    return this.training.createDrill(
      team.clubId,
      scope === "TEAM" ? team.id : null,
      viewer.userId,
      parsed.data
    );
  }

  async updateDrill(
    viewer: ViewerContext,
    teamId: string,
    drillId: string,
    rawInput: unknown
  ): Promise<DrillDTO> {
    const team = await this.teams.findById(teamId);
    if (!team) throw DomainError.notFound("Mannschaft nicht gefunden.");
    if (!canManageTacticsAndTraining(viewer, team.id, team.clubId)) {
      throw DomainError.forbidden("Keine Berechtigung zum Bearbeiten.");
    }

    const drill = await this.training.findDrillById(drillId);
    if (
      !drill ||
      drill.clubId !== team.clubId ||
      (drill.teamId !== null && drill.teamId !== team.id)
    ) {
      throw DomainError.notFound("Übung nicht gefunden.");
    }

    const parsed = UpdateDrillSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw DomainError.validation(
        "Ungültige Übungsdaten.",
        parsed.error.flatten().fieldErrors
      );
    }

    const nextScope = parsed.data.scope ?? parsed.data.teamScope;
    const nextTeamId =
      nextScope === undefined
        ? undefined
        : nextScope === "TEAM"
          ? team.id
          : null;

    return this.training.updateDrill(
      drillId,
      nextTeamId,
      viewer.userId,
      parsed.data
    );
  }

  async deleteDrill(
    viewer: ViewerContext,
    teamId: string,
    drillId: string
  ): Promise<void> {
    const team = await this.teams.findById(teamId);
    if (!team) throw DomainError.notFound("Mannschaft nicht gefunden.");
    if (!canManageTacticsAndTraining(viewer, team.id, team.clubId)) {
      throw DomainError.forbidden("Keine Berechtigung zum Löschen.");
    }
    const drill = await this.training.findDrillById(drillId);
    if (
      !drill ||
      drill.clubId !== team.clubId ||
      (drill.teamId !== null && drill.teamId !== team.id)
    ) {
      throw DomainError.notFound("Übung nicht gefunden.");
    }
    await this.training.deleteDrill(drillId);
  }

  // ==========================================================================
  // Ebene 2: Wiederverwendbare Übungsblöcke (TrainingBlocks)
  // ==========================================================================

  async listBlocks(
    viewer: ViewerContext,
    teamId: string
  ): Promise<TrainingBlockDTO[]> {
    const team = await this.teams.findById(teamId);
    if (!team) throw DomainError.notFound("Mannschaft nicht gefunden.");
    if (!canManageTacticsAndTraining(viewer, team.id, team.clubId)) {
      throw DomainError.forbidden("Kein Zugriff auf die Übungsblöcke.");
    }
    return this.training.listBlocks(team.clubId, team.id);
  }

  async createBlock(
    viewer: ViewerContext,
    teamId: string,
    rawInput: unknown
  ): Promise<TrainingBlockDTO> {
    const team = await this.teams.findById(teamId);
    if (!team) throw DomainError.notFound("Mannschaft nicht gefunden.");
    if (!canManageTacticsAndTraining(viewer, team.id, team.clubId)) {
      throw DomainError.forbidden(
        "Nur Trainer, Co-Trainer oder Vereins-Admins dürfen Übungsblöcke anlegen."
      );
    }

    const parsed = CreateTrainingBlockSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw DomainError.validation(
        "Ungültige Blockdaten.",
        parsed.error.flatten().fieldErrors
      );
    }

    const scope: TrainingScope = parsed.data.scope ?? parsed.data.teamScope;
    return this.training.createBlock(
      team.clubId,
      scope === "TEAM" ? team.id : null,
      viewer.userId,
      parsed.data
    );
  }

  async updateBlock(
    viewer: ViewerContext,
    teamId: string,
    blockId: string,
    rawInput: unknown
  ): Promise<TrainingBlockDTO> {
    const team = await this.teams.findById(teamId);
    if (!team) throw DomainError.notFound("Mannschaft nicht gefunden.");
    if (!canManageTacticsAndTraining(viewer, team.id, team.clubId)) {
      throw DomainError.forbidden("Keine Berechtigung zum Bearbeiten.");
    }

    const block = await this.training.findBlockById(blockId);
    if (
      !block ||
      block.clubId !== team.clubId ||
      (block.teamId !== null && block.teamId !== team.id)
    ) {
      throw DomainError.notFound("Übungsblock nicht gefunden.");
    }

    const parsed = UpdateTrainingBlockSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw DomainError.validation(
        "Ungültige Blockdaten.",
        parsed.error.flatten().fieldErrors
      );
    }

    const nextScope = parsed.data.scope ?? parsed.data.teamScope;
    const nextTeamId =
      nextScope === undefined
        ? undefined
        : nextScope === "TEAM"
          ? team.id
          : null;

    return this.training.updateBlock(
      blockId,
      nextTeamId,
      viewer.userId,
      parsed.data
    );
  }

  async deleteBlock(
    viewer: ViewerContext,
    teamId: string,
    blockId: string
  ): Promise<void> {
    const team = await this.teams.findById(teamId);
    if (!team) throw DomainError.notFound("Mannschaft nicht gefunden.");
    if (!canManageTacticsAndTraining(viewer, team.id, team.clubId)) {
      throw DomainError.forbidden("Keine Berechtigung zum Löschen.");
    }

    const block = await this.training.findBlockById(blockId);
    if (
      !block ||
      block.clubId !== team.clubId ||
      (block.teamId !== null && block.teamId !== team.id)
    ) {
      throw DomainError.notFound("Übungsblock nicht gefunden.");
    }

    await this.training.deleteBlock(blockId);
  }

  // ==========================================================================
  // Ebene 3: Trainingsvorlagen & konkrete Einheiten am Termin (TrainingPlans)
  // ==========================================================================

  async listTrainingPlans(
    viewer: ViewerContext,
    teamId: string,
    mode: "all" | "templates" | "sessions" = "all"
  ): Promise<TrainingPlanDTO[]> {
    const team = await this.teams.findById(teamId);
    if (!team) throw DomainError.notFound("Mannschaft nicht gefunden.");
    if (!canViewTeam(viewer, team.id, team.clubId)) {
      throw DomainError.forbidden("Kein Zugriff auf die Trainingspläne.");
    }

    const coachingStaff = isTeamCoachingStaff(viewer, team.id, team.clubId);
    const effectiveMode = coachingStaff ? mode : "sessions";

    const rows = await this.training.listTrainingPlansByTeam(
      team.clubId,
      team.id,
      {
        onlyShared: !coachingStaff,
        includeClubTemplates: coachingStaff,
        mode: effectiveMode,
      }
    );

    return rows
      .map((plan) => this.annotatePlanAccess(viewer, plan, coachingStaff))
      .filter((p): p is TrainingPlanDTO => p !== null);
  }

  async getTrainingPlan(
    viewer: ViewerContext,
    teamId: string,
    planId: string
  ): Promise<TrainingPlanDTO> {
    const team = await this.teams.findById(teamId);
    if (!team) throw DomainError.notFound("Mannschaft nicht gefunden.");
    if (!canViewTeam(viewer, team.id, team.clubId)) {
      throw DomainError.forbidden("Kein Zugriff auf diesen Trainingsplan.");
    }

    const plan = await this.training.findTrainingPlanById(planId);
    if (
      !plan ||
      plan.clubId !== team.clubId ||
      (plan.teamId !== team.id &&
        !(plan.isTemplate && plan.scope === "CLUB"))
    ) {
      throw DomainError.notFound("Trainingsplan nicht gefunden.");
    }

    const coachingStaff = isTeamCoachingStaff(viewer, team.id, team.clubId);
    const projected = this.annotatePlanAccess(viewer, plan, coachingStaff);
    if (!projected) {
      throw DomainError.notFound("Trainingsplan nicht gefunden.");
    }
    return projected;
  }

  async getEventTrainingPlan(
    viewer: ViewerContext,
    teamId: string,
    eventId: string
  ): Promise<{
    plan: TrainingPlanDTO | null;
    carryOverNotes: CarryOverNoteDTO[];
  }> {
    const team = await this.teams.findById(teamId);
    if (!team) throw DomainError.notFound("Mannschaft nicht gefunden.");
    if (!canViewTeam(viewer, team.id, team.clubId)) {
      throw DomainError.forbidden("Kein Zugriff auf diesen Termin.");
    }

    if (this.events) {
      const ev = await this.events.findById(eventId);
      if (!ev || ev.teamId !== team.id) {
        throw DomainError.notFound("Termin nicht gefunden.");
      }
    }

    const coachingStaff = isTeamCoachingStaff(viewer, team.id, team.clubId);
    const plan = await this.training.findTrainingPlanByEventId(eventId);
    const projected =
      plan && plan.teamId === team.id
        ? this.annotatePlanAccess(viewer, plan, coachingStaff)
        : null;

    const carryOverNotes = coachingStaff
      ? await this.training.listCarryOverNotesByTeam(team.id, {
          excludePlanId: projected?.id,
          limit: 6,
        })
      : [];

    return { plan: projected, carryOverNotes };
  }

  async createTrainingPlan(
    viewer: ViewerContext,
    teamId: string,
    rawInput: unknown
  ): Promise<TrainingPlanDTO> {
    const team = await this.teams.findById(teamId);
    if (!team) throw DomainError.notFound("Mannschaft nicht gefunden.");
    if (!canManageTacticsAndTraining(viewer, team.id, team.clubId)) {
      throw DomainError.forbidden(
        "Nur Trainer, Co-Trainer oder Vereins-Admins dürfen Trainingspläne anlegen."
      );
    }

    const parsed = CreateTrainingPlanSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw DomainError.validation(
        "Ungültige Trainingsplandaten.",
        parsed.error.flatten().fieldErrors
      );
    }

    const data = parsed.data;
    const eventId = data.eventId ?? null;
    let targetDurationMinutes = data.targetDurationMinutes;

    if (eventId) {
      if (this.events) {
        const ev = await this.events.findById(eventId);
        if (!ev || ev.teamId !== team.id) {
          throw DomainError.notFound("Trainingstermin nicht gefunden.");
        }
        if (ev.type !== "TRAINING") {
          throw DomainError.validation(
            "Trainingsprogramme können nur Trainingsterminen zugeordnet werden."
          );
        }
      }
      const existing = await this.training.findTrainingPlanByEventId(eventId);
      if (existing) {
        throw DomainError.conflict(
          "Für diesen Trainingstermin existiert bereits ein Trainingsprogramm."
        );
      }
    }

    const isTemplate = eventId ? false : (data.isTemplate ?? true);
    const scope: TrainingScope = isTemplate ? data.scope : "TEAM";
    const blocks = normalizePlanBlocks(data.blocks, data.phases);
    const phases = flattenBlocksToPhases(blocks);
    const tags = collectPlanTags(blocks, data.tags);
    const isSharedWithTeam = isTemplate ? false : data.isSharedWithTeam;
    const status = isTemplate ? "PLANNED" : data.status;

    if (!targetDurationMinutes || targetDurationMinutes < 15) {
      targetDurationMinutes = 90;
    }

    const created = await this.training.createTrainingPlan({
      clubId: team.clubId,
      teamId: team.id,
      createdByUserId: viewer.userId,
      updatedByUserId: viewer.userId,
      updatedByName: viewer.name,
      eventId,
      sourceTemplateId: data.sourceTemplateId ?? null,
      isTemplate,
      scope,
      status,
      title: data.title,
      focus: data.focus ?? null,
      tags,
      intensity: data.intensity,
      hallSpace: data.hallSpace ?? null,
      targetDurationMinutes,
      blocks,
      phases,
      isSharedWithTeam,
      sharedAt: isSharedWithTeam ? new Date() : null,
      teamNotice: data.teamNotice ?? null,
      coachPrepNotes: data.coachPrepNotes ?? null,
      completedAt: status === "COMPLETED" ? new Date() : null,
      sessionRating: isTemplate ? null : (data.sessionRating ?? null),
    });

    return { ...created, canEdit: true };
  }

  async updateTrainingPlan(
    viewer: ViewerContext,
    teamId: string,
    planId: string,
    rawInput: unknown
  ): Promise<TrainingPlanDTO> {
    const team = await this.teams.findById(teamId);
    if (!team) throw DomainError.notFound("Mannschaft nicht gefunden.");
    const plan = await this.training.findTrainingPlanById(planId);
    if (!plan || plan.clubId !== team.clubId) {
      throw DomainError.notFound("Trainingsplan nicht gefunden.");
    }
    if (
      plan.teamId !== team.id &&
      !(plan.isTemplate && plan.scope === "CLUB")
    ) {
      throw DomainError.notFound("Trainingsplan nicht gefunden.");
    }
    if (!this.canEditPlan(viewer, plan)) {
      throw DomainError.forbidden(
        "Nur das Trainer-Team der erstellenden Mannschaft oder ein Vereins-Admin darf diesen Plan bearbeiten."
      );
    }

    const parsed = UpdateTrainingPlanSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw DomainError.validation(
        "Ungültige Trainingsplandaten.",
        parsed.error.flatten().fieldErrors
      );
    }

    const data = parsed.data;
    const nextBlocks =
      data.blocks !== undefined || data.phases !== undefined
        ? normalizePlanBlocks(data.blocks, data.phases)
        : undefined;
    const nextPhases = nextBlocks ? flattenBlocksToPhases(nextBlocks) : undefined;
    const nextTags =
      data.tags !== undefined
        ? collectPlanTags(nextBlocks ?? plan.blocks, data.tags)
        : nextBlocks
          ? collectPlanTags(nextBlocks, plan.tags)
          : undefined;

    const nextShared =
      data.isSharedWithTeam !== undefined
        ? plan.isTemplate
          ? false
          : data.isSharedWithTeam
        : undefined;

    const nextSharedAt =
      nextShared === undefined
        ? undefined
        : nextShared
          ? plan.sharedAt
            ? new Date(plan.sharedAt)
            : new Date()
          : null;

    const nextCompletedAt =
      data.status === undefined
        ? undefined
        : data.status === "COMPLETED"
          ? plan.completedAt
            ? new Date(plan.completedAt)
            : new Date()
          : null;

    const updated = await this.training.updateTrainingPlan(planId, {
      updatedByUserId: viewer.userId,
      updatedByName: viewer.name,
      ...(data.title !== undefined ? { title: data.title } : {}),
      ...(data.focus !== undefined ? { focus: data.focus } : {}),
      ...(data.scope !== undefined && plan.isTemplate
        ? { scope: data.scope }
        : {}),
      ...(data.status !== undefined && !plan.isTemplate
        ? { status: data.status, completedAt: nextCompletedAt }
        : {}),
      ...(nextTags !== undefined ? { tags: nextTags } : {}),
      ...(data.intensity !== undefined ? { intensity: data.intensity } : {}),
      ...(data.hallSpace !== undefined ? { hallSpace: data.hallSpace } : {}),
      ...(data.targetDurationMinutes !== undefined
        ? { targetDurationMinutes: data.targetDurationMinutes }
        : {}),
      ...(nextBlocks !== undefined
        ? { blocks: nextBlocks, phases: nextPhases }
        : {}),
      ...(nextShared !== undefined
        ? { isSharedWithTeam: nextShared, sharedAt: nextSharedAt }
        : {}),
      ...(data.teamNotice !== undefined ? { teamNotice: data.teamNotice } : {}),
      ...(data.coachPrepNotes !== undefined
        ? { coachPrepNotes: data.coachPrepNotes }
        : {}),
      ...(data.sessionRating !== undefined && !plan.isTemplate
        ? { sessionRating: data.sessionRating }
        : {}),
    });

    return { ...updated, canEdit: true };
  }

  async deleteTrainingPlan(
    viewer: ViewerContext,
    teamId: string,
    planId: string
  ): Promise<void> {
    const team = await this.teams.findById(teamId);
    if (!team) throw DomainError.notFound("Mannschaft nicht gefunden.");
    const plan = await this.training.findTrainingPlanById(planId);
    if (!plan || plan.clubId !== team.clubId) {
      throw DomainError.notFound("Trainingsplan nicht gefunden.");
    }
    if (
      plan.teamId !== team.id &&
      !(plan.isTemplate && plan.scope === "CLUB")
    ) {
      throw DomainError.notFound("Trainingsplan nicht gefunden.");
    }
    if (!this.canEditPlan(viewer, plan)) {
      throw DomainError.forbidden("Keine Berechtigung zum Löschen.");
    }
    await this.training.deleteTrainingPlan(planId);
  }

  /**
   * Wendet eine Trainingsvorlage oder ein bestehendes Training als unabhängigen
   * Snapshot auf einen konkreten Trainingstermin an.
   */
  async applyPlanToEvent(
    viewer: ViewerContext,
    teamId: string,
    sourcePlanId: string,
    rawInput: unknown
  ): Promise<TrainingPlanDTO> {
    const team = await this.teams.findById(teamId);
    if (!team) throw DomainError.notFound("Mannschaft nicht gefunden.");
    if (!canManageTacticsAndTraining(viewer, team.id, team.clubId)) {
      throw DomainError.forbidden(
        "Nur Trainer, Co-Trainer oder Vereins-Admins dürfen Trainingsprogramme zuweisen."
      );
    }

    const parsed = ApplyTrainingPlanSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw DomainError.validation(
        "Ungültige Zuweisungsdaten.",
        parsed.error.flatten().fieldErrors
      );
    }

    const source = await this.training.findTrainingPlanById(sourcePlanId);
    if (
      !source ||
      source.clubId !== team.clubId ||
      (source.teamId !== team.id &&
        !(source.isTemplate && source.scope === "CLUB"))
    ) {
      throw DomainError.notFound("Quell-Trainingsprogramm nicht gefunden.");
    }

    let eventDuration: number | null = null;
    if (this.events) {
      const ev = await this.events.findById(parsed.data.eventId);
      if (!ev || ev.teamId !== team.id) {
        throw DomainError.notFound("Trainingstermin nicht gefunden.");
      }
      if (ev.type !== "TRAINING") {
        throw DomainError.validation(
          "Trainingsprogramme können nur auf Termine vom Typ „Training“ angewendet werden."
        );
      }
      eventDuration = computeEventDurationMinutes(ev.startAt, ev.endAt);
    }

    const blocks = cloneBlocksWithFreshIds(source.blocks, `${Date.now()}`);
    const phases = flattenBlocksToPhases(blocks);
    const targetDuration =
      parsed.data.targetDurationMinutes ??
      eventDuration ??
      source.targetDurationMinutes;
    const title = parsed.data.title ?? source.title;
    const tags = collectPlanTags(blocks, source.tags);

    const existing = await this.training.findTrainingPlanByEventId(
      parsed.data.eventId
    );
    if (existing) {
      if (!parsed.data.replaceExisting) {
        throw DomainError.conflict(
          "Für diesen Trainingstermin existiert bereits ein Programm. Bestätige das Ersetzen, um es zu überschreiben."
        );
      }
      // Bestehende Nachbereitungsnotizen bleiben erhalten!
      const replaced = await this.training.updateTrainingPlan(existing.id, {
        updatedByUserId: viewer.userId,
        updatedByName: viewer.name,
        title,
        focus: source.focus,
        tags,
        intensity: source.intensity,
        hallSpace: source.hallSpace,
        targetDurationMinutes: targetDuration,
        blocks,
        phases,
        isSharedWithTeam: parsed.data.isSharedWithTeam,
        sharedAt: parsed.data.isSharedWithTeam ? new Date() : null,
        teamNotice: source.teamNotice,
        coachPrepNotes: source.coachPrepNotes,
      });
      return { ...replaced, canEdit: true };
    }

    const created = await this.training.createTrainingPlan({
      clubId: team.clubId,
      teamId: team.id,
      createdByUserId: viewer.userId,
      updatedByUserId: viewer.userId,
      updatedByName: viewer.name,
      eventId: parsed.data.eventId,
      sourceTemplateId: source.isTemplate
        ? source.id
        : source.sourceTemplateId,
      isTemplate: false,
      scope: "TEAM",
      status: "PLANNED",
      title,
      focus: source.focus,
      tags,
      intensity: source.intensity,
      hallSpace: source.hallSpace,
      targetDurationMinutes: targetDuration,
      blocks,
      phases,
      isSharedWithTeam: parsed.data.isSharedWithTeam,
      sharedAt: parsed.data.isSharedWithTeam ? new Date() : null,
      teamNotice: source.teamNotice,
      coachPrepNotes: source.coachPrepNotes,
      completedAt: null,
      sessionRating: null,
    });

    return { ...created, canEdit: true };
  }

  /**
   * Speichert ein konkretes Training (oder dupliziert eine bestehende Vorlage)
   * als neue wiederverwendbare Trainingsvorlage (Team oder Verein).
   */
  async savePlanAsTemplate(
    viewer: ViewerContext,
    teamId: string,
    sourcePlanId: string,
    rawInput: unknown
  ): Promise<TrainingPlanDTO> {
    const team = await this.teams.findById(teamId);
    if (!team) throw DomainError.notFound("Mannschaft nicht gefunden.");
    if (!canManageTacticsAndTraining(viewer, team.id, team.clubId)) {
      throw DomainError.forbidden(
        "Nur Trainer, Co-Trainer oder Vereins-Admins dürfen Vorlagen speichern."
      );
    }

    const parsed = SaveAsTemplateSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw DomainError.validation(
        "Ungültige Vorlagendaten.",
        parsed.error.flatten().fieldErrors
      );
    }

    const source = await this.training.findTrainingPlanById(sourcePlanId);
    if (
      !source ||
      source.clubId !== team.clubId ||
      (source.teamId !== team.id &&
        !(source.isTemplate && source.scope === "CLUB"))
    ) {
      throw DomainError.notFound("Trainingsplan nicht gefunden.");
    }

    const blocks = cloneBlocksWithFreshIds(source.blocks, `tpl-${Date.now()}`);
    const phases = flattenBlocksToPhases(blocks);
    const tags = collectPlanTags(blocks, source.tags);

    const template = await this.training.createTrainingPlan({
      clubId: team.clubId,
      teamId: team.id,
      createdByUserId: viewer.userId,
      updatedByUserId: viewer.userId,
      updatedByName: viewer.name,
      eventId: null,
      sourceTemplateId: null,
      isTemplate: true,
      scope: parsed.data.scope,
      status: "PLANNED",
      title: parsed.data.title,
      focus: parsed.data.focus !== undefined ? parsed.data.focus : source.focus,
      tags,
      intensity: source.intensity,
      hallSpace: source.hallSpace,
      targetDurationMinutes: source.targetDurationMinutes,
      blocks,
      phases,
      isSharedWithTeam: false,
      sharedAt: null,
      teamNotice: source.teamNotice,
      coachPrepNotes: source.coachPrepNotes,
      completedAt: null,
      sessionRating: null,
    });

    return { ...template, canEdit: true };
  }

  // ==========================================================================
  // Nachbereitungs-Tagebuch & Besondere Situationen (Strikt Staff-only!)
  // ==========================================================================

  async createSessionNote(
    viewer: ViewerContext,
    teamId: string,
    planId: string,
    rawInput: unknown
  ): Promise<TrainingSessionNoteDTO> {
    const team = await this.teams.findById(teamId);
    if (!team) throw DomainError.notFound("Mannschaft nicht gefunden.");
    if (!canManageTacticsAndTraining(viewer, team.id, team.clubId)) {
      throw DomainError.forbidden(
        "Nur Trainer, Co-Trainer oder Vereins-Admins dürfen Trainings-Anmerkungen erfassen."
      );
    }

    const plan = await this.training.findTrainingPlanById(planId);
    if (!plan || plan.teamId !== team.id || plan.isTemplate) {
      throw DomainError.notFound("Trainingseinheit nicht gefunden.");
    }

    const parsed = CreateTrainingSessionNoteSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw DomainError.validation(
        "Ungültige Anmerkung.",
        parsed.error.flatten().fieldErrors
      );
    }

    return this.training.createSessionNote({
      clubId: team.clubId,
      teamId: team.id,
      trainingPlanId: plan.id,
      authorUserId: viewer.userId,
      authorName: viewer.name,
      data: parsed.data,
    });
  }

  async updateSessionNote(
    viewer: ViewerContext,
    teamId: string,
    planId: string,
    noteId: string,
    rawInput: unknown
  ): Promise<TrainingSessionNoteDTO> {
    const team = await this.teams.findById(teamId);
    if (!team) throw DomainError.notFound("Mannschaft nicht gefunden.");
    if (!canManageTacticsAndTraining(viewer, team.id, team.clubId)) {
      throw DomainError.forbidden("Keine Berechtigung zum Bearbeiten.");
    }

    const note = await this.training.findSessionNoteById(noteId);
    if (!note || note.teamId !== team.id || note.trainingPlanId !== planId) {
      throw DomainError.notFound("Anmerkung nicht gefunden.");
    }

    const parsed = UpdateTrainingSessionNoteSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw DomainError.validation(
        "Ungültige Anmerkungsdaten.",
        parsed.error.flatten().fieldErrors
      );
    }

    return this.training.updateSessionNote(noteId, parsed.data);
  }

  async deleteSessionNote(
    viewer: ViewerContext,
    teamId: string,
    planId: string,
    noteId: string
  ): Promise<void> {
    const team = await this.teams.findById(teamId);
    if (!team) throw DomainError.notFound("Mannschaft nicht gefunden.");
    if (!canManageTacticsAndTraining(viewer, team.id, team.clubId)) {
      throw DomainError.forbidden("Keine Berechtigung zum Löschen.");
    }

    const note = await this.training.findSessionNoteById(noteId);
    if (!note || note.teamId !== team.id || note.trainingPlanId !== planId) {
      throw DomainError.notFound("Anmerkung nicht gefunden.");
    }

    await this.training.deleteSessionNote(noteId);
  }

  async listCarryOverNotes(
    viewer: ViewerContext,
    teamId: string,
    excludePlanId?: string
  ): Promise<CarryOverNoteDTO[]> {
    const team = await this.teams.findById(teamId);
    if (!team) throw DomainError.notFound("Mannschaft nicht gefunden.");
    if (!canManageTacticsAndTraining(viewer, team.id, team.clubId)) {
      throw DomainError.forbidden("Kein Zugriff auf Trainer-Notizen.");
    }
    return this.training.listCarryOverNotesByTeam(team.id, {
      excludePlanId,
      limit: 10,
    });
  }

  // ==========================================================================
  // 1-Klick Handball-Starterpaket (idempotent)
  // ==========================================================================

  async importStarterPack(
    viewer: ViewerContext,
    teamId: string,
    rawInput: unknown = {}
  ): Promise<StarterPackImportResultDTO> {
    const team = await this.teams.findById(teamId);
    if (!team) throw DomainError.notFound("Mannschaft nicht gefunden.");
    if (!canManageTacticsAndTraining(viewer, team.id, team.clubId)) {
      throw DomainError.forbidden(
        "Nur Trainer, Co-Trainer oder Vereins-Admins dürfen das Starterpaket laden."
      );
    }

    const parsed = ImportStarterPackSchema.safeParse(rawInput ?? {});
    if (!parsed.success) {
      throw DomainError.validation(
        "Ungültige Optionen für das Starterpaket.",
        parsed.error.flatten().fieldErrors
      );
    }

    const scope: TrainingScope = parsed.data.scope;
    const scopeTeamId = scope === "TEAM" ? team.id : null;

    // 1. Drills idempotent anlegen
    const existingDrills = await this.training.listDrills(team.clubId, team.id);
    const drillByTitle = new Map<string, DrillDTO>();
    for (const d of existingDrills) {
      drillByTitle.set(d.title.trim().toLowerCase(), d);
    }

    let drillsCreated = 0;
    for (const def of HANDBALL_STARTER_PACK.drills) {
      const key = def.title.trim().toLowerCase();
      if (!drillByTitle.has(key)) {
        const created = await this.training.createDrill(
          team.clubId,
          scopeTeamId,
          viewer.userId,
          buildStarterDrillInput(def, scope)
        );
        drillByTitle.set(key, created);
        drillsCreated += 1;
      }
    }

    // 2. Blocks idempotent anlegen
    const existingBlocks = await this.training.listBlocks(team.clubId, team.id);
    const blockByTitle = new Map<string, TrainingBlockDTO>();
    for (const b of existingBlocks) {
      blockByTitle.set(b.title.trim().toLowerCase(), b);
    }

    let blocksCreated = 0;
    for (const bDef of HANDBALL_STARTER_PACK.blocks) {
      const key = bDef.title.trim().toLowerCase();
      if (!blockByTitle.has(key)) {
        const items = bDef.drillTitles
          .map((ref, idx) => {
            const drill = drillByTitle.get(ref.drillTitle.trim().toLowerCase());
            if (!drill) return null;
            const item = createExerciseItemFromDrill(
              drill,
              `st-${blocksCreated}-${idx}`
            );
            if (ref.durationOverride) item.durationMinutes = ref.durationOverride;
            if (ref.notes) item.notes = ref.notes;
            return item;
          })
          .filter((item): item is NonNullable<typeof item> => item !== null);

        if (items.length > 0) {
          const created = await this.training.createBlock(
            team.clubId,
            scopeTeamId,
            viewer.userId,
            {
              title: bDef.title,
              description: bDef.description ?? null,
              phase: bDef.phase,
              tags: bDef.tags,
              items,
              scope,
              teamScope: scope,
            }
          );
          blockByTitle.set(key, created);
          blocksCreated += 1;
        }
      }
    }

    // 3. Trainingsvorlagen idempotent anlegen
    const existingTemplates = await this.training.listTrainingPlansByTeam(
      team.clubId,
      team.id,
      { onlyShared: false, includeClubTemplates: true, mode: "templates" }
    );
    const templateTitles = new Set(
      existingTemplates.map((t) => t.title.trim().toLowerCase())
    );

    let templatesCreated = 0;
    for (const tDef of HANDBALL_STARTER_PACK.templates) {
      const key = tDef.title.trim().toLowerCase();
      if (!templateTitles.has(key)) {
        const planBlocks = tDef.blockTitles
          .map((bt, idx) => {
            const libBlock = blockByTitle.get(bt.trim().toLowerCase());
            if (!libBlock) return null;
            return createPlanBlockFromLibraryBlock(libBlock, `stpl-${idx}`);
          })
          .filter((b): b is NonNullable<typeof b> => b !== null);

        const defaults = buildStarterTemplateDefaults(tDef, scope);
        const phases = flattenBlocksToPhases(planBlocks);
        await this.training.createTrainingPlan({
          clubId: team.clubId,
          teamId: team.id,
          createdByUserId: viewer.userId,
          updatedByUserId: viewer.userId,
          updatedByName: viewer.name,
          eventId: null,
          sourceTemplateId: null,
          isTemplate: true,
          scope,
          status: "PLANNED",
          title: defaults.title,
          focus: defaults.focus ?? null,
          tags: collectPlanTags(planBlocks, defaults.tags),
          intensity: defaults.intensity,
          hallSpace: defaults.hallSpace ?? null,
          targetDurationMinutes: defaults.targetDurationMinutes,
          blocks: planBlocks,
          phases,
          isSharedWithTeam: false,
          sharedAt: null,
          teamNotice: defaults.teamNotice ?? null,
          coachPrepNotes: defaults.coachPrepNotes ?? null,
          completedAt: null,
          sessionRating: null,
        });
        templatesCreated += 1;
      }
    }

    return { drillsCreated, blocksCreated, templatesCreated };
  }
}
