import { Prisma } from "@prisma/client";
import {
  CreateTrainingPlanRecordInput,
  DutyRepository,
  TrainingRepository,
  UpdateTrainingPlanRecordInput,
} from "@/domain/adapters/m3-repositories";
import {
  CreateMatchdayInput,
  CreateWorkDutyInput,
  DutyAssignmentStatus,
  DutyScope,
  MatchdayDTO,
  WorkDutyAssignmentDTO,
  WorkDutyDTO,
} from "@/domain/schemas/duty";
import { TacticBoardDataSchema } from "@/domain/schemas/tactic";
import {
  CarryOverNoteDTO,
  CreateDrillInput,
  CreateTrainingBlockInput,
  CreateTrainingSessionNoteInput,
  DrillDTO,
  TrainingBlockDTO,
  TrainingPlanDTO,
  TrainingSessionNoteDTO,
  UpdateDrillInput,
  UpdateTrainingBlockInput,
  UpdateTrainingSessionNoteInput,
} from "@/domain/schemas/training";
import {
  aggregateEquipmentFromExercises,
  aggregateTrainingEquipment,
  computeBlocksTotalMinutes,
  flattenBlocksToPhases,
  normalizePlanBlocks,
  parseExerciseItemsJson,
} from "@/domain/services/training-helpers";
import { prisma } from "../db/prisma";

const DUTY_INCLUDE = {
  team: { select: { name: true } },
  assignedTeam: { select: { name: true } },
  matchday: { select: { title: true } },
  jerseySet: {
    select: {
      id: true,
      name: true,
      colors: true,
      condition: true,
      conditionNote: true,
      careInstructions: true,
    },
  },
  assignments: {
    include: {
      assignedMember: {
        select: {
          firstName: true,
          lastName: true,
          userId: true,
          team: { select: { name: true } },
          user: { select: { image: true } },
        },
      },
    },
    orderBy: { createdAt: "asc" as const },
  },
};

type PrismaDutyRow = NonNullable<
  Awaited<
    ReturnType<
      typeof prisma.workDuty.findUnique<{
        where: { id: string };
        include: typeof DUTY_INCLUDE;
      }>
    >
  >
>;

function mapAssignment(a: PrismaDutyRow["assignments"][number]): WorkDutyAssignmentDTO {
  return {
    id: a.id,
    dutyId: a.dutyId,
    assignedMemberId: a.assignedMemberId,
    assignedMemberFirstName: a.assignedMember?.firstName ?? null,
    assignedMemberLastName: a.assignedMember?.lastName ?? null,
    assignedMemberUserId: a.assignedMember?.userId ?? null,
    assignedMemberAvatarUrl: a.assignedMember?.user?.image ?? null,
    assignedMemberTeamName: a.assignedMember?.team.name ?? null,
    status: a.status,
    swapNote: a.swapNote,
    completedAt: a.completedAt ? a.completedAt.toISOString() : null,
  };
}

function mapDuty(d: PrismaDutyRow): WorkDutyDTO {
  const filledCount = d.assignments.filter(
    (a) => a.assignedMemberId !== null && a.status !== "OPEN"
  ).length;
  return {
    id: d.id,
    clubId: d.clubId,
    teamId: d.teamId,
    teamName: d.team?.name ?? null,
    matchdayId: d.matchdayId,
    matchdayTitle: d.matchday?.title ?? null,
    eventId: d.eventId,
    scope: d.scope,
    category: d.category,
    title: d.title,
    description: d.description,
    startAt: d.startAt ? d.startAt.toISOString() : null,
    endAt: d.endAt ? d.endAt.toISOString() : null,
    hoursCredit: d.hoursCredit,
    requiresLicense: d.requiresLicense,
    slotsNeeded: d.slotsNeeded,
    assignedTeamId: d.assignedTeamId,
    assignedTeamName: d.assignedTeam?.name ?? null,
    jerseySetId: d.jerseySetId,
    jerseySet: d.jerseySet
      ? {
          id: d.jerseySet.id,
          name: d.jerseySet.name,
          colors: d.jerseySet.colors,
          condition: d.jerseySet.condition,
          conditionNote: d.jerseySet.conditionNote,
          careInstructions: d.jerseySet.careInstructions,
        }
      : null,
    assignments: d.assignments.map(mapAssignment),
    openSlots: Math.max(0, d.slotsNeeded - filledCount),
  };
}

