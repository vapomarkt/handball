import { describe, expect, it } from "vitest";
import type { CarpoolDTO } from "@/domain/schemas/carpool";
import type { CashboxOverviewDTO } from "@/domain/schemas/community";
import type {
  MatchdayDTO,
  TeamWorkHoursSummaryDTO,
  WorkDutyDTO,
} from "@/domain/schemas/duty";
import type { EventDTO } from "@/domain/schemas/event";
import type { LeagueSyncChangeLogDTO } from "@/domain/schemas/league";
import type { TeamMemberResponseDTO } from "@/domain/schemas/member";
import {
  applyOptimisticCashEntryPaid,
  getChildrenMissingEmergencyContact,
  getClubAdminSummary,
  getManagerOrgAlerts,
  getMyWorkHoursSummary,
  getOpenClaimableDuties,
  getRecentLeagueChanges,
  getStaffUpcomingReadiness,
  getTreasurerOpenFines,
  getUnavailableRosterPlayers,
  resolveDashboardRoleProfile,
  summarizeEventCarpools,
} from "@/domain/services/role-dashboard";

const BASE_NOW = new Date("2026-11-28T12:00:00.000Z").getTime();

function makeEvent(overrides: Partial<EventDTO> = {}): EventDTO {
  return {
    id: "ev-1",
    clubId: "club-1",
    teamId: "team-1",
    recurrenceId: null,
    venueId: null,
    venue: null,
    type: "TRAINING",
    title: "Training",
    description: null,
    startAt: "2026-11-30T18:00:00.000Z",
    endAt: "2026-11-30T19:30:00.000Z",
    meetingAt: null,
    rsvpDeadlineAt: null,
    requireDeclineReason: false,
    isCancelled: false,
    matchDetails: null,
    attendances: [],
    summary: { accepted: 10, declined: 1, maybe: 1, pending: 2 },
    ...overrides,
  };
}

function makeDuty(overrides: Partial<WorkDutyDTO> = {}): WorkDutyDTO {
  return {
    id: "duty-1",
    clubId: "club-1",
    teamId: "team-1",
    teamName: "1. Herren",
    matchdayId: null,
    matchdayTitle: null,
    eventId: null,
    scope: "CLUB_MATCHDAY",
    category: "KIOSK",
    title: "Kiosk Schicht 1",
    description: null,
    startAt: "2026-12-01T14:00:00.000Z",
    endAt: "2026-12-01T16:00:00.000Z",
    hoursCredit: 2,
    requiresLicense: false,
    slotsNeeded: 2,
    assignedTeamId: "team-1",
    assignedTeamName: "1. Herren",
    jerseySetId: null,
    jerseySet: null,
    assignments: [],
    openSlots: 2,
    ...overrides,
  };
}

