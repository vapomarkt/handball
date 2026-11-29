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
  LIBRARY_BLOCK_BY_KEY,
  LIBRARY_DRILL_BY_KEY,
  LIBRARY_PACK_BY_ID,
  LIBRARY_TEMPLATE_BY_KEY,
  libraryDrillToCreateInput,
  libraryTemplateToDefaults,
  resolveLibraryBlockItems,
  resolveLibraryTemplateBlocks,
} from "../data/handball-library";
import {
  AdoptLibraryItemSchema,
  type AdoptLibraryResultDTO,
  type TrainingLibraryAdoptedStatusDTO,
} from "../schemas/training-library";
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
  flattenBlocksToPhases,
  normalizePlanBlocks,
  projectTrainingPlanForViewer,
} from "./training-helpers";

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
      catalogKey: data.catalogKey ?? null,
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
  // Kuratierte Handball-Praxisbibliothek (Status & 1-Klick-Übernahme)
  // ==========================================================================

  async getLibraryStatus(
    viewer: ViewerContext,
    teamId: string
  ): Promise<TrainingLibraryAdoptedStatusDTO> {
    const team = await this.teams.findById(teamId);
    if (!team) throw DomainError.notFound("Mannschaft nicht gefunden.");
    if (!canManageTacticsAndTraining(viewer, team.id, team.clubId)) {
      throw DomainError.forbidden(
        "Nur Trainer, Co-Trainer oder Vereins-Admins haben Zugriff auf die Praxis-Bibliothek."
      );
    }

    const [drills, blocks, templates] = await Promise.all([
      this.training.listDrills(team.clubId, team.id),
      this.training.listBlocks(team.clubId, team.id),
      this.training.listTrainingPlansByTeam(team.clubId, team.id, {
        onlyShared: false,
        includeClubTemplates: true,
        mode: "templates",
      }),
    ]);

    const drillKeys = new Set<string>();
    for (const d of drills) {
      if (d.catalogKey) drillKeys.add(d.catalogKey);
    }
    const blockKeys = new Set<string>();
    for (const b of blocks) {
      if (b.catalogKey) blockKeys.add(b.catalogKey);
    }
    const templateKeys = new Set<string>();
    for (const t of templates) {
      if (t.catalogKey) templateKeys.add(t.catalogKey);
    }

    return {
      drills: Array.from(drillKeys),
      blocks: Array.from(blockKeys),
      templates: Array.from(templateKeys),
    };
  }

  async adoptLibraryItem(
    viewer: ViewerContext,
    teamId: string,
    rawInput: unknown
  ): Promise<AdoptLibraryResultDTO> {
    const team = await this.teams.findById(teamId);
    if (!team) throw DomainError.notFound("Mannschaft nicht gefunden.");
    if (!canManageTacticsAndTraining(viewer, team.id, team.clubId)) {
      throw DomainError.forbidden(
        "Nur Trainer, Co-Trainer oder Vereins-Admins dürfen Inhalte aus der Praxis-Bibliothek übernehmen."
      );
    }

    const parsed = AdoptLibraryItemSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw DomainError.validation(
        "Ungültige Bibliotheks-Anfrage.",
        parsed.error.flatten().fieldErrors
      );
    }

    const input = parsed.data;
    const scope: TrainingScope = input.scope;
    const scopeTeamId = scope === "TEAM" ? team.id : null;

    if (input.kind === "drill") {
      const libDrill = LIBRARY_DRILL_BY_KEY.get(input.catalogKey);
      if (!libDrill) {
        throw DomainError.notFound("Übung in der Praxis-Bibliothek nicht gefunden.");
      }

      const existing = await this.training.listDrills(team.clubId, team.id);
      const match = existing.find(
        (d) =>
          d.catalogKey === libDrill.catalogKey ||
          d.title.trim().toLowerCase() === libDrill.title.trim().toLowerCase()
      );
      if (match && !input.forceCopy) {
        return {
          kind: "drill",
          alreadyExisted: true,
          drillsCreated: 0,
          blocksCreated: 0,
          templatesCreated: 0,
          createdId: match.id,
          scope,
        };
      }

      const titleOverride =
        match && input.forceCopy
          ? `${libDrill.title} (Kopie)`.slice(0, 120)
          : undefined;
      const created = await this.training.createDrill(
        team.clubId,
        scopeTeamId,
        viewer.userId,
        libraryDrillToCreateInput(libDrill, scope, titleOverride)
      );

      return {
        kind: "drill",
        alreadyExisted: false,
        drillsCreated: 1,
        blocksCreated: 0,
        templatesCreated: 0,
        createdId: created.id,
        scope,
      };
    }

    if (input.kind === "block") {
      const libBlock = LIBRARY_BLOCK_BY_KEY.get(input.catalogKey);
      if (!libBlock) {
        throw DomainError.notFound("Block in der Praxis-Bibliothek nicht gefunden.");
      }

      const [existingDrills, existingBlocks] = await Promise.all([
        this.training.listDrills(team.clubId, team.id),
        this.training.listBlocks(team.clubId, team.id),
      ]);

      const match = existingBlocks.find(
        (b) =>
          b.catalogKey === libBlock.catalogKey ||
          b.title.trim().toLowerCase() === libBlock.title.trim().toLowerCase()
      );
      if (match && !input.forceCopy) {
        return {
          kind: "block",
          alreadyExisted: true,
          drillsCreated: 0,
          blocksCreated: 0,
          templatesCreated: 0,
          createdId: match.id,
          scope,
        };
      }

      const drillIdByKey = new Map<string, string>();
      for (const d of existingDrills) {
        if (d.catalogKey) drillIdByKey.set(d.catalogKey, d.id);
      }

      const items = resolveLibraryBlockItems(
        libBlock,
        `${Date.now()}`,
        drillIdByKey
      );
      const title =
        match && input.forceCopy
          ? `${libBlock.title} (Kopie)`.slice(0, 120)
          : libBlock.title;

      const created = await this.training.createBlock(
        team.clubId,
        scopeTeamId,
        viewer.userId,
        {
          title,
          description: libBlock.description,
          phase: libBlock.phase,
          tags: [...libBlock.tags],
          items,
          catalogKey: libBlock.catalogKey,
          scope,
          teamScope: scope,
        }
      );

      return {
        kind: "block",
        alreadyExisted: false,
        drillsCreated: 0,
        blocksCreated: 1,
        templatesCreated: 0,
        createdId: created.id,
        scope,
      };
    }

    if (input.kind === "template") {
      const libTpl = LIBRARY_TEMPLATE_BY_KEY.get(input.catalogKey);
      if (!libTpl) {
        throw DomainError.notFound(
          "Trainingsvorlage in der Praxis-Bibliothek nicht gefunden."
        );
      }

      const planBlocks = resolveLibraryTemplateBlocks(libTpl, `${Date.now()}`);
      const phases = flattenBlocksToPhases(planBlocks);
      const defaults = libraryTemplateToDefaults(libTpl, scope);
      const tags = collectPlanTags(planBlocks, defaults.tags);

      // Direkt auf einen Trainingstermin anwenden (ohne Vorlagen-Liste vollzuschreiben)
      if (input.applyToEventId) {
        let eventDuration: number | null = null;
        if (this.events) {
          const ev = await this.events.findById(input.applyToEventId);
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

        const existingSession = await this.training.findTrainingPlanByEventId(
          input.applyToEventId
        );
        const targetDuration = eventDuration ?? defaults.targetDurationMinutes;

        if (existingSession) {
          if (!input.replaceExisting) {
            throw DomainError.conflict(
              "Für diesen Trainingstermin existiert bereits ein Programm. Bestätige das Ersetzen, um es zu überschreiben."
            );
          }
          const updated = await this.training.updateTrainingPlan(
            existingSession.id,
            {
              updatedByUserId: viewer.userId,
              updatedByName: viewer.name,
              title: defaults.title,
              focus: defaults.focus ?? null,
              tags,
              intensity: defaults.intensity,
              hallSpace: defaults.hallSpace ?? null,
              targetDurationMinutes: targetDuration,
              blocks: planBlocks,
              phases,
              isSharedWithTeam: false,
              sharedAt: null,
              teamNotice: defaults.teamNotice ?? null,
              coachPrepNotes: defaults.coachPrepNotes ?? null,
            }
          );
          return {
            kind: "template",
            alreadyExisted: false,
            drillsCreated: 0,
            blocksCreated: 0,
            templatesCreated: 0,
            appliedPlanId: updated.id,
            scope: "TEAM",
          };
        }

        const applied = await this.training.createTrainingPlan({
          clubId: team.clubId,
          teamId: team.id,
          createdByUserId: viewer.userId,
          updatedByUserId: viewer.userId,
          updatedByName: viewer.name,
          eventId: input.applyToEventId,
          sourceTemplateId: null,
          catalogKey: libTpl.catalogKey,
          isTemplate: false,
          scope: "TEAM",
          status: "PLANNED",
          title: defaults.title,
          focus: defaults.focus ?? null,
          tags,
          intensity: defaults.intensity,
          hallSpace: defaults.hallSpace ?? null,
          targetDurationMinutes: targetDuration,
          blocks: planBlocks,
          phases,
          isSharedWithTeam: false,
          sharedAt: null,
          teamNotice: defaults.teamNotice ?? null,
          coachPrepNotes: defaults.coachPrepNotes ?? null,
          completedAt: null,
          sessionRating: null,
        });

        return {
          kind: "template",
          alreadyExisted: false,
          drillsCreated: 0,
          blocksCreated: 0,
          templatesCreated: 0,
          appliedPlanId: applied.id,
          scope: "TEAM",
        };
      }

      // Als wiederverwendbare Vorlage in Team-/Vereinsbibliothek übernehmen
      const existingTemplates = await this.training.listTrainingPlansByTeam(
        team.clubId,
        team.id,
        { onlyShared: false, includeClubTemplates: true, mode: "templates" }
      );
      const match = existingTemplates.find(
        (t) =>
          t.catalogKey === libTpl.catalogKey ||
          t.title.trim().toLowerCase() === libTpl.title.trim().toLowerCase()
      );
      if (match && !input.forceCopy) {
        return {
          kind: "template",
          alreadyExisted: true,
          drillsCreated: 0,
          blocksCreated: 0,
          templatesCreated: 0,
          createdId: match.id,
          scope,
        };
      }

      const title =
        match && input.forceCopy
          ? `${libTpl.title} (Kopie)`.slice(0, 140)
          : defaults.title;

      const created = await this.training.createTrainingPlan({
        clubId: team.clubId,
        teamId: team.id,
        createdByUserId: viewer.userId,
        updatedByUserId: viewer.userId,
        updatedByName: viewer.name,
        eventId: null,
        sourceTemplateId: null,
        catalogKey: libTpl.catalogKey,
        isTemplate: true,
        scope,
        status: "PLANNED",
        title,
        focus: defaults.focus ?? null,
        tags,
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

      return {
        kind: "template",
        alreadyExisted: false,
        drillsCreated: 0,
        blocksCreated: 0,
        templatesCreated: 1,
        createdId: created.id,
        scope,
      };
    }

    // kind === "pack": Selektives Themenpaket idempotent übernehmen
    const pack = LIBRARY_PACK_BY_ID.get(input.packId);
    if (!pack) {
      throw DomainError.notFound("Themenpaket in der Praxis-Bibliothek nicht gefunden.");
    }

    // 1. Drills idempotent anlegen
    const existingDrills = await this.training.listDrills(team.clubId, team.id);
    const drillByKey = new Map<string, DrillDTO>();
    const drillByTitle = new Map<string, DrillDTO>();
    for (const d of existingDrills) {
      if (d.catalogKey) drillByKey.set(d.catalogKey, d);
      drillByTitle.set(d.title.trim().toLowerCase(), d);
    }

    let drillsCreated = 0;
    for (const drillKey of pack.drillKeys) {
      const def = LIBRARY_DRILL_BY_KEY.get(drillKey);
      if (!def) continue;
      const titleKey = def.title.trim().toLowerCase();
      if (!drillByKey.has(def.catalogKey) && !drillByTitle.has(titleKey)) {
        const created = await this.training.createDrill(
          team.clubId,
          scopeTeamId,
          viewer.userId,
          libraryDrillToCreateInput(def, scope)
        );
        drillByKey.set(def.catalogKey, created);
        drillByTitle.set(titleKey, created);
        drillsCreated += 1;
      }
    }

    const drillIdByKey = new Map<string, string>();
    for (const [k, d] of drillByKey.entries()) {
      drillIdByKey.set(k, d.id);
    }

    // 2. Blöcke idempotent anlegen
    const existingBlocks = await this.training.listBlocks(team.clubId, team.id);
    const blockByKey = new Map<string, TrainingBlockDTO>();
    const blockByTitle = new Map<string, TrainingBlockDTO>();
    for (const b of existingBlocks) {
      if (b.catalogKey) blockByKey.set(b.catalogKey, b);
      blockByTitle.set(b.title.trim().toLowerCase(), b);
    }

    let blocksCreated = 0;
    for (const blockKey of pack.blockKeys) {
      const bDef = LIBRARY_BLOCK_BY_KEY.get(blockKey);
      if (!bDef) continue;
      const titleKey = bDef.title.trim().toLowerCase();
      if (!blockByKey.has(bDef.catalogKey) && !blockByTitle.has(titleKey)) {
        const items = resolveLibraryBlockItems(
          bDef,
          `pk-${blocksCreated}`,
          drillIdByKey
        );
        if (items.length > 0) {
          const created = await this.training.createBlock(
            team.clubId,
            scopeTeamId,
            viewer.userId,
            {
              title: bDef.title,
              description: bDef.description,
              phase: bDef.phase,
              tags: [...bDef.tags],
              items,
              catalogKey: bDef.catalogKey,
              scope,
              teamScope: scope,
            }
          );
          blockByKey.set(bDef.catalogKey, created);
          blockByTitle.set(titleKey, created);
          blocksCreated += 1;
        }
      }
    }

    const blockIdByKey = new Map<string, string>();
    for (const [k, b] of blockByKey.entries()) {
      blockIdByKey.set(k, b.id);
    }

    // 3. Vorlagen idempotent anlegen
    const existingTemplates = await this.training.listTrainingPlansByTeam(
      team.clubId,
      team.id,
      { onlyShared: false, includeClubTemplates: true, mode: "templates" }
    );
    const templateKeys = new Set(
      existingTemplates.map((t) => t.catalogKey).filter(Boolean)
    );
    const templateTitles = new Set(
      existingTemplates.map((t) => t.title.trim().toLowerCase())
    );

    let templatesCreated = 0;
    for (const tplKey of pack.templateKeys) {
      const tDef = LIBRARY_TEMPLATE_BY_KEY.get(tplKey);
      if (!tDef) continue;
      const titleKey = tDef.title.trim().toLowerCase();
      if (!templateKeys.has(tDef.catalogKey) && !templateTitles.has(titleKey)) {
        const planBlocks = resolveLibraryTemplateBlocks(
          tDef,
          `pktpl-${templatesCreated}`,
          { blockIdByCatalogKey: blockIdByKey, drillIdByCatalogKey: drillIdByKey }
        );
        const defaults = libraryTemplateToDefaults(tDef, scope);
        const phases = flattenBlocksToPhases(planBlocks);
        await this.training.createTrainingPlan({
          clubId: team.clubId,
          teamId: team.id,
          createdByUserId: viewer.userId,
          updatedByUserId: viewer.userId,
          updatedByName: viewer.name,
          eventId: null,
          sourceTemplateId: null,
          catalogKey: tDef.catalogKey,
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
        templateKeys.add(tDef.catalogKey);
        templateTitles.add(titleKey);
        templatesCreated += 1;
      }
    }

    return {
      kind: "pack",
      alreadyExisted:
        drillsCreated === 0 && blocksCreated === 0 && templatesCreated === 0,
      drillsCreated,
      blocksCreated,
      templatesCreated,
      scope,
    };
  }

  // ==========================================================================
  // 1-Klick Handball-Starterpaket (abwärtskompatibel über `starter-compact`)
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

    const res = await this.adoptLibraryItem(viewer, teamId, {
      kind: "pack",
      packId: parsed.data.packId,
      scope: parsed.data.scope,
    });

    return {
      drillsCreated: res.drillsCreated,
      blocksCreated: res.blocksCreated,
      templatesCreated: res.templatesCreated,
    };
  }
}