export class PrismaDutyRepository implements DutyRepository {
  async listMatchdaysByClub(clubId: string): Promise<MatchdayDTO[]> {
    const rows = await prisma.matchday.findMany({
      where: { clubId },
      include: {
        venue: { select: { name: true } },
        _count: { select: { duties: true } },
      },
      orderBy: { date: "asc" },
    });

    return rows.map((m) => ({
      id: m.id,
      clubId: m.clubId,
      seasonId: m.seasonId,
      venueId: m.venueId,
      venueName: m.venue?.name ?? null,
      title: m.title,
      date: m.date.toISOString(),
      notes: m.notes,
      dutyCount: m._count.duties,
    }));
  }

  async createMatchday(
    clubId: string,
    input: CreateMatchdayInput
  ): Promise<MatchdayDTO> {
    const m = await prisma.matchday.create({
      data: {
        clubId,
        title: input.title,
        date: new Date(input.date),
        venueId: input.venueId ?? null,
        seasonId: input.seasonId ?? null,
        notes: input.notes ?? null,
      },
      include: {
        venue: { select: { name: true } },
        _count: { select: { duties: true } },
      },
    });
    return {
      id: m.id,
      clubId: m.clubId,
      seasonId: m.seasonId,
      venueId: m.venueId,
      venueName: m.venue?.name ?? null,
      title: m.title,
      date: m.date.toISOString(),
      notes: m.notes,
      dutyCount: m._count.duties,
    };
  }

  async listDutiesByClub(
    clubId: string,
    filter?: { teamId?: string; scope?: DutyScope; matchdayId?: string }
  ): Promise<WorkDutyDTO[]> {
    const rows = await prisma.workDuty.findMany({
      where: {
        clubId,
        ...(filter?.scope ? { scope: filter.scope } : {}),
        ...(filter?.matchdayId ? { matchdayId: filter.matchdayId } : {}),
        ...(filter?.teamId
          ? {
              OR: [
                { scope: "CLUB_MATCHDAY" },
                { teamId: filter.teamId },
                { assignedTeamId: filter.teamId },
              ],
            }
          : {}),
      },
      include: DUTY_INCLUDE,
      orderBy: [{ startAt: "asc" }, { createdAt: "desc" }],
    });
    return rows.map(mapDuty);
  }

  async findDutyById(dutyId: string): Promise<WorkDutyDTO | null> {
    const row = await prisma.workDuty.findUnique({
      where: { id: dutyId },
      include: DUTY_INCLUDE,
    });
    return row ? mapDuty(row) : null;
  }

  async createDuty(
    clubId: string,
    input: CreateWorkDutyInput
  ): Promise<WorkDutyDTO> {
    const created = await prisma.workDuty.create({
      data: {
        clubId,
        scope: input.scope,
        teamId: input.teamId ?? null,
        matchdayId: input.matchdayId ?? null,
        eventId: input.eventId ?? null,
        category: input.category,
        title: input.title,
        description: input.description ?? null,
        startAt: input.startAt ? new Date(input.startAt) : null,
        endAt: input.endAt ? new Date(input.endAt) : null,
        hoursCredit: input.hoursCredit,
        requiresLicense: input.requiresLicense,
        slotsNeeded: input.slotsNeeded,
        assignedTeamId: input.assignedTeamId ?? null,
        jerseySetId: input.jerseySetId ?? null,
        ...(input.initialAssignedMemberId
          ? {
              assignments: {
                create: {
                  assignedMemberId: input.initialAssignedMemberId,
                  status: "ASSIGNED",
                },
              },
            }
          : {}),
      },
      include: DUTY_INCLUDE,
    });
    return mapDuty(created);
  }