describe("role-dashboard domain helpers", () => {
  it("leitet Primär-Fokus und Capabilities für Einzel- und Mehrfachrollen sauber ab", () => {
    expect(
      resolveDashboardRoleProfile({ role: "COACH", roles: ["COACH", "CLUB_ADMIN"], isClubAdmin: true }, false)
    ).toMatchObject({
      primaryFocus: "COACH",
      isCoach: true,
      isClubAdmin: true,
      shouldLoadClubWideDuties: true,
    });

    expect(
      resolveDashboardRoleProfile({ role: "TEAM_MANAGER", roles: ["TEAM_MANAGER"] }, false)
    ).toMatchObject({
      primaryFocus: "TEAM_MANAGER",
      isTeamManager: true,
      isStaff: true,
      shouldLoadCarpools: true,
    });

    expect(
      resolveDashboardRoleProfile({ role: "PLAYER", roles: ["PLAYER", "TREASURER"] }, false)
    ).toMatchObject({
      primaryFocus: "PLAYER",
      isPlayer: true,
      isTreasurer: true,
      shouldLoadCarpools: true,
    });

    expect(
      resolveDashboardRoleProfile({ role: "TREASURER", roles: ["TREASURER"] }, false)
    ).toMatchObject({
      primaryFocus: "TREASURER",
      isTreasurer: true,
      isStaff: false,
    });

    expect(
      resolveDashboardRoleProfile({ role: "HELPER", roles: ["HELPER"] }, false)
    ).toMatchObject({
      primaryFocus: "HELPER",
      isHelper: true,
      shouldLoadClubWideDuties: true,
    });

    expect(
      resolveDashboardRoleProfile({ role: "CLUB_ADMIN", roles: ["CLUB_ADMIN"], isClubAdmin: true }, false)
    ).toMatchObject({
      primaryFocus: "CLUB_ADMIN",
      isClubAdmin: true,
      isStaff: true,
    });

    expect(
      resolveDashboardRoleProfile({ role: "PARENT", roles: ["PARENT"] }, true)
    ).toMatchObject({
      primaryFocus: "PARENT",
      isParent: true,
      shouldLoadCarpools: true,
    });
  });

  it("berechnet Kader-Vorschau, niedrige Zusagen und Nominierungsbedarf für Trainer", () => {
    const events = [
      makeEvent({
        id: "ev-low",
        summary: { accepted: 5, declined: 4, maybe: 1, pending: 4 },
      }),
      makeEvent({
        id: "ev-match",
        type: "MATCH",
        summary: { accepted: 12, declined: 1, maybe: 0, pending: 1 },
        matchDetails: {
          id: "md-1",
          eventId: "ev-match",
          opponentName: "HSV Muster",
          isHome: true,
          throwOffAt: "2026-12-05T17:00:00.000Z",
          jerseyColor: "Blau",
          jerseySetId: null,
          jerseySet: null,
          refereeNote: null,
          nominatedMemberIds: [],
          homeScoreHalf: null,
          awayScoreHalf: null,
          homeScoreFull: null,
          awayScoreFull: null,
          scoreManuallyEdited: false,
          officialHomeScoreHalf: null,
          officialAwayScoreHalf: null,
          officialHomeScoreFull: null,
          officialAwayScoreFull: null,
        },
      }),
    ];

    const readiness = getStaffUpcomingReadiness(events, 14, 4);
    expect(readiness).toHaveLength(2);
    expect(readiness[0].isLowAttendance).toBe(true);
    expect(readiness[0].responseRate).toBe(71);
    expect(readiness[1].isLowAttendance).toBe(false);
    expect(readiness[1].needsNomination).toBe(true);
  });

  it("erkennt Ausfall-Radar und Betreuer-Orga-Lücken DSGVO-sicher", () => {
    const members: TeamMemberResponseDTO[] = [
      {
        id: "m-1",
        clubId: "club-1",
        teamId: "team-1",
        userId: null,
        isClaimed: false,
        role: "PLAYER",
        roles: ["PLAYER"],
        isClubAdmin: false,
        firstName: "Tom",
        lastName: "Verletzt",
        jerseyNumber: 7,
        primaryPosition: "RL",
        secondaryPosition: null,
        throwingHand: "RIGHT",
        availabilityStatus: "INJURED",
        teamRoles: [],
        isMinor: true,
        canViewSensitive: true,
        email: null,
        phone: null,
        passNumber: null,
        injuryNote: "Sprunggelenk",
        injuryBodyArea: "ANKLE_FOOT",
        injuryCapability: "LIMITED_REHAB",
        medicalSportsBan: true,
        unavailableUntil: "2026-12-10",
        emergencyContact: null,
      },
      {
        id: "m-2",
        clubId: "club-1",
        teamId: "team-1",
        userId: "u-2",
        isClaimed: true,
        role: "PLAYER",
        roles: ["PLAYER"],
        isClubAdmin: false,
        firstName: "Ben",
        lastName: "Abwesend",
        jerseyNumber: 12,
        primaryPosition: "TW",
        secondaryPosition: null,
        throwingHand: "RIGHT",
        availabilityStatus: "UNAVAILABLE",
        teamRoles: [],
        isMinor: true,
        canViewSensitive: true,
        email: null,
        phone: null,
        passNumber: null,
        injuryNote: null,
        injuryBodyArea: null,
        injuryCapability: null,
        medicalSportsBan: false,
        unavailableUntil: "2026-12-05",
        emergencyContact: "Mutter +49 170 123456",
      },
    ];

    const unavailable = getUnavailableRosterPlayers(members, new Date(BASE_NOW));
    expect(unavailable.map((p) => p.memberId)).toEqual(["m-1", "m-2"]);
    expect(unavailable[0]).toMatchObject({
      injuryBodyArea: "ANKLE_FOOT",
      injuryCapability: "LIMITED_REHAB",
      medicalSportsBan: true,
      unavailableUntil: "2026-12-10",
      isExpired: false,
    });

    const duties = [
      makeDuty({
        id: "d-team",
        teamId: "team-1",
        openSlots: 1,
        assignments: [
          {
            id: "a-1",
            dutyId: "d-team",
            assignedMemberId: "m-2",
            assignedMemberFirstName: "Ben",
            assignedMemberLastName: "Abwesend",
            assignedMemberUserId: "u-2",
            assignedMemberTeamName: "1. Herren",
            status: "SWAP_REQUESTED",
            swapNote: "Krank",
            completedAt: null,
          },
        ],
      }),
    ];

    const alerts = getManagerOrgAlerts({
      members,
      duties,
      teamId: "team-1",
      nowMs: BASE_NOW,
    });
    expect(alerts).toEqual({
      openTeamDutySlots: 1,
      swapRequestCount: 1,
      minorsMissingEmergencyContact: 1,
      unclaimedPlayersCount: 1,
      totalAlerts: 4,
    });
  });

  it("filtert Liga-Sync-Änderungen der letzten 7 Tage", () => {
    const logs: LeagueSyncChangeLogDTO[] = [
      {
        id: "l-old",
        sourceId: "s-1",
        teamId: "team-1",
        eventId: null,
        externalId: "ext-1",
        changeType: "UPDATED",
        summary: "Alt",
        oldStartAt: null,
        newStartAt: null,
        oldVenueName: null,
        newVenueName: null,
        detectedAt: "2026-11-10T10:00:00.000Z",
      },
      {
        id: "l-new",
        sourceId: "s-1",
        teamId: "team-1",
        eventId: "ev-1",
        externalId: "ext-2",
        changeType: "UPDATED",
        summary: "Anwurf verschoben auf 19:30",
        oldStartAt: null,
        newStartAt: null,
        oldVenueName: null,
        newVenueName: null,
        detectedAt: "2026-11-26T10:00:00.000Z",
      },
    ];
    expect(getRecentLeagueChanges(logs, BASE_NOW, 7, 3).map((l) => l.id)).toEqual([
      "l-new",
    ]);
  });

  it("fasst Fahrgemeinschaften und fehlende Kinder-Notfallkontakte für Eltern zusammen", () => {
    const carpools: CarpoolDTO[] = [
      {
        id: "cp-1",
        eventId: "ev-1",
        driverMemberId: "m-driver",
        driverFirstName: "Sabine",
        driverLastName: "Müller",
        driverUserId: "u-driver",
        departureLocation: "Sporthalle",
        departureTime: "14:00",
        totalSeats: 3,
        availableSeats: 2,
        notes: null,
        createdAt: "2026-11-28T09:00:00.000Z",
        bookings: [
          {
            id: "b-1",
            carpoolId: "cp-1",
            passengerMemberId: "m-child",
            passengerFirstName: "Leo",
            passengerLastName: "Weber",
            bookedByUserId: "u-parent",
            createdAt: "2026-11-28T09:30:00.000Z",
          },
        ],
      },
    ];

    expect(summarizeEventCarpools(carpools, ["m-child"], "u-parent")).toEqual({
      totalCarpools: 1,
      totalAvailableSeats: 2,
      bookedDriverName: "Sabine Müller",
      bookedDriverAvatarUrl: null,
      isOwnDriver: false,
    });

    const missing = getChildrenMissingEmergencyContact(
      [
        {
          childMemberId: "m-child",
          childFirstName: "Leo",
          childLastName: "Weber",
          teamId: "team-1",
          teamName: "mC",
          childEmergencyContact: null,
        },
        {
          childMemberId: "m-child-2",
          childFirstName: "Mia",
          childLastName: "Weber",
          teamId: "team-1",
          teamName: "wD",
          childEmergencyContact: "+49 170 999999",
        },
      ],
      "team-1"
    );
    expect(missing).toHaveLength(1);
    expect(missing[0].childName).toBe("Leo Weber");
  });

  it("aktualisiert Kassenstand und offene Strafen beim 1-Klick Bezahlt exakt optimistisch", () => {
    const overview: CashboxOverviewDTO = {
      canManage: true,
      catalog: [],
      summary: {
        balanceCents: 10000,
        totalIncomeCents: 10000,
        totalPaidFinesCents: 500,
        totalExpensesCents: 500,
        openFinesTotalCents: 1500,
        openFinesCount: 2,
        myOpenFinesCents: 500,
        myOpenFinesCount: 1,
      },
      entries: [
        {
          id: "e-1",
          clubId: "club-1",
          teamId: "team-1",
          memberId: "m-self",
          memberName: "Max Muster",
          type: "FINE",
          status: "OPEN",
          title: "Zu spät",
          amountCents: 500,
          notes: null,
          paidAt: null,
          createdAt: "2026-11-20T10:00:00.000Z",
        },
        {
          id: "e-2",
          clubId: "club-1",
          teamId: "team-1",
          memberId: "m-other",
          memberName: "Tim Test",
          type: "FINE",
          status: "OPEN",
          title: "Kiste vergessen",
          amountCents: 1000,
          notes: null,
          paidAt: null,
          createdAt: "2026-11-25T10:00:00.000Z",
        },
      ],
    };

    expect(getTreasurerOpenFines(overview.entries, 4).map((e) => e.id)).toEqual([
      "e-1",
      "e-2",
    ]);

    const updated = applyOptimisticCashEntryPaid(
      overview,
      "e-1",
      new Set(["m-self"]),
      "2026-11-28T12:00:00.000Z"
    );
    expect(updated.summary).toEqual({
      balanceCents: 10500,
      totalIncomeCents: 10000,
      totalPaidFinesCents: 1000,
      totalExpensesCents: 500,
      openFinesTotalCents: 1000,
      openFinesCount: 1,
      myOpenFinesCents: 0,
      myOpenFinesCount: 0,
    });
    expect(updated.entries[0].status).toBe("PAID");
  });

  it("filtert offene übernehmbare Vereinsdienste, Stundenkonto und Vereins-Admin-Übersicht", () => {
    const duties = [
      makeDuty({
        id: "d-already-mine",
        matchdayId: "md-1",
        slotsNeeded: 2,
        openSlots: 1,
        assignments: [
          {
            id: "a-mine",
            dutyId: "d-already-mine",
            assignedMemberId: "m-helper",
            assignedMemberFirstName: "Hanna",
            assignedMemberLastName: "Helfer",
            assignedMemberUserId: "u-helper",
            assignedMemberTeamName: "Verein",
            status: "ASSIGNED",
            swapNote: null,
            completedAt: null,
          },
        ],
      }),
      makeDuty({
        id: "d-claimable",
        matchdayId: "md-1",
        slotsNeeded: 2,
        openSlots: 2,
        startAt: "2026-12-01T12:00:00.000Z",
      }),
      makeDuty({
        id: "d-full",
        matchdayId: "md-1",
        slotsNeeded: 1,
        openSlots: 0,
      }),
    ];

    const claimable = getOpenClaimableDuties(duties, {
      userId: "u-helper",
      memberId: "m-helper",
      nowMs: BASE_NOW,
    });
    expect(claimable.map((d) => d.id)).toEqual(["d-claimable"]);

    const whSummary: TeamWorkHoursSummaryDTO = {
      teamId: "team-1",
      annualTargetHours: 8,
      totalCompletedHours: 4,
      totalPlannedHours: 2,
      members: [
        {
          memberId: "m-helper",
          firstName: "Hanna",
          lastName: "Helfer",
          role: "HELPER",
          completedDuties: 2,
          completedHours: 4,
          plannedDuties: 1,
          plannedHours: 2,
          targetHours: 8,
          remainingHours: 2,
          fulfillmentPercent: 50,
        },
      ],
    };
    expect(getMyWorkHoursSummary(whSummary, "m-helper")?.remainingHours).toBe(2);

    const matchdays: MatchdayDTO[] = [
      {
        id: "md-1",
        clubId: "club-1",
        seasonId: "s-1",
        venueId: null,
        venueName: "Halle Nord",
        title: "Heimspieltag 1. Advent",
        date: "2026-12-01T10:00:00.000Z",
        notes: null,
        dutyCount: 3,
      },
    ];

    const adminSummary = getClubAdminSummary({
      clubTeamsCount: 6,
      clubLogoUrl: null,
      matchdays,
      duties,
      nowMs: BASE_NOW,
    });
    expect(adminSummary).toEqual({
      clubTeamsCount: 6,
      openClubDutySlots: 3,
      swapRequestCount: 0,
      nextMatchday: {
        matchday: matchdays[0],
        totalSlots: 5,
        assignedSlots: 2,
        openSlots: 3,
      },
      missingClubLogo: true,
    });
  });
});
