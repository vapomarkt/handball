import { describe, expect, it } from "vitest";
import type { EventRepository, VenueRepository } from "@/domain/adapters/event-repositories";
import type { MemberRepository, TeamRepository } from "@/domain/adapters/repositories";
import type { ViewerContext } from "@/domain/policies/rbac";
import type { EventDTO, EventEntity } from "@/domain/schemas/event";
import {
  SelfUpdateMemberSchema,
  type TeamMemberEntity,
  type TeamMemberResponseDTO,
} from "@/domain/schemas/member";
import { QuickProfileUpdateSchema } from "@/domain/schemas/onboarding-state";
import {
  buildAutoDeclineReason,
  calendarIsoToUtcDate,
  formatMemberAvailabilityDetails,
  getEventRestrictionWarning,
  getEventsInUnavailableRange,
  isUnavailableUntilExpired,
} from "@/domain/services/availability-helpers";
import { EventService } from "@/domain/services/event-service";
import { getUnavailableRosterPlayers } from "@/domain/services/role-dashboard";
import { RosterService } from "@/domain/services/roster-service";

const CLUB_ID = "club-1";
const TEAM_ID = "team-1";

function createTestRepos(initialMembers: TeamMemberEntity[], initialEvents: EventEntity[] = []) {
  const membersMap = new Map(initialMembers.map((m) => [m.id, { ...m }]));
  const eventsMap = new Map(initialEvents.map((e) => [e.id, { ...e, attendances: [...e.attendances] }]));

  const teamRepo: TeamRepository = {
    async findById(id) {
      if (id !== TEAM_ID) return null;
      return {
        id: TEAM_ID,
        clubId: CLUB_ID,
        seasonId: "season-1",
        name: "1. Herren",
        category: "Aktive",
        gender: "MALE",
        leagueName: null,
      };
    },
    async findByClubId() {
      return [];
    },
    async create() {
      throw new Error("not implemented");
    },
    async update() {
      throw new Error("not implemented");
    },
  };

  const memberRepo: MemberRepository = {
    async findByTeamId(teamId) {
      return Array.from(membersMap.values()).filter((m) => m.teamId === teamId);
    },
    async findById(id) {
      return membersMap.get(id) ?? null;
    },
    async findByTeamAndUser(teamId, userId) {
      return (
        Array.from(membersMap.values()).find(
          (m) => m.teamId === teamId && m.userId === userId
        ) ?? null
      );
    },
    async create(clubId, teamId, input) {
      const entity: TeamMemberEntity = {
        id: `m-${membersMap.size + 1}`,
        clubId,
        teamId,
        userId: input.userId ?? null,
        role: input.role ?? "PLAYER",
        roles: input.roles ?? [input.role ?? "PLAYER"],
        isClubAdmin: input.isClubAdmin ?? false,
        firstName: input.firstName,
        lastName: input.lastName,
        email: input.email ?? null,
        phone: input.phone ?? null,
        jerseyNumber: input.jerseyNumber ?? null,
        primaryPosition: input.primaryPosition ?? null,
        secondaryPosition: input.secondaryPosition ?? null,
        throwingHand: input.throwingHand ?? null,
        availabilityStatus: input.availabilityStatus ?? "FIT",
        teamRoles: input.teamRoles ?? [],
        isMinor: input.isMinor ?? false,
        passNumber: input.passNumber ?? null,
        injuryNote: input.injuryNote ?? null,
        injuryBodyArea: input.injuryBodyArea ?? null,
        injuryCapability: input.injuryCapability ?? null,
        medicalSportsBan: input.medicalSportsBan ?? false,
        unavailableUntil: calendarIsoToUtcDate(input.unavailableUntil),
        emergencyContact: input.emergencyContact ?? null,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      membersMap.set(entity.id, entity);
      return entity;
    },
    async update(id, input) {
      const existing = membersMap.get(id)!;
      const updated: TeamMemberEntity = {
        ...existing,
        ...input,
        phone: input.phone !== undefined ? input.phone : existing.phone,
        unavailableUntil:
          input.unavailableUntil !== undefined
            ? calendarIsoToUtcDate(input.unavailableUntil)
            : existing.unavailableUntil,
        updatedAt: new Date(),
      };
      membersMap.set(id, updated);
      return updated;
    },
    async assignUser(id, userId) {
      const existing = membersMap.get(id)!;
      const updated = { ...existing, userId };
      membersMap.set(id, updated);
      return updated;
    },
    async delete(id) {
      membersMap.delete(id);
    },
  };

  const eventRepo: EventRepository = {
    async findByTeamId(teamId, options) {
      return Array.from(eventsMap.values()).filter((e) => {
        if (e.teamId !== teamId) return false;
        if (options?.from && e.startAt < options.from) return false;
        if (options?.to && e.startAt > options.to) return false;
        return true;
      });
    },
    async findById(id) {
      return eventsMap.get(id) ?? null;
    },
    async createSingle() {
      throw new Error("not implemented");
    },
    async createRecurringSeries() {
      throw new Error("not implemented");
    },
    async update() {
      throw new Error("not implemented");
    },
    async delete() {
      throw new Error("not implemented");
    },
    async upsertAttendance(input) {
      const ev = eventsMap.get(input.eventId)!;
      const member = membersMap.get(input.memberId)!;
      const idx = ev.attendances.findIndex((a) => a.memberId === input.memberId);
      const record = {
        id: `att-${input.eventId}-${input.memberId}`,
        eventId: input.eventId,
        memberId: input.memberId,
        clubId: ev.clubId,
        teamId: ev.teamId,
        memberUserId: member.userId,
        memberAvatarUrl: null,
        memberFirstName: member.firstName,
        memberLastName: member.lastName,
        memberJerseyNumber: member.jerseyNumber,
        memberPrimaryPosition: member.primaryPosition,
        status: input.status,
        declineReasonCategory: input.declineReasonCategory,
        declineReason: input.declineReason,
        respondedByUserId: input.respondedByUserId,
        respondedAt: new Date(),
      };
      if (idx >= 0) ev.attendances[idx] = record;
      else ev.attendances.push(record);
      return record;
    },
    async upsertMatchDetails() {
      throw new Error("not implemented");
    },
  };

  const venueRepo: VenueRepository = {
    async findByClubId() {
      return [];
    },
    async findById() {
      return null;
    },
    async create() {
      throw new Error("not implemented");
    },
    async update() {
      throw new Error("not implemented");
    },
    async delete() {},
  };

  return { teamRepo, memberRepo, eventRepo, venueRepo, membersMap, eventsMap };
}

describe("Verletzungs- & Ausfalldetails: Validierung & Helfer", () => {
  it("normalisiert deutsche und ISO-Kalenderdaten sauber und lehnt ungültige Daten ab", () => {
    const okGerman = SelfUpdateMemberSchema.safeParse({
      availabilityStatus: "INJURED",
      injuryBodyArea: "FINGER_HAND",
      injuryCapability: "LIMITED_REHAB",
      medicalSportsBan: true,
      unavailableUntil: "18.05.2026",
      injuryNote: "Kapselverletzung Ringfinger links",
    });
    expect(okGerman.success).toBe(true);
    if (okGerman.success) {
      expect(okGerman.data.unavailableUntil).toBe("2026-05-18");
    }

    const okEmpty = QuickProfileUpdateSchema.safeParse({
      availabilityStatus: "INJURED",
      unavailableUntil: "",
    });
    expect(okEmpty.success).toBe(true);
    if (okEmpty.success) {
      expect(okEmpty.data.unavailableUntil).toBeNull();
    }

    const invalidDate = SelfUpdateMemberSchema.safeParse({
      availabilityStatus: "INJURED",
      unavailableUntil: "30.02.2026",
    });
    expect(invalidDate.success).toBe(false);
  });

  it("erkennt abgelaufene Zeiträume tagesgenau (Europe/Berlin)", () => {
    const now = new Date("2026-05-18T14:00:00.000Z"); // 18.05.2026 in Berlin
    expect(isUnavailableUntilExpired("2026-05-17", now)).toBe(true);
    expect(isUnavailableUntilExpired("2026-05-18", now)).toBe(false);
    expect(isUnavailableUntilExpired("2026-05-19", now)).toBe(false);
    expect(isUnavailableUntilExpired(null, now)).toBe(false);
  });

  it("formatiert kompakte Trainer-Badges, Summary-Teile und Auto-Absagegründe", () => {
    const now = new Date("2026-05-10T10:00:00.000Z");
    const summary = formatMemberAvailabilityDetails(
      {
        availabilityStatus: "INJURED",
        injuryBodyArea: "ANKLE_FOOT",
        injuryCapability: "LIMITED_REHAB",
        medicalSportsBan: true,
        unavailableUntil: "2026-05-18",
        injuryNote: "Kein Kontakt",
      },
      { now }
    );
    expect(summary.badgeLabel).toBe("Sportverbot · bis 18.05.");
    expect(summary.summaryParts).toEqual([
      "Sportverbot",
      "Sprunggelenk",
      "Reha",
      "bis 18.05.",
    ]);
    expect(summary.isExpired).toBe(false);

    const reason = buildAutoDeclineReason("INJURED", {
      injuryBodyArea: "ANKLE_FOOT",
      injuryCapability: "NONE",
      medicalSportsBan: true,
      unavailableUntil: "2026-05-18",
      injuryNote: null,
    });
    expect(reason).toBe("Ärztliches Sportverbot · Sprunggelenk · bis 18.05.2026");
  });

  it("erzeugt Spieltags-Nominierungswarnung nur wenn Spieltag im Ausfallzeitraum liegt", () => {
    const injuredPlayer: TeamMemberResponseDTO = {
      id: "m-7",
      clubId: CLUB_ID,
      teamId: TEAM_ID,
      userId: "u-7",
      isClaimed: true,
      role: "PLAYER",
      roles: ["PLAYER"],
      isClubAdmin: false,
      firstName: "Max",
      lastName: "Mustermann",
      jerseyNumber: 7,
      primaryPosition: "RL",
      secondaryPosition: null,
      throwingHand: "RIGHT",
      availabilityStatus: "INJURED",
      teamRoles: [],
      isMinor: false,
      canViewSensitive: true,
      passNumber: null,
      email: null,
      phone: null,
      emergencyContact: null,
      injuryNote: null,
      injuryBodyArea: "KNEE",
      injuryCapability: "NONE",
      medicalSportsBan: true,
      unavailableUntil: "2026-05-18",
    };

    const duringBan = getEventRestrictionWarning(
      injuredPlayer,
      "2026-05-18T17:00:00.000Z"
    );
    expect(duringBan.restricted).toBe(true);
    expect(duringBan.severity).toBe("ban");
    expect(duringBan.message).toContain("ärztliches Sportverbot");
    expect(duringBan.message).toContain("18.05.2026");

    const afterBan = getEventRestrictionWarning(
      injuredPlayer,
      "2026-05-19T17:00:00.000Z"
    );
    expect(afterBan.restricted).toBe(false);
    expect(afterBan.message).toBeNull();
  });

  it("priorisiert Sportverbot im Ausfall-Radar und schützt Details bei canViewSensitive=false", () => {
    const publicMember: TeamMemberResponseDTO = {
      id: "m-pub",
      clubId: CLUB_ID,
      teamId: TEAM_ID,
      isClaimed: true,
      role: "PLAYER",
      roles: ["PLAYER"],
      isClubAdmin: false,
      firstName: "Aron",
      lastName: "Public",
      jerseyNumber: 3,
      primaryPosition: "LA",
      secondaryPosition: null,
      throwingHand: "RIGHT",
      availabilityStatus: "INJURED",
      teamRoles: [],
      isMinor: false,
      canViewSensitive: false,
    };
    const banMember: TeamMemberResponseDTO = {
      ...publicMember,
      id: "m-ban",
      firstName: "Zora",
      lastName: "Ban",
      canViewSensitive: true,
      userId: "u-ban",
      passNumber: null,
      email: null,
      phone: null,
      emergencyContact: null,
      injuryNote: "Knie",
      injuryBodyArea: "KNEE",
      injuryCapability: "NONE",
      medicalSportsBan: true,
      unavailableUntil: "2026-05-12",
    };

    const list = getUnavailableRosterPlayers(
      [publicMember, banMember],
      new Date("2026-05-15T12:00:00.000Z")
    );
    expect(list[0].memberId).toBe("m-ban");
    expect(list[0].medicalSportsBan).toBe(true);
    expect(list[0].isExpired).toBe(true);

    expect(list[1].memberId).toBe("m-pub");
    expect(list[1].injuryBodyArea).toBeNull();
    expect(list[1].medicalSportsBan).toBe(false);
    expect(list[1].unavailableUntil).toBeNull();
  });
});

describe("RosterService DSGVO-Aufräumen & EventService Bulk-Absage", () => {
  const playerMember: TeamMemberEntity = {
    id: "m-player",
    clubId: CLUB_ID,
    teamId: TEAM_ID,
    userId: "u-player",
    role: "PLAYER",
    roles: ["PLAYER"],
    isClubAdmin: false,
    firstName: "Lena",
    lastName: "Meyer",
    email: "lena@example.de",
    phone: null,
    jerseyNumber: 9,
    primaryPosition: "RM",
    secondaryPosition: null,
    throwingHand: "RIGHT",
    availabilityStatus: "FIT",
    teamRoles: [],
    isMinor: false,
    passNumber: null,
    injuryNote: null,
    injuryBodyArea: null,
    injuryCapability: null,
    medicalSportsBan: false,
    unavailableUntil: null,
    emergencyContact: null,
    createdAt: new Date("2026-01-01"),
    updatedAt: new Date("2026-01-01"),
  };

  const playerViewer: ViewerContext = {
    userId: "u-player",
    email: "lena@example.de",
    name: "Lena Meyer",
    memberships: [
      {
        memberId: "m-player",
        clubId: CLUB_ID,
        teamId: TEAM_ID,
        role: "PLAYER",
      },
    ],
    linkedChildMemberIds: [],
    linkedChildTeamIds: [],
  };

  it("speichert optionale Verletzungsdetails beim Wechsel auf INJURED und räumt sie beim Wechsel zurück auf FIT DSGVO-konform auf", async () => {
    const { teamRepo, memberRepo } = createTestRepos([playerMember]);
    const rosterService = new RosterService(teamRepo, memberRepo);

    const injured = await rosterService.updateMember(
      playerViewer,
      TEAM_ID,
      "m-player",
      {
        availabilityStatus: "INJURED",
        injuryBodyArea: "SHOULDER_ARM",
        injuryCapability: "LIMITED_REHAB",
        medicalSportsBan: true,
        unavailableUntil: "2026-05-25",
        injuryNote: "Kein Werfen, nur Lauftraining",
      }
    );

    expect(injured.canViewSensitive).toBe(true);
    if (injured.canViewSensitive) {
      expect(injured.injuryBodyArea).toBe("SHOULDER_ARM");
      expect(injured.injuryCapability).toBe("LIMITED_REHAB");
      expect(injured.medicalSportsBan).toBe(true);
      expect(injured.unavailableUntil).toBe("2026-05-25");
      expect(injured.injuryNote).toBe("Kein Werfen, nur Lauftraining");
    }

    // Zurück auf FIT -> alle Verletzungsdetails automatisch geleert
    const backToFit = await rosterService.updateMember(
      playerViewer,
      TEAM_ID,
      "m-player",
      { availabilityStatus: "FIT" }
    );
    expect(backToFit.canViewSensitive).toBe(true);
    if (backToFit.canViewSensitive) {
      expect(backToFit.availabilityStatus).toBe("FIT");
      expect(backToFit.injuryBodyArea).toBeNull();
      expect(backToFit.injuryCapability).toBeNull();
      expect(backToFit.medicalSportsBan).toBe(false);
      expect(backToFit.unavailableUntil).toBeNull();
      expect(backToFit.injuryNote).toBeNull();
    }
  });

  it("sagt nur offene, nicht abgelaufene, nicht abgesagte Termine bis unavailableUntil (inkl.) ab", async () => {
    const now = new Date("2026-05-10T10:00:00.000Z");
    const makeEntity = (
      id: string,
      startAtIso: string,
      extra: Partial<EventEntity> = {}
    ): EventEntity => ({
      id,
      clubId: CLUB_ID,
      teamId: TEAM_ID,
      recurrenceId: null,
      venueId: null,
      venue: null,
      type: "TRAINING",
      title: `Termin ${id}`,
      description: null,
      startAt: new Date(startAtIso),
      endAt: null,
      meetingAt: null,
      rsvpDeadlineAt: null,
      requireDeclineReason: false,
      isCancelled: false,
      matchDetails: null,
      trainingSummary: null,
      attendances: [],
      ...extra,
    });

    const events: EventEntity[] = [
      // 1. Im Zeitraum -> muss abgesagt werden
      makeEntity("ev-1", "2026-05-12T17:00:00.000Z"),
      // 2. Genau am Endtag (18.05. abends Berlin) -> muss abgesagt werden
      makeEntity("ev-2", "2026-05-18T17:30:00.000Z"),
      // 3. Nach dem Endtag (19.05.) -> bleibt unberührt
      makeEntity("ev-3", "2026-05-19T17:00:00.000Z"),
      // 4. Bereits abgesagter Termin -> überspringen
      makeEntity("ev-4", "2026-05-14T17:00:00.000Z", { isCancelled: true }),
      // 5. Frist abgelaufen (nicht Staff) -> überspringen
      makeEntity("ev-5", "2026-05-11T17:00:00.000Z", {
        rsvpDeadlineAt: new Date("2026-05-10T08:00:00.000Z"),
      }),
      // 6. Spieler hat bereits DECLINED -> überspringen
      makeEntity("ev-6", "2026-05-15T17:00:00.000Z", {
        attendances: [
          {
            id: "att-existing",
            eventId: "ev-6",
            memberId: "m-player",
            clubId: CLUB_ID,
            teamId: TEAM_ID,
            memberUserId: "u-player",
            memberFirstName: "Lena",
            memberLastName: "Meyer",
            memberJerseyNumber: 9,
            memberPrimaryPosition: "RM",
            status: "DECLINED",
            declineReasonCategory: "WORK",
            declineReason: "Spätschicht",
            respondedAt: now,
          },
        ],
      }),
    ];

    const { teamRepo, memberRepo, eventRepo, venueRepo, eventsMap } =
      createTestRepos([playerMember], events);
    const eventService = new EventService(
      teamRepo,
      memberRepo,
      venueRepo,
      eventRepo
    );

    const res = await eventService.declineEventsInRange(
      playerViewer,
      TEAM_ID,
      "m-player",
      {
        untilIso: "2026-05-18",
        category: "INJURY",
        reason: "Ärztliches Sportverbot · Knie · bis 18.05.2026",
        now,
      }
    );

    expect(res.declinedEventCount).toBe(2);
    expect(res.declinedEventIds.sort()).toEqual(["ev-1", "ev-2"]);
    expect(eventsMap.get("ev-1")!.attendances[0]).toMatchObject({
      status: "DECLINED",
      declineReasonCategory: "INJURY",
      declineReason: "Ärztliches Sportverbot · Knie · bis 18.05.2026",
    });
    expect(eventsMap.get("ev-3")!.attendances).toHaveLength(0);
    // Bereits vorhandener Absagegrund bleibt unverändert
    expect(eventsMap.get("ev-6")!.attendances[0].declineReason).toBe(
      "Spätschicht"
    );

    // Auch Client-Helper `getEventsInUnavailableRange` liefert exakt dieselbe Treffermenge
    const dtoList: EventDTO[] = events.map((ev) => ({
      id: ev.id,
      clubId: ev.clubId,
      teamId: ev.teamId,
      recurrenceId: null,
      venueId: null,
      venue: null,
      type: ev.type,
      title: ev.title,
      description: null,
      startAt: ev.startAt.toISOString(),
      endAt: null,
      meetingAt: null,
      rsvpDeadlineAt: ev.rsvpDeadlineAt ? ev.rsvpDeadlineAt.toISOString() : null,
      requireDeclineReason: false,
      isCancelled: ev.isCancelled,
      matchDetails: null,
      attendances: ev.attendances.map((a) => ({
        id: a.id,
        eventId: a.eventId,
        memberId: a.memberId,
        memberFirstName: a.memberFirstName,
        memberLastName: a.memberLastName,
        memberJerseyNumber: a.memberJerseyNumber,
        memberPrimaryPosition: a.memberPrimaryPosition,
        status: a.status,
        respondedAt: null,
        canViewSensitive: false as const,
      })),
      summary: { accepted: 0, declined: 0, maybe: 0, pending: 1 },
    }));

    const preview = getEventsInUnavailableRange(
      dtoList,
      "m-player",
      "2026-05-18",
      { nowMs: now.getTime(), isStaff: false }
    );
    expect(preview.map((e) => e.id)).toEqual(["ev-1", "ev-2"]);
  });
});
