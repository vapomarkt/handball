import { describe, expect, it } from "vitest";
import { EventRepository } from "@/domain/adapters/event-repositories";
import {
  CreateTrainingPlanRecordInput,
  DutyRepository,
  TrainingRepository,
  UpdateTrainingPlanRecordInput,
} from "@/domain/adapters/m3-repositories";
import {
  MemberRepository,
  TeamRecord,
  TeamRepository,
} from "@/domain/adapters/repositories";
import { ViewerContext } from "@/domain/policies/rbac";
import { WorkDutyAssignmentDTO, WorkDutyDTO } from "@/domain/schemas/duty";
import { EventEntity } from "@/domain/schemas/event";
import { TeamMemberEntity } from "@/domain/schemas/member";
import {
  CarryOverNoteDTO,
  DrillDTO,
  TrainingBlockDTO,
  TrainingPlanDTO,
  TrainingSessionNoteDTO,
} from "@/domain/schemas/training";
import { DutyService } from "@/domain/services/duty-service";
import {
  aggregateTrainingEquipment,
  computeTrainingBalance,
  computeTrainingSchedule,
  evaluatePlayerCountFit,
  projectTrainingPlanForViewer,
} from "@/domain/services/training-helpers";
import { TrainingService } from "@/domain/services/training-service";
import { computeTeamWorkHoursSummary } from "@/domain/services/work-hours";

describe("Arbeitsstunden-Rechner (computeTeamWorkHoursSummary)", () => {
  it("berechnet geleistete, geplante und verbleibende Stunden gegen das Jahres-Soll korrekt", () => {
    const summary = computeTeamWorkHoursSummary(
      "team-h1",
      [
        { id: "m-1", firstName: "Lukas", lastName: "Hartmann", role: "PLAYER" },
        { id: "m-2", firstName: "Tim", lastName: "Schneider", role: "PLAYER" },
      ],
      [
        { memberId: "m-1", status: "COMPLETED", hoursCredit: 2.5 },
        { memberId: "m-1", status: "COMPLETED", hoursCredit: 1.5 },
        { memberId: "m-1", status: "ASSIGNED", hoursCredit: 2.0 },
        { memberId: "m-2", status: "SWAP_REQUESTED", hoursCredit: 2.0 },
      ],
      8
    );

    expect(summary.totalCompletedHours).toBe(4);
    expect(summary.totalPlannedHours).toBe(4);

    const lukas = summary.members.find((m) => m.memberId === "m-1")!;
    expect(lukas.completedHours).toBe(4);
    expect(lukas.plannedHours).toBe(2);
    expect(lukas.remainingHours).toBe(4);
    expect(lukas.fulfillmentPercent).toBe(50);

    const tim = summary.members.find((m) => m.memberId === "m-2")!;
    expect(tim.completedHours).toBe(0);
    expect(tim.plannedHours).toBe(2);
    expect(tim.remainingHours).toBe(8);
  });
});

