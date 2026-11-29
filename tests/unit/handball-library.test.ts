import { describe, expect, it } from "vitest";
import type { EventRepository } from "@/domain/adapters/event-repositories";
import type {
  CreateTrainingPlanRecordInput,
  TrainingRepository,
  UpdateTrainingPlanRecordInput,
} from "@/domain/adapters/m3-repositories";
import type { TacticRepository } from "@/domain/adapters/m4-repositories";
import type { TeamRecord, TeamRepository } from "@/domain/adapters/repositories";
import {
  filterLibraryBlocks,
  filterLibraryDrills,
  filterLibraryTemplates,
  HANDBALL_LIBRARY_BLOCKS,
  HANDBALL_LIBRARY_DRILLS,
  HANDBALL_LIBRARY_PACKS,
  HANDBALL_LIBRARY_TACTIC_PLAYS,
  HANDBALL_LIBRARY_TEMPLATES,
  LIBRARY_BLOCK_BY_KEY,
  LIBRARY_DRILL_BY_KEY,
  LIBRARY_TEMPLATE_BY_KEY,
  libraryDrillToCreateInput,
} from "@/domain/data/handball-library";
import type { ViewerContext } from "@/domain/policies/rbac";
import type { EventEntity } from "@/domain/schemas/event";
import {
  CreateTacticPlaySchema,
  TacticBoardDataSchema,
  type TacticPlayDTO,
} from "@/domain/schemas/tactic";
import {
  CreateDrillSchema,
  type CarryOverNoteDTO,
  type DrillDTO,
  type TrainingBlockDTO,
  type TrainingPlanDTO,
  type TrainingSessionNoteDTO,
} from "@/domain/schemas/training";
import { mapLeagueAgeGroupToLibraryTier } from "@/domain/schemas/training-library";
import { TacticService } from "@/domain/services/tactic-service";
import {
  aggregateEquipmentFromExercises,
  aggregateTrainingEquipment,
  computeBlocksTotalMinutes,
  projectTrainingPlanForViewer,
} from "@/domain/services/training-helpers";
import { TrainingService } from "@/domain/services/training-service";