  async deleteDuty(dutyId: string): Promise<void> {
    await prisma.workDuty.delete({ where: { id: dutyId } });
  }

  async findAssignmentById(assignmentId: string) {
    const row = await prisma.workDutyAssignment.findUnique({
      where: { id: assignmentId },
      include: {
        assignedMember: { select: { userId: true } },
        duty: {
          select: {
            clubId: true,
            teamId: true,
            assignedTeamId: true,
            hoursCredit: true,
          },
        },
      },
    });
    if (!row) return null;
    return {
      id: row.id,
      dutyId: row.dutyId,
      clubId: row.duty.clubId,
      teamId: row.duty.teamId,
      assignedTeamId: row.duty.assignedTeamId,
      assignedMemberId: row.assignedMemberId,
      assignedMemberUserId: row.assignedMember?.userId ?? null,
      status: row.status,
      hoursCredit: row.duty.hoursCredit,
    };
  }

  async createAssignment(input: {
    dutyId: string;
    assignedMemberId: string;
    status: DutyAssignmentStatus;
  }): Promise<WorkDutyAssignmentDTO> {
    const row = await prisma.workDutyAssignment.create({
      data: input,
      include: {
        assignedMember: {
          select: {
            firstName: true,
            lastName: true,
            userId: true,
            team: { select: { name: true } },
            user: { select: { image: true } },
          },
        },
      },
    });
    return mapAssignment(row);
  }

  async updateAssignment(
    assignmentId: string,
    input: {
      assignedMemberId?: string | null;
      status?: DutyAssignmentStatus;
      swapNote?: string | null;
      completedAt?: Date | null;
    }
  ): Promise<WorkDutyAssignmentDTO> {
    const row = await prisma.workDutyAssignment.update({
      where: { id: assignmentId },
      data: input,
      include: {
        assignedMember: {
          select: {
            firstName: true,
            lastName: true,
            userId: true,
            team: { select: { name: true } },
            user: { select: { image: true } },
          },
        },
      },
    });
    return mapAssignment(row);
  }

  async listAssignmentsForTeamMembers(teamId: string) {
    const rows = await prisma.workDutyAssignment.findMany({
      where: {
        assignedMemberId: { not: null },
        assignedMember: { teamId },
      },
      include: {
        duty: { select: { hoursCredit: true } },
      },
    });

    return rows
      .filter((r) => r.assignedMemberId !== null)
      .map((r) => ({
        memberId: r.assignedMemberId!,
        status: r.status,
        hoursCredit: r.duty.hoursCredit,
      }));
  }
}

const DRILL_INCLUDE = {
  team: { select: { name: true } },
  tacticPlay: { select: { title: true } },
} as const;

const BLOCK_INCLUDE = {
  team: { select: { name: true } },
} as const;

const TRAINING_PLAN_INCLUDE = {
  team: { select: { name: true } },
  event: {
    select: {
      id: true,
      title: true,
      startAt: true,
      endAt: true,
      isCancelled: true,
      venue: { select: { name: true } },
    },
  },
  sessionNotes: {
    orderBy: { createdAt: "desc" as const },
  },
} as const;

type PrismaDrillRow = NonNullable<
  Awaited<
    ReturnType<
      typeof prisma.drill.findUnique<{
        where: { id: string };
        include: typeof DRILL_INCLUDE;
      }>
    >
  >
>;

type PrismaBlockRow = NonNullable<
  Awaited<
    ReturnType<
      typeof prisma.trainingBlock.findUnique<{
        where: { id: string };
        include: typeof BLOCK_INCLUDE;
      }>
    >
  >
>;

type PrismaTrainingPlanRow = NonNullable<
  Awaited<
    ReturnType<
      typeof prisma.trainingPlan.findUnique<{
        where: { id: string };
        include: typeof TRAINING_PLAN_INCLUDE;
      }>
    >
  >