describe("DutyService (Team-Delegation, Tauschbörse & RBAC)", () => {
  const lukas: TeamMemberEntity = {
    id: "m-lukas",
    clubId: "club-1",
    teamId: "team-h1",
    userId: "u-lukas",
    role: "PLAYER",
    firstName: "Lukas",
    lastName: "Hartmann",
    email: null,
    phone: null,
    jerseyNumber: 10,
    primaryPosition: "RM",
    secondaryPosition: null,
    throwingHand: "RIGHT",
    availabilityStatus: "FIT",
    teamRoles: [],
    isMinor: false,
    passNumber: null,
    injuryNote: null,
    emergencyContact: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  const hannah: TeamMemberEntity = {
    ...lukas,
    id: "m-hannah",
    teamId: "team-d1",
    userId: "u-hannah",
    firstName: "Hannah",
    lastName: "Berger",
  };

  const lukasViewer: ViewerContext = {
    userId: "u-lukas",
    email: "lukas@tsv.de",
    name: "Lukas Hartmann",
    memberships: [
      {
        memberId: "m-lukas",
        clubId: "club-1",
        teamId: "team-h1",
        role: "PLAYER",
      },
    ],
    linkedChildMemberIds: [],
    linkedChildTeamIds: [],
  };

  const hannahViewer: ViewerContext = {
    userId: "u-hannah",
    email: "hannah@tsv.de",
    name: "Hannah Berger",
    memberships: [
      {
        memberId: "m-hannah",
        clubId: "club-1",
        teamId: "team-d1",
        role: "PLAYER",
      },
    ],
    linkedChildMemberIds: [],
    linkedChildTeamIds: [],
  };

  it("setzt Team-Delegation (Herren 1 stellt Kampfgericht für Damen 1) durch", async () => {
    const delegatedDuty: WorkDutyDTO = {
      id: "duty-1",
      clubId: "club-1",
      teamId: null,
      teamName: null,
      matchdayId: "md-1",
      matchdayTitle: "Heimspieltag",
      eventId: null,
      scope: "CLUB_MATCHDAY",
      category: "TIMEKEEPER",
      title: "Kampfgericht Damen 1",
      description: null,
      startAt: null,
      endAt: null,
      hoursCredit: 2.5,
      requiresLicense: true,
      slotsNeeded: 1,
      assignedTeamId: "team-h1",
      assignedTeamName: "Herren 1",
      jerseySetId: null,
      jerseySet: null,
      assignments: [],
      openSlots: 1,
    };

    const teamRepo = {} as TeamRepository;
    const memberRepo = {
      findById: async (id: string) =>
        [lukas, hannah].find((m) => m.id === id) ?? null,
    } as unknown as MemberRepository;

    const dutyRepo: DutyRepository = {
      listMatchdaysByClub: async () => [],
      createMatchday: async () => ({}) as never,
      listDutiesByClub: async () => [delegatedDuty],
      findDutyById: async () => delegatedDuty,
      createDuty: async () => delegatedDuty,
      deleteDuty: async () => {},
      findAssignmentById: async () => null,
      createAssignment: async (input) => {
        const created: WorkDutyAssignmentDTO = {
          id: "a-1",
          dutyId: input.dutyId,
          assignedMemberId: input.assignedMemberId,
          assignedMemberFirstName: "Lukas",
          assignedMemberLastName: "Hartmann",
          assignedMemberUserId: "u-lukas",
          assignedMemberTeamName: "Herren 1",
          status: input.status,
          swapNote: null,
          completedAt: null,
        };
        delegatedDuty.assignments.push(created);
        delegatedDuty.openSlots = 0;
        return created;
      },
      updateAssignment: async () => ({}) as WorkDutyAssignmentDTO,
      listAssignmentsForTeamMembers: async () => [],
    };

    const service = new DutyService(teamRepo, memberRepo, dutyRepo);

    // Hannah (Damen 1) darf keinen an Herren 1 delegierten Dienst übernehmen -> 403
    await expect(
      service.claimSlot(hannahViewer, "club-1", "duty-1", {
        memberId: "m-hannah",
      })
    ).rejects.toMatchObject({ code: "FORBIDDEN", httpStatus: 403 });

    // Lukas (Herren 1) darf den Slot übernehmen -> OK
    const claimed = await service.claimSlot(lukasViewer, "club-1", "duty-1", {
      memberId: "m-lukas",
    });
    expect(claimed.assignedMemberId).toBe("m-lukas");
    expect(claimed.status).toBe("ASSIGNED");
  });
});

// ============================================================================
// Modulares Trainingsprogramm: Baukasten, Co-Trainer, Freigabe & Nachbereitung
// ============================================================================

function createInMemoryTrainingHarness() {
  const teamH1: TeamRecord = {
    id: "team-h1",
    clubId: "club-1",
    seasonId: "s-1",
    name: "Herren 1",
    category: "Aktive",
    gender: "MALE",
    leagueName: null,
  };
  const teamD1: TeamRecord = {
    id: "team-d1",
    clubId: "club-1",
    seasonId: "s-1",
    name: "Damen 1",
    category: "Aktive",
    gender: "FEMALE",
    leagueName: null,
  };

  const trainingEventH1: EventEntity = {
    id: "ev-train-1",
    clubId: "club-1",
    teamId: "team-h1",
    recurrenceId: null,
    venueId: null,
    venue: null,
    type: "TRAINING",
    title: "Dienstagstraining",
    description: null,
    startAt: new Date("2026-12-01T18:00:00.000Z"), // 19:00 Europe/Berlin
    endAt: new Date("2026-12-01T19:30:00.000Z"), // 20:30 Europe/Berlin (90 Min.)
    meetingAt: null,
    rsvpDeadlineAt: null,
    requireDeclineReason: false,
    isCancelled: false,
    matchDetails: null,
    trainingSummary: null,
    attendances: [],
  };

  const matchEventH1: EventEntity = {
    ...trainingEventH1,
    id: "ev-match-1",
    type: "MATCH",
    title: "Heimspiel vs SG Nord",
  };

  const trainingEventD1: EventEntity = {
    ...trainingEventH1,
    id: "ev-train-d1",
    teamId: "team-d1",
    title: "Damen-Training",
  };

  const drills: DrillDTO[] = [];
  const blocks: TrainingBlockDTO[] = [];
  const plans: TrainingPlanDTO[] = [];
  const notes: Array<
    TrainingSessionNoteDTO & { clubId: string; teamId: string }
  > = [];

  let seq = 1;
  const nextId = (prefix: string) => `${prefix}-${seq++}`;

  const teamRepo = {
    findById: async (id: string) =>
      [teamH1, teamD1].find((t) => t.id === id) ?? null,
  } as unknown as TeamRepository;

  const eventRepo = {
    findById: async (id: string) =>
      [trainingEventH1, matchEventH1, trainingEventD1].find(
        (e) => e.id === id
      ) ?? null,
  } as unknown as EventRepository;

  const trainingRepo: TrainingRepository = {
    listDrills: async (clubId, teamId) =>
      drills.filter(
        (d) => d.clubId === clubId && (d.teamId === null || d.teamId === teamId)
      ),
    findDrillById: async (id) => drills.find((d) => d.id === id) ?? null,
    createDrill: async (clubId, teamId, _userId, input) => {
      const now = new Date().toISOString();
      const created: DrillDTO = {
        id: nextId("drill"),
        clubId,
        teamId,
        scope: teamId === null ? "CLUB" : "TEAM",
        ownerTeamName: teamId === "team-h1" ? "Herren 1" : null,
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
        tacticPlayId: input.tacticPlayId ?? null,
        tacticPlayTitle: null,
        createdAt: now,
        updatedAt: now,
      };
      drills.push(created);
      return created;
    },
    updateDrill: async (drillId, teamId, _userId, input) => {
      const idx = drills.findIndex((d) => d.id === drillId);
      const cur = drills[idx]!;
      const nextTeamId = teamId === undefined ? cur.teamId : teamId;
      const updated: DrillDTO = {
        ...cur,
        teamId: nextTeamId,
        scope: nextTeamId === null ? "CLUB" : "TEAM",
        title: input.title ?? cur.title,
        description:
          input.description !== undefined ? input.description : cur.description,
        coachingPoints:
          input.coachingPoints !== undefined
            ? input.coachingPoints
            : cur.coachingPoints,
        durationMinutes: input.durationMinutes ?? cur.durationMinutes,
        updatedAt: new Date().toISOString(),
      };
      drills[idx] = updated;
      return updated;
    },
    deleteDrill: async (id) => {
      const idx = drills.findIndex((d) => d.id === id);
      if (idx >= 0) drills.splice(idx, 1);
    },

    listBlocks: async (clubId, teamId) =>
      blocks.filter(
        (b) => b.clubId === clubId && (b.teamId === null || b.teamId === teamId)
      ),
    findBlockById: async (id) => blocks.find((b) => b.id === id) ?? null,
    createBlock: async (clubId, teamId, _userId, input) => {
      const now = new Date().toISOString();
      const created: TrainingBlockDTO = {
        id: nextId("blk"),
        clubId,
        teamId,
        scope: teamId === null ? "CLUB" : "TEAM",
        ownerTeamName: teamId === "team-h1" ? "Herren 1" : null,
        title: input.title,
        description: input.description ?? null,
        phase: input.phase,
        tags: input.tags,
        items: input.items,
        totalDurationMinutes: input.items.reduce(
          (s, i) => s + i.durationMinutes,
          0
        ),
        aggregatedEquipment: aggregateTrainingEquipment([
          {
            id: "tmp",
            title: input.title,
            phase: input.phase,
            exercises: input.items,
          },
        ]),
        createdAt: now,
        updatedAt: now,
      };
      blocks.push(created);
      return created;
    },
    updateBlock: async (blockId, teamId, _userId, input) => {
      const idx = blocks.findIndex((b) => b.id === blockId);
      const cur = blocks[idx]!;
      const items = input.items ?? cur.items;
      const nextTeamId = teamId === undefined ? cur.teamId : teamId;
      const updated: TrainingBlockDTO = {
        ...cur,
        teamId: nextTeamId,
        scope: nextTeamId === null ? "CLUB" : "TEAM",
        title: input.title ?? cur.title,
        items,
        totalDurationMinutes: items.reduce((s, i) => s + i.durationMinutes, 0),
        updatedAt: new Date().toISOString(),
      };
      blocks[idx] = updated;
      return updated;
    },
    deleteBlock: async (id) => {
      const idx = blocks.findIndex((b) => b.id === id);
      if (idx >= 0) blocks.splice(idx, 1);
    },

    listTrainingPlansByTeam: async (clubId, teamId, options) => {
      return plans
        .filter((p) => {
          if (p.clubId !== clubId) return false;
          if (options.mode === "templates") {
            return (
              p.isTemplate &&
              (p.teamId === teamId ||
                (options.includeClubTemplates && p.scope === "CLUB"))
            );
          }
          if (options.mode === "sessions") {
            return (
              !p.isTemplate &&
              p.teamId === teamId &&
              (!options.onlyShared || p.isSharedWithTeam)
            );
          }
          if (options.onlyShared) {
            return !p.isTemplate && p.teamId === teamId && p.isSharedWithTeam;
          }
          return (
            p.teamId === teamId ||
            (options.includeClubTemplates && p.isTemplate && p.scope === "CLUB")
          );
        })
        .map((p) => ({
          ...p,
          sessionNotes: notes.filter((n) => n.trainingPlanId === p.id),
        }));
    },
    findTrainingPlanById: async (id) => {
      const p = plans.find((x) => x.id === id);
      if (!p) return null;
      return {
        ...p,
        sessionNotes: notes.filter((n) => n.trainingPlanId === p.id),
      };
    },
    findTrainingPlanByEventId: async (eventId) => {
      const p = plans.find((x) => x.eventId === eventId);
      if (!p) return null;
      return {
        ...p,
        sessionNotes: notes.filter((n) => n.trainingPlanId === p.id),
      };
    },
    createTrainingPlan: async (input: CreateTrainingPlanRecordInput) => {
      const now = new Date().toISOString();
      const created: TrainingPlanDTO = {
        id: nextId("plan"),
        clubId: input.clubId,
        teamId: input.teamId,
        ownerTeamName: input.teamId === "team-h1" ? "Herren 1" : "Damen 1",
        canEdit: true,
        eventId: input.eventId,
        event: input.eventId
          ? {
              id: input.eventId,
              title: "Dienstagstraining",
              startAt: trainingEventH1.startAt.toISOString(),
              endAt: trainingEventH1.endAt!.toISOString(),
              venueName: "Sporthalle Nord",
              isCancelled: false,
            }
          : null,
        sourceTemplateId: input.sourceTemplateId,
        isTemplate: input.isTemplate,
        scope: input.scope,
        status: input.status,
        title: input.title,
        focus: input.focus,
        tags: input.tags,
        intensity: input.intensity,
        hallSpace: input.hallSpace,
        targetDurationMinutes: input.targetDurationMinutes,
        totalPlannedMinutes: input.blocks.reduce(
          (s, b) =>
            s + b.exercises.reduce((es, e) => es + e.durationMinutes, 0),
          0
        ),
        blocks: input.blocks,
        phases: input.phases,
        aggregatedEquipment: aggregateTrainingEquipment(input.blocks),
        isSharedWithTeam: input.isSharedWithTeam,
        sharedAt: input.sharedAt ? input.sharedAt.toISOString() : null,
        teamNotice: input.teamNotice,
        coachPrepNotes: input.coachPrepNotes,
        updatedByName: input.updatedByName,
        completedAt: input.completedAt ? input.completedAt.toISOString() : null,
        sessionRating: input.sessionRating,
        sessionNotes: [],
        createdAt: now,
        updatedAt: now,
      };
      plans.push(created);
      return created;
    },
    updateTrainingPlan: async (
      planId: string,
      input: UpdateTrainingPlanRecordInput
    ) => {
      const idx = plans.findIndex((p) => p.id === planId);
      const cur = plans[idx]!;
      const nextBlocks = input.blocks ?? cur.blocks;
      const updated: TrainingPlanDTO = {
        ...cur,
        title: input.title ?? cur.title,
        focus: input.focus !== undefined ? input.focus : cur.focus,
        scope: input.scope ?? cur.scope,
        status: input.status ?? cur.status,
        tags: input.tags ?? cur.tags,
        blocks: nextBlocks,
        phases: input.phases ?? cur.phases,
        totalPlannedMinutes: nextBlocks.reduce(
          (s, b) =>
            s + b.exercises.reduce((es, e) => es + e.durationMinutes, 0),
          0
        ),
        aggregatedEquipment: aggregateTrainingEquipment(nextBlocks),
        isSharedWithTeam: input.isSharedWithTeam ?? cur.isSharedWithTeam,
        sharedAt:
          input.sharedAt !== undefined
            ? input.sharedAt
              ? input.sharedAt.toISOString()
              : null
            : cur.sharedAt,
        teamNotice:
          input.teamNotice !== undefined ? input.teamNotice : cur.teamNotice,
        coachPrepNotes:
          input.coachPrepNotes !== undefined
            ? input.coachPrepNotes
            : cur.coachPrepNotes,
        updatedByName: input.updatedByName,
        completedAt:
          input.completedAt !== undefined
            ? input.completedAt
              ? input.completedAt.toISOString()
              : null
            : cur.completedAt,
        sessionRating:
          input.sessionRating !== undefined
            ? input.sessionRating
            : cur.sessionRating,
        sessionNotes: notes.filter((n) => n.trainingPlanId === planId),
        updatedAt: new Date().toISOString(),
      };
      plans[idx] = updated;
      return updated;
    },
    deleteTrainingPlan: async (id) => {
      const idx = plans.findIndex((p) => p.id === id);
      if (idx >= 0) plans.splice(idx, 1);
    },

    createSessionNote: async (input) => {
      const now = new Date().toISOString();
      const created = {
        id: nextId("note"),
        clubId: input.clubId,
        teamId: input.teamId,
        trainingPlanId: input.trainingPlanId,
        authorUserId: input.authorUserId,
        authorName: input.authorName,
        category: input.data.category,
        content: input.data.content,
        isResolved: false,
        createdAt: now,
        updatedAt: now,
      };
      notes.push(created);
      return created;
    },
    findSessionNoteById: async (noteId) =>
      notes.find((n) => n.id === noteId) ?? null,
    updateSessionNote: async (noteId, input) => {
      const idx = notes.findIndex((n) => n.id === noteId);
      const cur = notes[idx]!;
      const updated = {
        ...cur,
        category: input.category ?? cur.category,
        content: input.content ?? cur.content,
        isResolved: input.isResolved ?? cur.isResolved,
        updatedAt: new Date().toISOString(),
      };
      notes[idx] = updated;
      return updated;
    },
    deleteSessionNote: async (noteId) => {
      const idx = notes.findIndex((n) => n.id === noteId);
      if (idx >= 0) notes.splice(idx, 1);
    },
    listCarryOverNotesByTeam: async (teamId, opts) => {
      const result: CarryOverNoteDTO[] = notes
        .filter(
          (n) =>
            n.teamId === teamId &&
            !n.isResolved &&
            n.trainingPlanId !== opts?.excludePlanId &&
            (n.category === "NEXT_TIME" ||
              n.category === "SITUATION" ||
              n.category === "HEALTH_LOAD")
        )
        .map((n) => {
          const p = plans.find((x) => x.id === n.trainingPlanId);
          return {
            ...n,
            trainingPlanTitle: p?.title ?? "",
            eventId: p?.eventId ?? null,
            eventTitle: p?.event?.title ?? null,
            eventStartAt: p?.event?.startAt ?? null,
          };
        });
      return result;
    },
  };

  const coachH1: ViewerContext = {
    userId: "u-coach-h1",
    email: "coach@tsv.de",
    name: "Jan Trainer",
    memberships: [
      {
        memberId: "m-coach-h1",
        clubId: "club-1",
        teamId: "team-h1",
        role: "COACH",
      },
    ],
    linkedChildMemberIds: [],
    linkedChildTeamIds: [],
  };

  const coCoachH1: ViewerContext = {
    userId: "u-co-h1",
    email: "co@tsv.de",
    name: "Sven Co-Trainer",
    memberships: [
      {
        memberId: "m-co-h1",
        clubId: "club-1",
        teamId: "team-h1",
        role: "ASSISTANT_COACH",
      },
    ],
    linkedChildMemberIds: [],
    linkedChildTeamIds: [],
  };

  const coachD1: ViewerContext = {
    userId: "u-coach-d1",
    email: "coach-d1@tsv.de",
    name: "Lena Damen-Trainerin",
    memberships: [
      {
        memberId: "m-coach-d1",
        clubId: "club-1",
        teamId: "team-d1",
        role: "COACH",
      },
    ],
    linkedChildMemberIds: [],
    linkedChildTeamIds: [],
  };

  const playerH1: ViewerContext = {
    userId: "u-p",
    email: "p@tsv.de",
    name: "Max Spieler",
    memberships: [
      {
        memberId: "m-p",
        clubId: "club-1",
        teamId: "team-h1",
        role: "PLAYER",
      },
    ],
    linkedChildMemberIds: [],
    linkedChildTeamIds: [],
  };

  const service = new TrainingService(teamRepo, trainingRepo, eventRepo);

  return {
    service,
    coachH1,
    coCoachH1,
    coachD1,
    playerH1,
    trainingEventH1,
    matchEventH1,
    trainingEventD1,
  };
}

describe("TrainingService (Baukasten, Co-Trainer, Team-Freigabe & Nachbereitung)", () => {
  it("erlaubt 3-stufiges Speichern (Übung, Block, Vorlage) und schützt fremde Vereinsvorlagen vor Bearbeitung", async () => {
    const { service, coachH1, coachD1, trainingEventD1 } =
      createInMemoryTrainingHarness();

    // Ebene 1: Übung erstellen & bearbeiten
    const drill = await service.createDrill(coachH1, "team-h1", {
      title: "1-gegen-1 Körpertäuschung",
      phase: "TECHNIQUE",
      durationMinutes: 15,
      coachingPoints: "Erster Schritt explosiv am Verteidiger vorbei",
      minPlayers: 6,
      maxPlayers: 14,
      hallSpace: "HALF_COURT",
      equipment: "8 Bälle, 4 Hütchen",
      tags: ["1-gegen-1", "Wurftraining"],
      scope: "CLUB",
    });
    expect(drill.scope).toBe("CLUB");

    const updatedDrill = await service.updateDrill(coachH1, "team-h1", drill.id, {
      durationMinutes: 20,
    });
    expect(updatedDrill.durationMinutes).toBe(20);

    // Ebene 2: Übungsblock erstellen
    const block = await service.createBlock(coachH1, "team-h1", {
      title: "Technik-Block 1-gegen-1",
      phase: "TECHNIQUE",
      scope: "CLUB",
      items: [
        {
          id: "ex-1",
          title: updatedDrill.title,
          phase: "TECHNIQUE",
          durationMinutes: 20,
          drillId: updatedDrill.id,
          equipment: updatedDrill.equipment,
          coachingPoints: updatedDrill.coachingPoints,
        },
      ],
    });
    expect(block.totalDurationMinutes).toBe(20);
    expect(block.aggregatedEquipment).toEqual(["8 Bälle", "4 Hütchen"]);

    // Ebene 3: Vereinsweite Vorlage von Herren 1
    const clubTemplate = await service.createTrainingPlan(coachH1, "team-h1", {
      title: "Vereins-Standard 90 Min.",
      focus: "1-gegen-1 & Abschluss",
      isTemplate: true,
      scope: "CLUB",
      targetDurationMinutes: 90,
      blocks: [
        {
          id: "b-1",
          title: block.title,
          phase: block.phase,
          sourceBlockId: block.id,
          exercises: block.items,
        },
      ],
    });
    expect(clubTemplate.isTemplate).toBe(true);
    expect(clubTemplate.scope).toBe("CLUB");

    // Damen-Trainerin sieht die Vereinsvorlage mit canEdit = false
    const d1Templates = await service.listTrainingPlans(
      coachD1,
      "team-d1",
      "templates"
    );
    expect(d1Templates).toHaveLength(1);
    expect(d1Templates[0].canEdit).toBe(false);

    // Damen-Trainerin darf fremde Vereinsvorlage NICHT bearbeiten -> 403
    await expect(
      service.updateTrainingPlan(coachD1, "team-d1", clubTemplate.id, {
        title: "Fremd geändert",
      })
    ).rejects.toMatchObject({ code: "FORBIDDEN", httpStatus: 403 });

    // Damen-Trainerin DARF sie aber auf ihr eigenes Training anwenden (Snapshot)
    const appliedD1 = await service.applyPlanToEvent(
      coachD1,
      "team-d1",
      clubTemplate.id,
      { eventId: trainingEventD1.id }
    );
    expect(appliedD1.teamId).toBe("team-d1");
    expect(appliedD1.isTemplate).toBe(false);
    expect(appliedD1.isSharedWithTeam).toBe(false);
  });

  it("wendet Vorlage auf Training an, lehnt Punktspiel ab und filtert interne Trainer-/Nachbereitungsnotizen für Spieler strikt heraus", async () => {
    const {
      service,
      coachH1,
      coCoachH1,
      playerH1,
      trainingEventH1,
      matchEventH1,
    } = createInMemoryTrainingHarness();

    const tpl = await service.createTrainingPlan(coachH1, "team-h1", {
      title: "6:0-Abwehr & Tempo",
      focus: "Verschieben und 1. Welle",
      isTemplate: true,
      scope: "TEAM",
      targetDurationMinutes: 90,
      teamNotice: "Bitte Laufschuhe für draußen einpacken!",
      coachPrepNotes: "Intern: Sven übernimmt Torwart-Station",
      blocks: [
        {
          id: "b-1",
          title: "Abwehr-Block",
          phase: "TACTICS",
          assignedCoachMemberId: "m-co-h1",
          assignedCoachName: "Sven Co-Trainer",
          coachNotes: "Intern: Fokus auf Halblinks",
          exercises: [
            {
              id: "ex-1",
              title: "6:0 Verschieben",
              phase: "TACTICS",
              durationMinutes: 25,
              description: "4-gegen-4 auf ein Tor.",
              coachingPoints: "Intern: Nicht zu früh springen",
              variations: "Intern: Bei 8 Spielern 3-gegen-3",
              equipment: "Leibchen, 6 Bälle",
            },
          ],
        },
      ],
    });

    // Punktspiel darf kein Trainingsprogramm erhalten -> 400
    await expect(
      service.applyPlanToEvent(coachH1, "team-h1", tpl.id, {
        eventId: matchEventH1.id,
      })
    ).rejects.toMatchObject({ code: "VALIDATION_ERROR", httpStatus: 400 });

    // Auf echtes Training anwenden (Standard: noch NICHT veröffentlicht)
    const session = await service.applyPlanToEvent(coachH1, "team-h1", tpl.id, {
      eventId: trainingEventH1.id,
    });
    expect(session.isSharedWithTeam).toBe(false);
    expect(session.targetDurationMinutes).toBe(90);

    // Spieler sieht unveröffentlichtes Training NICHT
    const playerBefore = await service.getEventTrainingPlan(
      playerH1,
      "team-h1",
      trainingEventH1.id
    );
    expect(playerBefore.plan).toBeNull();
    expect(playerBefore.carryOverNotes).toEqual([]);

    // Co-Trainer ergänzt Nachbereitungs-Anmerkung (besondere Situation + Mitnahme)
    const note = await service.createSessionNote(
      coCoachH1,
      "team-h1",
      session.id,
      {
        category: "NEXT_TIME",
        content: "Rückzugsverhalten nach Ballverlust beim nächsten Mal wiederholen",
      }
    );
    expect(note.authorName).toBe("Sven Co-Trainer");

    // Spieler darf keine Anmerkungen anlegen -> 403
    await expect(
      service.createSessionNote(playerH1, "team-h1", session.id, {
        category: "GENERAL",
        content: "Verboten",
      })
    ).rejects.toMatchObject({ code: "FORBIDDEN", httpStatus: 403 });

    // Trainer veröffentlicht das Training fürs Team
    await service.updateTrainingPlan(coachH1, "team-h1", session.id, {
      isSharedWithTeam: true,
      status: "COMPLETED",
      sessionRating: 4,
    });

    // Spieler sieht jetzt das Training – aber STRIKT OHNE interne Trainer- & Nachbereitungsdaten!
    const playerAfter = await service.getEventTrainingPlan(
      playerH1,
      "team-h1",
      trainingEventH1.id
    );
    expect(playerAfter.plan).not.toBeNull();
    expect(playerAfter.plan!.title).toBe("6:0-Abwehr & Tempo");
    expect(playerAfter.plan!.teamNotice).toBe(
      "Bitte Laufschuhe für draußen einpacken!"
    );
    expect(playerAfter.plan!.coachPrepNotes).toBeNull();
    expect(playerAfter.plan!.sessionRating).toBeNull();
    expect(playerAfter.plan!.sessionNotes).toEqual([]);
    expect(playerAfter.plan!.blocks[0].coachNotes).toBeNull();
    expect(playerAfter.plan!.blocks[0].exercises[0].coachingPoints).toBeNull();
    expect(playerAfter.plan!.blocks[0].exercises[0].variations).toBeNull();
    expect(playerAfter.plan!.blocks[0].exercises[0].description).toBe(
      "4-gegen-4 auf ein Tor."
    );

    // Trainer sieht im anderen Termin die offene Mitnahme-Notiz!
    const carryOver = await service.listCarryOverNotes(coachH1, "team-h1");
    expect(carryOver).toHaveLength(1);
    expect(carryOver[0].category).toBe("NEXT_TIME");

    // Als erledigt markieren -> verschwindet aus Carry-Over
    await service.updateSessionNote(coachH1, "team-h1", session.id, note.id, {
      isResolved: true,
    });
    const carryOverAfter = await service.listCarryOverNotes(coachH1, "team-h1");
    expect(carryOverAfter).toHaveLength(0);
  });

  it("lädt das Handball-Starterpaket idempotent (keine Duplikate beim zweiten Aufruf)", async () => {
    const { service, coachH1, playerH1 } = createInMemoryTrainingHarness();

    await expect(
      service.importStarterPack(playerH1, "team-h1", { scope: "CLUB" })
    ).rejects.toMatchObject({ code: "FORBIDDEN", httpStatus: 403 });

    const first = await service.importStarterPack(coachH1, "team-h1", {
      scope: "CLUB",
    });
    expect(first.drillsCreated).toBe(8);
    expect(first.blocksCreated).toBe(3);
    expect(first.templatesCreated).toBe(1);

    const second = await service.importStarterPack(coachH1, "team-h1", {
      scope: "CLUB",
    });
    expect(second.drillsCreated).toBe(0);
    expect(second.blocksCreated).toBe(0);
    expect(second.templatesCreated).toBe(0);
  });
});

describe("Pure Training Helpers (Uhrzeiten, Material, Spielerzahl & 6-Wochen-Balance)", () => {
  it("berechnet Live-Uhrzeiten, Material-Checkliste, Spielerzahl-Warnung und Trainings-Balance korrekt", () => {
    const blocks = [
      {
        id: "b1",
        title: "Warmup",
        phase: "WARMUP" as const,
        exercises: [
          {
            id: "e1",
            title: "Pass-Warmup",
            phase: "WARMUP" as const,
            durationMinutes: 15,
            equipment: "8 Bälle, 4 Hütchen",
            minPlayers: 6,
            tags: ["Koordination"],
          },
        ],
      },
      {
        id: "b2",
        title: "Abwehr",
        phase: "TACTICS" as const,
        exercises: [
          {
            id: "e2",
            title: "6:0 Kooperation",
            phase: "TACTICS" as const,
            durationMinutes: 30,
            equipment: "4 Hütchen, Leibchen (2 Farben)",
            minPlayers: 12,
            tags: ["6:0-Abwehr"],
          },
        ],
      },
    ];

    // 18:00 UTC im Dezember = 19:00 Europe/Berlin
    const schedule = computeTrainingSchedule(
      blocks,
      "2026-12-01T18:00:00.000Z",
      "Europe/Berlin"
    );
    expect(schedule[0].clockRange).toBe("19:00–19:15");
    expect(schedule[1].clockRange).toBe("19:15–19:45");

    // Material-Deduplizierung (4 Hütchen nicht doppelt)
    const equipment = aggregateTrainingEquipment(blocks);
    expect(equipment).toEqual(["8 Bälle", "4 Hütchen", "Leibchen (2 Farben)"]);

    // Spielerzahl-Check gegen 9 Zusagen -> warnt bei 6:0 Kooperation (min 12)
    const warnings = evaluatePlayerCountFit(blocks, 9);
    expect(warnings).toHaveLength(1);
    expect(warnings[0].exerciseTitle).toBe("6:0 Kooperation");

    // 6-Wochen-Themen-Balance
    const now = new Date("2026-12-05T12:00:00.000Z");
    const samplePlan: TrainingPlanDTO = {
      id: "p1",
      clubId: "c1",
      teamId: "t1",
      ownerTeamName: "Herren 1",
      canEdit: true,
      eventId: "ev1",
      event: {
        id: "ev1",
        title: "Training",
        startAt: "2026-12-01T18:00:00.000Z",
        endAt: "2026-12-01T19:30:00.000Z",
        venueName: "Halle",
        isCancelled: false,
      },
      sourceTemplateId: null,
      isTemplate: false,
      scope: "TEAM",
      status: "COMPLETED",
      title: "Dienstag",
      focus: null,
      tags: ["6:0-Abwehr"],
      intensity: "MEDIUM",
      hallSpace: null,
      targetDurationMinutes: 90,
      totalPlannedMinutes: 45,
      blocks,
      phases: [],
      aggregatedEquipment: equipment,
      isSharedWithTeam: false,
      sharedAt: null,
      teamNotice: null,
      coachPrepNotes: "Privat",
      updatedByName: "Trainer",
      completedAt: "2026-12-01T20:00:00.000Z",
      sessionRating: 5,
      sessionNotes: [],
      createdAt: "2026-12-01T10:00:00.000Z",
      updatedAt: "2026-12-01T10:00:00.000Z",
    };

    const balance = computeTrainingBalance([samplePlan], now, 42);
    expect(balance.sessionsAnalyzed).toBe(1);
    expect(balance.completedSessions).toBe(1);
    expect(balance.averageMinutes).toBe(45);
    expect(balance.topTags.map((t) => t.tag)).toContain("6:0-Abwehr");
    expect(balance.neglectedCoreTags).toContain("Gegenstoß");

    // Projektion für Nicht-Trainer gibt null zurück, da isSharedWithTeam = false
    expect(projectTrainingPlanForViewer(samplePlan, false)).toBeNull();
  });
});