describe("Handball-Praxisbibliothek – Datenintegrität, Schemas & Aufbauskizzen", () => {
  it("validiert alle 60 Übungen gegen CreateDrillSchema inkl. mehrstufiger Handballfeld-Aufbauskizzen", () => {
    expect(HANDBALL_LIBRARY_DRILLS.length).toBe(60);

    const keys = new Set<string>();
    for (const drill of HANDBALL_LIBRARY_DRILLS) {
      expect(keys.has(drill.catalogKey), `Doppelter catalogKey: ${drill.catalogKey}`).toBe(false);
      keys.add(drill.catalogKey);

      const drillParsed = CreateDrillSchema.safeParse(
        libraryDrillToCreateInput(drill, "CLUB")
      );
      expect(
        drillParsed.success,
        `Übung ${drill.catalogKey} ungültig: ${JSON.stringify(drillParsed.success ? null : drillParsed.error.flatten())}`
      ).toBe(true);

      const boardParsed = TacticBoardDataSchema.safeParse(drill.diagramData);
      expect(
        boardParsed.success,
        `Diagramm für ${drill.catalogKey} ungültig`
      ).toBe(true);
      expect(drill.diagramData.keyframes.length).toBeGreaterThanOrEqual(2);
      expect(drill.ageTiers.length).toBeGreaterThan(0);
      expect(drill.coachingPoints.length).toBeGreaterThan(10);
      expect(drill.variations.length).toBeGreaterThan(10);
    }
  });

  it("validiert alle 14 Blöcke, 10 Vorlagen und 8 Themenpakete auf konsistente Referenzen", () => {
    expect(HANDBALL_LIBRARY_BLOCKS.length).toBe(14);
    expect(HANDBALL_LIBRARY_TEMPLATES.length).toBe(10);
    expect(HANDBALL_LIBRARY_PACKS.length).toBe(8);

    const blockKeys = new Set<string>();
    for (const block of HANDBALL_LIBRARY_BLOCKS) {
      expect(blockKeys.has(block.catalogKey)).toBe(false);
      blockKeys.add(block.catalogKey);
      expect(block.drills.length).toBeGreaterThanOrEqual(2);
      for (const ref of block.drills) {
        expect(
          LIBRARY_DRILL_BY_KEY.has(ref.drillKey),
          `Block ${block.catalogKey} referenziert unbekannte Übung ${ref.drillKey}`
        ).toBe(true);
      }
    }

    const templateKeys = new Set<string>();
    for (const tpl of HANDBALL_LIBRARY_TEMPLATES) {
      expect(templateKeys.has(tpl.catalogKey)).toBe(false);
      templateKeys.add(tpl.catalogKey);
      expect(tpl.blockKeys.length).toBeGreaterThanOrEqual(2);
      for (const bk of tpl.blockKeys) {
        expect(
          LIBRARY_BLOCK_BY_KEY.has(bk),
          `Vorlage ${tpl.catalogKey} referenziert unbekannten Block ${bk}`
        ).toBe(true);
      }
    }

    const packIds = new Set<string>();
    for (const pack of HANDBALL_LIBRARY_PACKS) {
      expect(packIds.has(pack.packId)).toBe(false);
      packIds.add(pack.packId);
      for (const dk of pack.drillKeys) {
        expect(LIBRARY_DRILL_BY_KEY.has(dk)).toBe(true);
      }
      for (const bk of pack.blockKeys) {
        expect(LIBRARY_BLOCK_BY_KEY.has(bk)).toBe(true);
      }
      for (const tk of pack.templateKeys) {
        expect(LIBRARY_TEMPLATE_BY_KEY.has(tk)).toBe(true);
      }
    }
  });

  it("validiert alle 12 kuratierten Playbook-Vorlagen gegen CreateTacticPlaySchema", () => {
    expect(HANDBALL_LIBRARY_TACTIC_PLAYS.length).toBe(12);

    const playKeys = new Set<string>();
    for (const play of HANDBALL_LIBRARY_TACTIC_PLAYS) {
      expect(playKeys.has(play.catalogKey)).toBe(false);
      playKeys.add(play.catalogKey);

      const parsed = CreateTacticPlaySchema.safeParse({
        title: play.title,
        description: play.description,
        category: play.category,
        courtMode: play.courtMode,
        boardData: play.boardData,
        tags: [...play.tags],
        isSharedWithTeam: false,
        catalogKey: play.catalogKey,
      });
      expect(
        parsed.success,
        `Playbook-Vorlage ${play.catalogKey} ungültig`
      ).toBe(true);
      expect(play.boardData.keyframes.length).toBeGreaterThanOrEqual(2);
    }
  });

  it("ordnet Team-Altersklassen korrekt zu und filtert nach Schule, Praxis-Kontext und Suchbegriff", () => {
    expect(mapLeagueAgeGroupToLibraryTier("YOUTH_F_MINI")).toBe("MINIS_E");
    expect(mapLeagueAgeGroupToLibraryTier("YOUTH_E")).toBe("MINIS_E");
    expect(mapLeagueAgeGroupToLibraryTier("YOUTH_D")).toBe("YOUTH_DC");
    expect(mapLeagueAgeGroupToLibraryTier("YOUTH_C")).toBe("YOUTH_DC");
    expect(mapLeagueAgeGroupToLibraryTier("YOUTH_B")).toBe("YOUTH_BA");
    expect(mapLeagueAgeGroupToLibraryTier("YOUTH_A")).toBe("YOUTH_BA");
    expect(mapLeagueAgeGroupToLibraryTier("ADULT")).toBe("ADULT");
    expect(mapLeagueAgeGroupToLibraryTier("SENIOR")).toBe("ADULT");
    expect(mapLeagueAgeGroupToLibraryTier(null)).toBeNull();

    const danish = filterLibraryDrills({ methodology: "DANISH" });
    expect(danish.length).toBeGreaterThanOrEqual(12);
    expect(danish.every((d) => d.methodology === "DANISH")).toBe(true);

    const prevention = filterLibraryDrills({
      practiceContext: "INJURY_PREVENTION",
    });
    expect(prevention.length).toBeGreaterThanOrEqual(4);

    const eight = filterLibraryDrills({ query: "Dänische Acht" });
    expect(eight.some((d) => d.catalogKey === "warmup-daenische-acht")).toBe(
      true
    );

    const smallBlocks = filterLibraryBlocks({ practiceContext: "SMALL_GROUP" });
    expect(smallBlocks.length).toBeGreaterThanOrEqual(5);

    const youthTemplates = filterLibraryTemplates({ ageTier: "MINIS_E" });
    expect(youthTemplates.length).toBeGreaterThanOrEqual(1);
  });
});