>;

function mapDrill(d: PrismaDrillRow): DrillDTO {
  const parsedDiagram =
    d.diagramData != null
      ? TacticBoardDataSchema.safeParse(d.diagramData)
      : null;

  return {
    id: d.id,
    clubId: d.clubId,
    teamId: d.teamId,
    catalogKey: d.catalogKey ?? null,
    scope: d.teamId === null ? "CLUB" : "TEAM",
    ownerTeamName: d.team?.name ?? null,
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
    tags: d.tags,
    equipment: d.equipment,
    referenceUrl: d.referenceUrl,
    courtMode: d.courtMode ?? null,
    diagramData: parsedDiagram?.success ? parsedDiagram.data : null,
    tacticPlayId: d.tacticPlayId,
    tacticPlayTitle: d.tacticPlay?.title ?? null,
    createdAt: d.createdAt.toISOString(),
    updatedAt: d.updatedAt.toISOString(),
  };
}

function mapBlock(b: PrismaBlockRow): TrainingBlockDTO {
  const items = parseExerciseItemsJson(b.items);
  const totalDurationMinutes = items.reduce(
    (sum, item) => sum + item.durationMinutes,
    0
  );
  return {
    id: b.id,
    clubId: b.clubId,
    teamId: b.teamId,
    catalogKey: b.catalogKey ?? null,
    scope: b.teamId === null ? "CLUB" : "TEAM",
    ownerTeamName: b.team?.name ?? null,
    title: b.title,
    description: b.description,
    phase: b.phase,
    tags: b.tags,
    items,
    totalDurationMinutes,
    aggregatedEquipment: aggregateEquipmentFromExercises(items),
    createdAt: b.createdAt.toISOString(),
    updatedAt: b.updatedAt.toISOString(),
  };
}

function mapSessionNote(n: {
  id: string;
  trainingPlanId: string;
  authorUserId: string;
  authorName: string;
  category: TrainingSessionNoteDTO["category"];
  content: string;
  isResolved: boolean;
  createdAt: Date;
  updatedAt: Date;
}): TrainingSessionNoteDTO {
  return {
    id: n.id,
    trainingPlanId: n.trainingPlanId,
    authorUserId: n.authorUserId,
    authorName: n.authorName,
    category: n.category,
    content: n.content,
    isResolved: n.isResolved,
    createdAt: n.createdAt.toISOString(),
    updatedAt: n.updatedAt.toISOString(),
  };
}

function mapTrainingPlan(p: PrismaTrainingPlanRow): TrainingPlanDTO {
  const blocks = normalizePlanBlocks(p.blocks, p.phases);
  const phases = flattenBlocksToPhases(blocks);
  const totalPlannedMinutes = computeBlocksTotalMinutes(blocks);
  return {
    id: p.id,
    clubId: p.clubId,
    teamId: p.teamId,
    ownerTeamName: p.team?.name ?? null,
    canEdit: true,
    eventId: p.eventId,
    event: p.event
      ? {
          id: p.event.id,
          title: p.event.title,
          startAt: p.event.startAt.toISOString(),
          endAt: p.event.endAt ? p.event.endAt.toISOString() : null,
          venueName: p.event.venue?.name ?? null,
          isCancelled: p.event.isCancelled,
        }
      : null,
    sourceTemplateId: p.sourceTemplateId,
    catalogKey: p.catalogKey ?? null,
    isTemplate: p.isTemplate,
    scope: p.scope,
    status: p.status,
    title: p.title,
    focus: p.focus,
    tags: p.tags,
    intensity: p.intensity,
    hallSpace: p.hallSpace,
    targetDurationMinutes: p.targetDurationMinutes,
    totalPlannedMinutes,
    blocks,
    phases,
    aggregatedEquipment: aggregateTrainingEquipment(blocks),
    isSharedWithTeam: p.isSharedWithTeam,
    sharedAt: p.sharedAt ? p.sharedAt.toISOString() : null,
    teamNotice: p.teamNotice,
    coachPrepNotes: p.coachPrepNotes,
    updatedByName: p.updatedByName,
    completedAt: p.completedAt ? p.completedAt.toISOString() : null,
    sessionRating: p.sessionRating,
    sessionNotes: p.sessionNotes.map(mapSessionNote),
    createdAt: p.createdAt.toISOString(),
    updatedAt: p.updatedAt.toISOString(),
  };
}