function createInMemoryHarness() {
  const team: TeamRecord = {
    id: "team-h1",
    clubId: "club-1",
    seasonId: "season-1",
    name: "Herren 1",
    category: "Aktive",
    ageGroup: "ADULT",
    gender: "MALE",
    usesResin: true,
    leagueId: null,
    leagueName: "Oberliga",
    leagueGroupTeamId: null,
  };

  const trainingEvent: EventEntity = {
    id: "ev-training-1",
    clubId: "club-1",
    teamId: "team-h1",
    recurrenceId: null,
    venueId: null,
    type: "TRAINING",
    title: "Dienstagstraining",
    description: null,
    startAt: new Date("2026-12-02T18:00:00.000Z"),
    endAt: new Date("2026-12-02T19:30:00.000Z"),
    meetingAt: null,
    rsvpDeadlineAt: null,
    requireDeclineReason: false,
    isCancelled: false,
    venue: null,
    matchDetails: null,
    attendances: [],
  };

  const matchEvent: EventEntity = {
    ...trainingEvent,
    id: "ev-match-1",
    type: "MATCH",
    title: "Punktspiel",
  };

  const drills: DrillDTO[] = [];
  const blocks: TrainingBlockDTO[] = [];
  const plans: TrainingPlanDTO[] = [];
  const plays: TacticPlayDTO[] = [];
  let seq = 1;

  const teamRepo = {
    findById: async (id: string) => (id === team.id ? team : null),
  } as unknown as TeamRepository;

  const eventRepo = {
    findById: async (id: string) =>
      id === trainingEvent.id
        ? trainingEvent
        : id === matchEvent.id
          ? matchEvent
          : null,
  } as unknown as EventRepository;

  const trainingRepo: TrainingRepository = {
    listDrills: async (clubId, teamId) =>
      drills.filter(
        (d) => d.clubId === clubId && (d.teamId === null || d.teamId === teamId)
      ),
    findDrillById: async (id) => drills.find((d) => d.id === id) ?? null,
    createDrill: async (clubId, teamId, _userId, input) => {
      const dto: DrillDTO = {
        id: `d-${seq++}`,
        clubId,
        teamId,
        catalogKey: input.catalogKey ?? null,
        scope: teamId === null ? "CLUB" : "TEAM",
        ownerTeamName: teamId ? team.name : null,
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
        tags: [...input.tags],
        equipment: input.equipment ?? null,
        referenceUrl: input.referenceUrl ?? null,
        courtMode: input.courtMode ?? null,
        diagramData: input.diagramData ?? null,
        tacticPlayId: input.tacticPlayId ?? null,
        tacticPlayTitle: null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      drills.push(dto);
      return dto;
    },
    updateDrill: async (drillId, teamId, _userId, input) => {
      const found = drills.find((d) => d.id === drillId)!;
      if (input.title !== undefined) found.title = input.title;
      if (teamId !== undefined) {
        found.teamId = teamId;
        found.scope = teamId === null ? "CLUB" : "TEAM";
      }
      return found;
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
      const dto: TrainingBlockDTO = {
        id: `b-${seq++}`,
        clubId,
        teamId,
        catalogKey: input.catalogKey ?? null,
        scope: teamId === null ? "CLUB" : "TEAM",
        ownerTeamName: teamId ? team.name : null,
        title: input.title,
        description: input.description ?? null,
        phase: input.phase,
        tags: [...input.tags],
        items: input.items,
        totalDurationMinutes: input.items.reduce(
          (s, i) => s + i.durationMinutes,
          0
        ),
        aggregatedEquipment: aggregateEquipmentFromExercises(input.items),
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      blocks.push(dto);
      return dto;
    },
    updateBlock: async () => {
      throw new Error("not used");
    },
    deleteBlock: async () => {},
    listTrainingPlansByTeam: async (clubId, teamId, options) =>
      plans.filter((p) => {
        if (p.clubId !== clubId) return false;
        if (options.mode === "templates") {
          return (
            p.isTemplate &&
            (p.teamId === teamId ||
              (options.includeClubTemplates && p.scope === "CLUB"))
          );
        }
        return p.teamId === teamId;
      }),
    findTrainingPlanById: async (id) => plans.find((p) => p.id === id) ?? null,
    findTrainingPlanByEventId: async (eventId) =>
      plans.find((p) => p.eventId === eventId) ?? null,
    createTrainingPlan: async (input: CreateTrainingPlanRecordInput) => {
      const dto: TrainingPlanDTO = {
        id: `p-${seq++}`,
        clubId: input.clubId,
        teamId: input.teamId,
        ownerTeamName: team.name,
        canEdit: true,
        eventId: input.eventId,
        event: null,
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
        totalPlannedMinutes: computeBlocksTotalMinutes(input.blocks),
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
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      plans.push(dto);
      return dto;
    },
    updateTrainingPlan: async (
      planId: string,
      input: UpdateTrainingPlanRecordInput
    ) => {
      const found = plans.find((p) => p.id === planId)!;
      if (input.title !== undefined) found.title = input.title;
      if (input.blocks !== undefined) found.blocks = input.blocks;
      return found;
    },
    deleteTrainingPlan: async () => {},
    createSessionNote: async (): Promise<TrainingSessionNoteDTO> => {
      throw new Error("not used");
    },
    findSessionNoteById: async () => null,
    updateSessionNote: async () => {
      throw new Error("not used");
    },
    deleteSessionNote: async () => {},
    listCarryOverNotesByTeam: async (): Promise<CarryOverNoteDTO[]> => [],
  };

  const tacticRepo: TacticRepository = {
    listByTeam: async (teamId, onlyShared) =>
      plays.filter(
        (p) => p.teamId === teamId && (!onlyShared || p.isSharedWithTeam)
      ),
    findById: async (id) => plays.find((p) => p.id === id) ?? null,
    create: async (clubId, teamId, _userId, input) => {
      const dto: TacticPlayDTO = {
        id: `tp-${seq++}`,
        clubId,
        teamId,
        catalogKey: input.catalogKey ?? null,
        title: input.title,
        description: input.description ?? null,
        category: input.category,
        courtMode: input.courtMode,
        boardData: input.boardData,
        tags: [...input.tags],
        isSharedWithTeam: input.isSharedWithTeam,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      plays.push(dto);
      return dto;
    },
    update: async () => {
      throw new Error("not used");
    },
    delete: async () => {},
  };

  const coachViewer: ViewerContext = {
    userId: "u-coach",
    email: "coach@tsv.de",
    name: "Trainer",
    memberships: [
      {
        memberId: "m-coach",
        clubId: "club-1",
        teamId: "team-h1",
        role: "COACH",
      },
    ],
    linkedChildMemberIds: [],
    linkedChildTeamIds: [],
  };

  const playerViewer: ViewerContext = {
    userId: "u-player",
    email: "player@tsv.de",
    name: "Spieler",
    memberships: [
      {
        memberId: "m-player",
        clubId: "club-1",
        teamId: "team-h1",
        role: "PLAYER",
      },
    ],
    linkedChildMemberIds: [],
    linkedChildTeamIds: [],
  };

  return {
    trainingService: new TrainingService(teamRepo, trainingRepo, eventRepo),
    tacticService: new TacticService(teamRepo, tacticRepo),
    coachViewer,
    playerViewer,
    drills,
    blocks,
    plans,
    plays,
    trainingEvent,
    matchEvent,
  };
}

describe("TrainingService & TacticService – Freiwillige 1-Klick-Übernahme & RBAC", () => {
  it("verweigert Spielern Zugriff auf Bibliotheks-Status und Übernahme (403)", async () => {
    const { trainingService, tacticService, playerViewer } =
      createInMemoryHarness();

    await expect(
      trainingService.getLibraryStatus(playerViewer, "team-h1")
    ).rejects.toMatchObject({ code: "FORBIDDEN", httpStatus: 403 });

    await expect(
      trainingService.adoptLibraryItem(playerViewer, "team-h1", {
        kind: "drill",
        catalogKey: "warmup-daenische-acht",
        scope: "CLUB",
      })
    ).rejects.toMatchObject({ code: "FORBIDDEN", httpStatus: 403 });

    await expect(
      tacticService.adoptLibraryPlay(playerViewer, "team-h1", {
        catalogKey: "play-kreuz-links-kreisanspiel",
      })
    ).rejects.toMatchObject({ code: "FORBIDDEN", httpStatus: 403 });
  });

  it("übernimmt einzelne Übung inkl. Diagramm idempotent (auch nach Umbenennung) und erlaubt explizite Kopie", async () => {
    const { trainingService, coachViewer, drills } = createInMemoryHarness();

    const first = await trainingService.adoptLibraryItem(coachViewer, "team-h1", {
      kind: "drill",
      catalogKey: "warmup-daenische-acht",
      scope: "CLUB",
    });
    expect(first.drillsCreated).toBe(1);
    expect(first.alreadyExisted).toBe(false);
    expect(drills[0].catalogKey).toBe("warmup-daenische-acht");
    expect(drills[0].courtMode).toBe("HALF_COURT");
    expect(drills[0].diagramData?.keyframes.length).toBeGreaterThanOrEqual(2);

    // Trainer benennt die Übung um – erneuter Aufruf erkennt sie trotzdem per catalogKey!
    await trainingService.updateDrill(coachViewer, "team-h1", drills[0].id, {
      title: "Meine Dänische Acht",
    });
    const second = await trainingService.adoptLibraryItem(
      coachViewer,
      "team-h1",
      {
        kind: "drill",
        catalogKey: "warmup-daenische-acht",
        scope: "CLUB",
      }
    );
    expect(second.alreadyExisted).toBe(true);
    expect(second.drillsCreated).toBe(0);

    // Explizite Kopie anlegen
    const copy = await trainingService.adoptLibraryItem(coachViewer, "team-h1", {
      kind: "drill",
      catalogKey: "warmup-daenische-acht",
      scope: "TEAM",
      forceCopy: true,
    });
    expect(copy.alreadyExisted).toBe(false);
    expect(copy.drillsCreated).toBe(1);
    expect(drills).toHaveLength(2);

    const status = await trainingService.getLibraryStatus(
      coachViewer,
      "team-h1"
    );
    expect(status.drills).toContain("warmup-daenische-acht");
  });

  it("wendet kuratierte Vorlage direkt auf einen Trainingstermin an und bewahrt Aufbauskizzen bei Team-Freigabe ohne Coaching-Punkte", async () => {
    const { trainingService, coachViewer, plans, trainingEvent, matchEvent } =
      createInMemoryHarness();

    // Punktspiel wird abgelehnt
    await expect(
      trainingService.adoptLibraryItem(coachViewer, "team-h1", {
        kind: "template",
        catalogKey: "tpl-daenische-schule-spilintelligens",
        scope: "TEAM",
        applyToEventId: matchEvent.id,
      })
    ).rejects.toMatchObject({ code: "VALIDATION_ERROR", httpStatus: 400 });

    // Auf echtes Training anwenden
    const res = await trainingService.adoptLibraryItem(coachViewer, "team-h1", {
      kind: "template",
      catalogKey: "tpl-daenische-schule-spilintelligens",
      scope: "TEAM",
      applyToEventId: trainingEvent.id,
    });
    expect(res.appliedPlanId).toBeDefined();
    expect(plans).toHaveLength(1);
    const session = plans[0];
    expect(session.isTemplate).toBe(false);
    expect(session.blocks[0].exercises[0].diagramData).toBeTruthy();

    // Nach Team-Freigabe: Spieler sieht Aufbauskizze, aber KEINE Coaching-Punkte/Variationen
    session.isSharedWithTeam = true;
    const projected = projectTrainingPlanForViewer(session, false);
    expect(projected).not.toBeNull();
    expect(projected!.blocks[0].exercises[0].diagramData).toBeTruthy();
    expect(projected!.blocks[0].exercises[0].coachingPoints).toBeNull();
    expect(projected!.blocks[0].exercises[0].variations).toBeNull();
    expect(projected!.coachPrepNotes).toBeNull();
  });

  it("übernimmt selektives Themenpaket (danish-school) und Playbook-Vorlage idempotent", async () => {
    const { trainingService, tacticService, coachViewer, plays } =
      createInMemoryHarness();

    const packRes = await trainingService.adoptLibraryItem(
      coachViewer,
      "team-h1",
      {
        kind: "pack",
        packId: "danish-school",
        scope: "CLUB",
      }
    );
    expect(packRes.drillsCreated).toBe(13);
    expect(packRes.blocksCreated).toBe(3);
    expect(packRes.templatesCreated).toBe(2);

    const packAgain = await trainingService.adoptLibraryItem(
      coachViewer,
      "team-h1",
      {
        kind: "pack",
        packId: "danish-school",
        scope: "CLUB",
      }
    );
    expect(packAgain.alreadyExisted).toBe(true);
    expect(packAgain.drillsCreated).toBe(0);

    // Playbook-Vorlage übernehmen
    const play1 = await tacticService.adoptLibraryPlay(coachViewer, "team-h1", {
      catalogKey: "play-7-gegen-6-powerplay",
    });
    expect(play1.alreadyExisted).toBe(false);
    expect(play1.play.catalogKey).toBe("play-7-gegen-6-powerplay");
    expect(plays).toHaveLength(1);

    const play2 = await tacticService.adoptLibraryPlay(coachViewer, "team-h1", {
      catalogKey: "play-7-gegen-6-powerplay",
    });
    expect(play2.alreadyExisted).toBe(true);
    expect(plays).toHaveLength(1);
  });
});