export class PrismaTrainingRepository implements TrainingRepository {
  // Ebene 1: Drills
  async listDrills(clubId: string, teamId: string): Promise<DrillDTO[]> {
    const rows = await prisma.drill.findMany({
      where: {
        clubId,
        OR: [{ teamId: null }, { teamId }],
      },
      include: DRILL_INCLUDE,
      orderBy: [{ phase: "asc" }, { title: "asc" }],
    });
    return rows.map(mapDrill);
  }

  async findDrillById(drillId: string): Promise<DrillDTO | null> {
    const d = await prisma.drill.findUnique({
      where: { id: drillId },
      include: DRILL_INCLUDE,
    });
    return d ? mapDrill(d) : null;
  }

  async createDrill(
    clubId: string,
    teamId: string | null,
    userId: string,
    input: CreateDrillInput
  ): Promise<DrillDTO> {
    const d = await prisma.drill.create({
      data: {
        clubId,
        teamId,
        catalogKey: input.catalogKey ?? null,
        createdByUserId: userId,
        updatedByUserId: userId,
        title: input.title,
        description: input.description ?? null,
        coachingPoints: input.coachingPoints ?? null,
        variations: input.variations ?? null,
        phase: input.phase,
        durationMinutes: input.durationMinutes,
        minPlayers: input.minPlayers ?? null,
        maxPlayers: input.maxPlayers ?? null,
        hallSpace: input.hallSpace ?? null,
        intensity: input.intensity,
        tags: input.tags,
        equipment: input.equipment ?? null,
        referenceUrl: input.referenceUrl ?? null,
        courtMode: input.courtMode ?? null,
        diagramData:
          input.diagramData !== undefined
            ? input.diagramData === null
              ? Prisma.DbNull
              : (input.diagramData as unknown as Prisma.InputJsonValue)
            : undefined,
        tacticPlayId: input.tacticPlayId ?? null,
      },
      include: DRILL_INCLUDE,
    });
    return mapDrill(d);
  }

  async updateDrill(
    drillId: string,
    teamId: string | null | undefined,
    userId: string,
    input: UpdateDrillInput
  ): Promise<DrillDTO> {
    const d = await prisma.drill.update({
      where: { id: drillId },
      data: {
        updatedByUserId: userId,
        ...(teamId !== undefined ? { teamId } : {}),
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.description !== undefined
          ? { description: input.description }
          : {}),
        ...(input.coachingPoints !== undefined
          ? { coachingPoints: input.coachingPoints }
          : {}),
        ...(input.variations !== undefined
          ? { variations: input.variations }
          : {}),
        ...(input.phase !== undefined ? { phase: input.phase } : {}),
        ...(input.durationMinutes !== undefined
          ? { durationMinutes: input.durationMinutes }
          : {}),
        ...(input.minPlayers !== undefined
          ? { minPlayers: input.minPlayers }
          : {}),
        ...(input.maxPlayers !== undefined
          ? { maxPlayers: input.maxPlayers }
          : {}),
        ...(input.hallSpace !== undefined
          ? { hallSpace: input.hallSpace }
          : {}),
        ...(input.intensity !== undefined
          ? { intensity: input.intensity }
          : {}),
        ...(input.tags !== undefined ? { tags: input.tags } : {}),
        ...(input.equipment !== undefined
          ? { equipment: input.equipment }
          : {}),
        ...(input.referenceUrl !== undefined
          ? { referenceUrl: input.referenceUrl }
          : {}),
        ...(input.courtMode !== undefined
          ? { courtMode: input.courtMode }
          : {}),
        ...(input.diagramData !== undefined
          ? {
              diagramData:
                input.diagramData === null
                  ? Prisma.DbNull
                  : (input.diagramData as unknown as Prisma.InputJsonValue),
            }
          : {}),
        ...(input.tacticPlayId !== undefined
          ? { tacticPlayId: input.tacticPlayId }
          : {}),
      },
      include: DRILL_INCLUDE,
    });
    return mapDrill(d);
  }

  async deleteDrill(drillId: string): Promise<void> {
    await prisma.drill.delete({ where: { id: drillId } });
  }

  // Ebene 2: TrainingBlocks
  async listBlocks(
    clubId: string,
    teamId: string
  ): Promise<TrainingBlockDTO[]> {
    const rows = await prisma.trainingBlock.findMany({
      where: {
        clubId,
        OR: [{ teamId: null }, { teamId }],
      },
      include: BLOCK_INCLUDE,
      orderBy: [{ phase: "asc" }, { title: "asc" }],
    });
    return rows.map(mapBlock);
  }

  async findBlockById(blockId: string): Promise<TrainingBlockDTO | null> {
    const b = await prisma.trainingBlock.findUnique({
      where: { id: blockId },
      include: BLOCK_INCLUDE,
    });
    return b ? mapBlock(b) : null;
  }

  async createBlock(
    clubId: string,
    teamId: string | null,
    userId: string,
    input: CreateTrainingBlockInput
  ): Promise<TrainingBlockDTO> {
    const b = await prisma.trainingBlock.create({
      data: {
        clubId,
        teamId,
        catalogKey: input.catalogKey ?? null,
        createdByUserId: userId,
        updatedByUserId: userId,
        title: input.title,
        description: input.description ?? null,
        phase: input.phase,
        tags: input.tags,
        items: input.items as unknown as Prisma.InputJsonValue,
      },
      include: BLOCK_INCLUDE,
    });
    return mapBlock(b);
  }

  async updateBlock(
    blockId: string,
    teamId: string | null | undefined,
    userId: string,
    input: UpdateTrainingBlockInput
  ): Promise<TrainingBlockDTO> {
    const b = await prisma.trainingBlock.update({
      where: { id: blockId },
      data: {
        updatedByUserId: userId,
        ...(teamId !== undefined ? { teamId } : {}),
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.description !== undefined
          ? { description: input.description }
          : {}),
        ...(input.phase !== undefined ? { phase: input.phase } : {}),
        ...(input.tags !== undefined ? { tags: input.tags } : {}),
        ...(input.items !== undefined
          ? { items: input.items as unknown as Prisma.InputJsonValue }
          : {}),
      },
      include: BLOCK_INCLUDE,
    });
    return mapBlock(b);
  }

  async deleteBlock(blockId: string): Promise<void> {
    await prisma.trainingBlock.delete({ where: { id: blockId } });
  }

  // Ebene 3: TrainingPlans (Templates & Event Sessions)
  async listTrainingPlansByTeam(
    clubId: string,
    teamId: string,
    options: {
      onlyShared: boolean;
      includeClubTemplates: boolean;
      mode?: "all" | "templates" | "sessions";
    }
  ): Promise<TrainingPlanDTO[]> {
    const mode = options.mode ?? "all";

    let where: Prisma.TrainingPlanWhereInput;

    if (mode === "templates") {
      where = options.includeClubTemplates
        ? {
            clubId,
            isTemplate: true,
            OR: [{ teamId }, { scope: "CLUB" }],
          }
        : {
            clubId,
            teamId,
            isTemplate: true,
          };
    } else if (mode === "sessions") {
      where = {
        clubId,
        teamId,
        isTemplate: false,
        ...(options.onlyShared ? { isSharedWithTeam: true } : {}),
      };
    } else if (options.onlyShared) {
      where = {
        clubId,
        teamId,
        isTemplate: false,
        isSharedWithTeam: true,
      };
    } else if (options.includeClubTemplates) {
      where = {
        clubId,
        OR: [{ teamId }, { isTemplate: true, scope: "CLUB" }],
      };
    } else {
      where = { clubId, teamId };
    }

    const rows = await prisma.trainingPlan.findMany({
      where,
      include: TRAINING_PLAN_INCLUDE,
      orderBy: [{ updatedAt: "desc" }],
    });
    return rows.map(mapTrainingPlan);
  }

  async findTrainingPlanById(planId: string): Promise<TrainingPlanDTO | null> {
    const row = await prisma.trainingPlan.findUnique({
      where: { id: planId },
      include: TRAINING_PLAN_INCLUDE,
    });
    return row ? mapTrainingPlan(row) : null;
  }

  async findTrainingPlanByEventId(
    eventId: string
  ): Promise<TrainingPlanDTO | null> {
    const row = await prisma.trainingPlan.findUnique({
      where: { eventId },
      include: TRAINING_PLAN_INCLUDE,
    });
    return row ? mapTrainingPlan(row) : null;
  }

  async createTrainingPlan(
    input: CreateTrainingPlanRecordInput
  ): Promise<TrainingPlanDTO> {
    const row = await prisma.trainingPlan.create({
      data: {
        clubId: input.clubId,
        teamId: input.teamId,
        createdByUserId: input.createdByUserId,
        updatedByUserId: input.updatedByUserId,
        updatedByName: input.updatedByName,
        eventId: input.eventId,
        sourceTemplateId: input.sourceTemplateId,
        catalogKey: input.catalogKey ?? null,
        isTemplate: input.isTemplate,
        scope: input.scope,
        status: input.status,
        title: input.title,
        focus: input.focus,
        tags: input.tags,
        intensity: input.intensity,
        hallSpace: input.hallSpace,
        targetDurationMinutes: input.targetDurationMinutes,
        blocks: input.blocks as unknown as Prisma.InputJsonValue,
        phases: input.phases as unknown as Prisma.InputJsonValue,
        isSharedWithTeam: input.isSharedWithTeam,
        sharedAt: input.sharedAt,
        teamNotice: input.teamNotice,
        coachPrepNotes: input.coachPrepNotes,
        completedAt: input.completedAt,
        sessionRating: input.sessionRating,
      },
      include: TRAINING_PLAN_INCLUDE,
    });
    return mapTrainingPlan(row);
  }

  async updateTrainingPlan(
    planId: string,
    input: UpdateTrainingPlanRecordInput
  ): Promise<TrainingPlanDTO> {
    const row = await prisma.trainingPlan.update({
      where: { id: planId },
      data: {
        updatedByUserId: input.updatedByUserId,
        updatedByName: input.updatedByName,
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.focus !== undefined ? { focus: input.focus } : {}),
        ...(input.eventId !== undefined ? { eventId: input.eventId } : {}),
        ...(input.isTemplate !== undefined
          ? { isTemplate: input.isTemplate }
          : {}),
        ...(input.scope !== undefined ? { scope: input.scope } : {}),
        ...(input.status !== undefined ? { status: input.status } : {}),
        ...(input.tags !== undefined ? { tags: input.tags } : {}),
        ...(input.intensity !== undefined
          ? { intensity: input.intensity }
          : {}),
        ...(input.hallSpace !== undefined
          ? { hallSpace: input.hallSpace }
          : {}),
        ...(input.targetDurationMinutes !== undefined
          ? { targetDurationMinutes: input.targetDurationMinutes }
          : {}),
        ...(input.blocks !== undefined
          ? { blocks: input.blocks as unknown as Prisma.InputJsonValue }
          : {}),
        ...(input.phases !== undefined
          ? { phases: input.phases as unknown as Prisma.InputJsonValue }
          : {}),
        ...(input.isSharedWithTeam !== undefined
          ? { isSharedWithTeam: input.isSharedWithTeam }
          : {}),
        ...(input.sharedAt !== undefined ? { sharedAt: input.sharedAt } : {}),
        ...(input.teamNotice !== undefined
          ? { teamNotice: input.teamNotice }
          : {}),
        ...(input.coachPrepNotes !== undefined
          ? { coachPrepNotes: input.coachPrepNotes }
          : {}),
        ...(input.completedAt !== undefined
          ? { completedAt: input.completedAt }
          : {}),
        ...(input.sessionRating !== undefined
          ? { sessionRating: input.sessionRating }
          : {}),
      },
      include: TRAINING_PLAN_INCLUDE,
    });
    return mapTrainingPlan(row);
  }

  async deleteTrainingPlan(planId: string): Promise<void> {
    await prisma.trainingPlan.delete({ where: { id: planId } });
  }

  // Nachbereitungs-Tagebuch (TrainingSessionNotes)
  async createSessionNote(input: {
    clubId: string;
    teamId: string;
    trainingPlanId: string;
    authorUserId: string;
    authorName: string;
    data: CreateTrainingSessionNoteInput;
  }): Promise<TrainingSessionNoteDTO> {
    const row = await prisma.trainingSessionNote.create({
      data: {
        clubId: input.clubId,
        teamId: input.teamId,
        trainingPlanId: input.trainingPlanId,
        authorUserId: input.authorUserId,
        authorName: input.authorName,
        category: input.data.category,
        content: input.data.content,
      },
    });
    return mapSessionNote(row);
  }

  async findSessionNoteById(noteId: string) {
    const row = await prisma.trainingSessionNote.findUnique({
      where: { id: noteId },
    });
    if (!row) return null;
    return {
      ...mapSessionNote(row),
      clubId: row.clubId,
      teamId: row.teamId,
    };
  }

  async updateSessionNote(
    noteId: string,
    input: UpdateTrainingSessionNoteInput
  ): Promise<TrainingSessionNoteDTO> {
    const row = await prisma.trainingSessionNote.update({
      where: { id: noteId },
      data: {
        ...(input.category !== undefined ? { category: input.category } : {}),
        ...(input.content !== undefined ? { content: input.content } : {}),
        ...(input.isResolved !== undefined
          ? { isResolved: input.isResolved }
          : {}),
      },
    });
    return mapSessionNote(row);
  }

  async deleteSessionNote(noteId: string): Promise<void> {
    await prisma.trainingSessionNote.delete({ where: { id: noteId } });
  }

  async listCarryOverNotesByTeam(
    teamId: string,
    options?: { excludePlanId?: string; limit?: number }
  ): Promise<CarryOverNoteDTO[]> {
    const recentCutoff = new Date(Date.now() - 21 * 24 * 60 * 60 * 1000);
    const rows = await prisma.trainingSessionNote.findMany({
      where: {
        teamId,
        isResolved: false,
        ...(options?.excludePlanId
          ? { trainingPlanId: { not: options.excludePlanId } }
          : {}),
        OR: [
          { category: "NEXT_TIME" },
          {
            category: { in: ["SITUATION", "HEALTH_LOAD"] },
            createdAt: { gte: recentCutoff },
          },
        ],
      },
      include: {
        trainingPlan: {
          select: {
            title: true,
            eventId: true,
            event: {
              select: {
                title: true,
                startAt: true,
              },
            },
          },
        },
      },
      orderBy: [{ createdAt: "desc" }],
      take: options?.limit ?? 8,
    });

    return rows.map((r) => ({
      ...mapSessionNote(r),
      trainingPlanTitle: r.trainingPlan.title,
      eventId: r.trainingPlan.eventId,
      eventTitle: r.trainingPlan.event?.title ?? null,
      eventStartAt: r.trainingPlan.event?.startAt
        ? r.trainingPlan.event.startAt.toISOString()
        : null,
    }));
  }
}
