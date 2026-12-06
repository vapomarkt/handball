import type { CarpoolDTO } from "../schemas/carpool";
import type {
  CashboxOverviewDTO,
  TeamCashEntryDTO,
} from "../schemas/community";
import type {
  MatchdayDTO,
  MemberWorkHoursDTO,
  TeamWorkHoursSummaryDTO,
  WorkDutyDTO,
} from "../schemas/duty";
import type { EventDTO } from "../schemas/event";
import {
  hasAnyMemberRole,
  hasMemberRole,
  isStaffMember,
  isTreasurerMember,
  type InjuryBodyArea,
  type InjuryTrainingCapability,
  type RoleBearingMember,
} from "../schemas/handball";
import type { LeagueSyncChangeLogDTO } from "../schemas/league";
import type { TeamMemberResponseDTO } from "../schemas/member";
import { isUnavailableUntilExpired } from "./availability-helpers";

const PAST_DUTY_CUTOFF_MS = 4 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export type DashboardPrimaryFocus =
  | "COACH"
  | "TEAM_MANAGER"
  | "PLAYER"
  | "PARENT"
  | "TREASURER"
  | "HELPER"
  | "CLUB_ADMIN";

export interface DashboardRoleProfile {
  primaryFocus: DashboardPrimaryFocus;
  isCoach: boolean;
  isTeamManager: boolean;
  isStaff: boolean;
  isPlayer: boolean;
  isParent: boolean;
  isTreasurer: boolean;
  isHelper: boolean;
  isClubAdmin: boolean;
  shouldLoadClubWideDuties: boolean;
  shouldLoadCarpools: boolean;
}

/**
 * Leitet aus den Team-Rollen (inkl. Mehrfachrollen / Personalunion) und verknüpften Kindern
 * das primäre Dashboard-Fokusprofil sowie alle aktiven Rollen-Fähigkeiten ab.
 */
export function resolveDashboardRoleProfile(
  activeTeam: RoleBearingMember | null | undefined,
  hasGuardianLinksInTeam: boolean
): DashboardRoleProfile {
  const isCoach = hasAnyMemberRole(activeTeam, ["COACH", "ASSISTANT_COACH"]);
  const isTeamManager = hasMemberRole(activeTeam, "TEAM_MANAGER");
  const isStaff = isStaffMember(activeTeam);
  const isPlayer = hasMemberRole(activeTeam, "PLAYER");
  const isParent =
    hasMemberRole(activeTeam, "PARENT") || hasGuardianLinksInTeam;
  const isTreasurer = isTreasurerMember(activeTeam);
  const isHelper = hasMemberRole(activeTeam, "HELPER");
  const isClubAdmin = Boolean(
    activeTeam?.isClubAdmin || hasMemberRole(activeTeam, "CLUB_ADMIN")
  );

  let primaryFocus: DashboardPrimaryFocus = "PLAYER";
  if (isCoach) {
    primaryFocus = "COACH";
  } else if (isTeamManager) {
    primaryFocus = "TEAM_MANAGER";
  } else if (isPlayer) {
    primaryFocus = "PLAYER";
  } else if (isParent) {
    primaryFocus = "PARENT";
  } else if (isTreasurer) {
    primaryFocus = "TREASURER";
  } else if (isHelper) {
    primaryFocus = "HELPER";
  } else if (isClubAdmin) {
    primaryFocus = "CLUB_ADMIN";
  }

  return {
    primaryFocus,
    isCoach,
    isTeamManager,
    isStaff,
    isPlayer,
    isParent,
    isTreasurer,
    isHelper,
    isClubAdmin,
    shouldLoadClubWideDuties: isHelper || isClubAdmin,
    shouldLoadCarpools: isPlayer || isParent || isTeamManager,
  };
}

// ============================================================================
// Trainer & Betreuer (COACH / ASSISTANT_COACH / TEAM_MANAGER)
// ============================================================================

export interface StaffEventReadinessItem {
  event: EventDTO;
  accepted: number;
  maybe: number;
  declined: number;
  pending: number;
  responseRate: number;
  nominatedCount: number;
  needsNomination: boolean;
  isLowAttendance: boolean;
}

/**
 * Bereitet die nächsten Termine nach dem Hero für Trainer/Betreuer als kompakte
 * Kader- und Rückmelde-Vorschau auf.
 */
export function getStaffUpcomingReadiness(
  upcomingEvents: readonly EventDTO[],
  totalPlayers: number,
  limit = 4
): StaffEventReadinessItem[] {
  const lowThreshold = totalPlayers >= 10 ? 8 : Math.max(1, Math.ceil(totalPlayers * 0.5));

  return upcomingEvents.slice(0, Math.max(0, limit)).map((event) => {
    const { accepted, maybe, declined, pending } = event.summary;
    const responded = accepted + maybe + declined;
    const responseRate =
      totalPlayers > 0
        ? Math.min(100, Math.round((responded / totalPlayers) * 100))
        : 0;
    const nominatedCount = event.matchDetails?.nominatedMemberIds.length ?? 0;
    const needsNomination =
      event.type === "MATCH" && Boolean(event.matchDetails) && nominatedCount === 0;
    const isLowAttendance = totalPlayers > 0 && accepted < lowThreshold;

    return {
      event,
      accepted,
      maybe,
      declined,
      pending,
      responseRate,
      nominatedCount,
      needsNomination,
      isLowAttendance,
    };
  });
}

export interface UnavailablePlayerItem {
  memberId: string;
  name: string;
  avatarUrl?: string | null;
  jerseyNumber: number | null;
  status: "INJURED" | "UNAVAILABLE";
  injuryBodyArea: InjuryBodyArea | null;
  injuryCapability: InjuryTrainingCapability | null;
  medicalSportsBan: boolean;
  unavailableUntil: string | null;
  injuryNote: string | null;
  isExpired: boolean;
}

/**
 * Liefert aktuell verletzte oder abwesende Spieler für das Trainer-Ausfall-Radar.
 * Sensible Details werden ausschließlich übernommen, wenn `canViewSensitive === true`.
 */
export function getUnavailableRosterPlayers(
  members: readonly TeamMemberResponseDTO[],
  now: Date = new Date()
): UnavailablePlayerItem[] {
  return members
    .filter(
      (m) =>
        hasMemberRole(m, "PLAYER") &&
        (m.availabilityStatus === "INJURED" ||
          m.availabilityStatus === "UNAVAILABLE")
    )
    .map((m) => {
      const sensitive = m.canViewSensitive ? m : null;
      const unavailableUntil = sensitive?.unavailableUntil ?? null;
      return {
        memberId: m.id,
        name: `${m.firstName} ${m.lastName}`.trim(),
        avatarUrl: m.avatarUrl ?? null,
        jerseyNumber: m.jerseyNumber,
        status: m.availabilityStatus as "INJURED" | "UNAVAILABLE",
        injuryBodyArea: sensitive?.injuryBodyArea ?? null,
        injuryCapability: sensitive?.injuryCapability ?? null,
        medicalSportsBan: sensitive?.medicalSportsBan ?? false,
        unavailableUntil,
        injuryNote: sensitive?.injuryNote ?? null,
        isExpired: isUnavailableUntilExpired(unavailableUntil, now),
      };
    })
    .sort((a, b) => {
      if (a.medicalSportsBan !== b.medicalSportsBan) {
        return a.medicalSportsBan ? -1 : 1;
      }
      if (a.status !== b.status) return a.status === "INJURED" ? -1 : 1;
      return a.name.localeCompare(b.name, "de");
    });
}

export interface ManagerOrgAlerts {
  openTeamDutySlots: number;
  swapRequestCount: number;
  minorsMissingEmergencyContact: number;
  unclaimedPlayersCount: number;
  totalAlerts: number;
}

/**
 * Berechnet akute Orga-Lücken für Betreuer (TEAM_MANAGER) und Trainer:
 * offene Team-Dienste, Tauschgesuche, fehlende Notfallkontakte bei Minderjährigen (nur wenn sichtbar)
 * sowie unbeanspruchte Spieler-Profile.
 */
export function getManagerOrgAlerts(params: {
  members: readonly TeamMemberResponseDTO[];
  duties: readonly WorkDutyDTO[];
  teamId: string;
  nowMs?: number;
}): ManagerOrgAlerts {
  const nowMs = params.nowMs ?? Date.now();
  const cutoff = nowMs - PAST_DUTY_CUTOFF_MS;

  let openTeamDutySlots = 0;
  let swapRequestCount = 0;

  for (const duty of params.duties) {
    const belongsToTeam =
      duty.teamId === params.teamId || duty.assignedTeamId === params.teamId;
    if (!belongsToTeam) continue;

    const refIso = duty.endAt ?? duty.startAt;
    if (refIso) {
      const refMs = new Date(refIso).getTime();
      if (!Number.isNaN(refMs) && refMs < cutoff) continue;
    }

    openTeamDutySlots += Math.max(0, duty.openSlots);
    swapRequestCount += duty.assignments.filter(
      (a) => a.status === "SWAP_REQUESTED"
    ).length;
  }

  const players = params.members.filter((m) => hasMemberRole(m, "PLAYER"));
  const unclaimedPlayersCount = players.filter((m) => !m.isClaimed).length;
  const minorsMissingEmergencyContact = players.filter(
    (m) =>
      m.isMinor &&
      m.canViewSensitive &&
      (!m.emergencyContact || m.emergencyContact.trim().length === 0)
  ).length;

  const totalAlerts =
    (openTeamDutySlots > 0 ? 1 : 0) +
    (swapRequestCount > 0 ? 1 : 0) +
    (minorsMissingEmergencyContact > 0 ? 1 : 0) +
    (unclaimedPlayersCount > 0 ? 1 : 0);

  return {
    openTeamDutySlots,
    swapRequestCount,
    minorsMissingEmergencyContact,
    unclaimedPlayersCount,
    totalAlerts,
  };
}

/**
 * Filtert aktuelle Spielplan-Änderungen aus dem Liga-Sync innerhalb der letzten `days` Tage.
 */
export function getRecentLeagueChanges(
  logs: readonly LeagueSyncChangeLogDTO[],
  nowMs: number = Date.now(),
  days = 7,
  limit = 3
): LeagueSyncChangeLogDTO[] {
  const cutoff = nowMs - days * DAY_MS;
  return [...logs]
    .filter((log) => {
      const ms = new Date(log.detectedAt).getTime();
      return !Number.isNaN(ms) && ms >= cutoff;
    })
    .sort(
      (a, b) =>
        new Date(b.detectedAt).getTime() - new Date(a.detectedAt).getTime()
    )
    .slice(0, Math.max(0, limit));
}

// ============================================================================
// Eltern (PARENT)
// ============================================================================

export interface EventCarpoolSummary {
  totalCarpools: number;
  totalAvailableSeats: number;
  bookedDriverName: string | null;
  bookedDriverAvatarUrl?: string | null;
  isOwnDriver: boolean;
}

/**
 * Fasst Fahrgemeinschaften für einen Termin kompakt für Eltern & Betreuer zusammen.
 */
export function summarizeEventCarpools(
  carpools: readonly CarpoolDTO[],
  relevantMemberIds: readonly string[],
  currentUserId?: string | null
): EventCarpoolSummary {
  const memberSet = new Set(relevantMemberIds);
  let totalAvailableSeats = 0;
  let bookedDriverName: string | null = null;
  let bookedDriverAvatarUrl: string | null = null;
  let isOwnDriver = false;

  for (const c of carpools) {
    totalAvailableSeats += Math.max(0, c.availableSeats);
    if (
      memberSet.has(c.driverMemberId) ||
      (currentUserId != null && c.driverUserId === currentUserId)
    ) {
      isOwnDriver = true;
    }
    if (
      !bookedDriverName &&
      c.bookings.some(
        (b) =>
          memberSet.has(b.passengerMemberId) ||
          (currentUserId != null && b.bookedByUserId === currentUserId)
      )
    ) {
      bookedDriverName = `${c.driverFirstName} ${c.driverLastName}`.trim();
      bookedDriverAvatarUrl = c.driverAvatarUrl ?? null;
    }
  }

  return {
    totalCarpools: carpools.length,
    totalAvailableSeats,
    bookedDriverName,
    bookedDriverAvatarUrl,
    isOwnDriver,
  };
}

export interface GuardianChildEmergencyCheck {
  childMemberId: string;
  childName: string;
  teamId: string;
  teamName: string;
}

/**
 * Findet verknüpfte Kinder (optional auf das aktive Team eingegrenzt), bei denen noch
 * kein Notfallkontakt hinterlegt ist.
 */
export function getChildrenMissingEmergencyContact(
  guardianLinks: readonly {
    childMemberId: string;
    childFirstName: string;
    childLastName: string;
    teamId: string;
    teamName: string;
    childEmergencyContact?: string | null;
  }[],
  activeTeamId?: string | null
): GuardianChildEmergencyCheck[] {
  return guardianLinks
    .filter(
      (g) =>
        (!activeTeamId || g.teamId === activeTeamId) &&
        (!g.childEmergencyContact ||
          g.childEmergencyContact.trim().length === 0)
    )
    .map((g) => ({
      childMemberId: g.childMemberId,
      childName: `${g.childFirstName} ${g.childLastName}`.trim(),
      teamId: g.teamId,
      teamName: g.teamName,
    }));
}

// ============================================================================
// Kassenwart (TREASURER)
// ============================================================================

/**
 * Liefert offene Strafen (älteste zuerst, damit überfällige Posten sofort auffallen).
 */
export function getTreasurerOpenFines(
  entries: readonly TeamCashEntryDTO[],
  limit = 4
): TeamCashEntryDTO[] {
  return entries
    .filter((e) => e.type === "FINE" && e.status === "OPEN")
    .sort(
      (a, b) =>
        new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
    )
    .slice(0, Math.max(0, limit));
}

/**
 * Markiert eine offene Strafe optimistisch als bezahlt und aktualisiert die
 * Kassen-Kennzahlen exakt in Cent ohne Reload.
 */
export function applyOptimisticCashEntryPaid(
  overview: CashboxOverviewDTO,
  entryId: string,
  viewerMemberIds: ReadonlySet<string> = new Set(),
  paidAt: string = new Date().toISOString()
): CashboxOverviewDTO {
  const target = overview.entries.find((e) => e.id === entryId);
  if (!target || target.status === "PAID") {
    return overview;
  }

  const nextEntries: TeamCashEntryDTO[] = overview.entries.map((e) =>
    e.id === entryId ? { ...e, status: "PAID", paidAt } : e
  );

  const summary = { ...overview.summary };
  if (target.type === "FINE") {
    summary.balanceCents += target.amountCents;
    summary.totalPaidFinesCents += target.amountCents;
    summary.openFinesTotalCents = Math.max(
      0,
      summary.openFinesTotalCents - target.amountCents
    );
    summary.openFinesCount = Math.max(0, summary.openFinesCount - 1);
    if (target.memberId && viewerMemberIds.has(target.memberId)) {
      summary.myOpenFinesCents = Math.max(
        0,
        summary.myOpenFinesCents - target.amountCents
      );
      summary.myOpenFinesCount = Math.max(0, summary.myOpenFinesCount - 1);
    }
  } else if (target.type === "INCOME") {
    summary.balanceCents += target.amountCents;
    summary.totalIncomeCents += target.amountCents;
  } else if (target.type === "EXPENSE") {
    summary.balanceCents -= target.amountCents;
    summary.totalExpensesCents += target.amountCents;
  }

  return {
    ...overview,
    entries: nextEntries,
    summary,
  };
}

// ============================================================================
// Vereinshelfer (HELPER)
// ============================================================================

/**
 * Liefert offene, anstehende Vereins- und Team-Dienste mit freien Plätzen,
 * für die der Nutzer noch nicht selbst eingeteilt ist.
 */
export function getOpenClaimableDuties(
  duties: readonly WorkDutyDTO[],
  params: {
    userId: string;
    memberId?: string | null;
    nowMs?: number;
    limit?: number;
  }
): WorkDutyDTO[] {
  const nowMs = params.nowMs ?? Date.now();
  const cutoff = nowMs - PAST_DUTY_CUTOFF_MS;
  const limit = params.limit ?? 4;

  return duties
    .filter((duty) => {
      if (duty.openSlots <= 0) return false;
      const refIso = duty.endAt ?? duty.startAt;
      if (refIso) {
        const refMs = new Date(refIso).getTime();
        if (!Number.isNaN(refMs) && refMs < cutoff) return false;
      }
      const alreadyAssigned = duty.assignments.some(
        (a) =>
          (a.status === "ASSIGNED" || a.status === "SWAP_REQUESTED") &&
          (a.assignedMemberUserId === params.userId ||
            (params.memberId != null && a.assignedMemberId === params.memberId))
      );
      return !alreadyAssigned;
    })
    .sort((a, b) => {
      const aMs = a.startAt
        ? new Date(a.startAt).getTime()
        : Number.POSITIVE_INFINITY;
      const bMs = b.startAt
        ? new Date(b.startAt).getTime()
        : Number.POSITIVE_INFINITY;
      if (aMs !== bMs) return aMs - bMs;
      return a.title.localeCompare(b.title, "de");
    })
    .slice(0, Math.max(0, limit));
}

/**
 * Extrahiert das persönliche Arbeitsstunden-Konto eines Mitglieds aus der Team-Übersicht.
 */
export function getMyWorkHoursSummary(
  summary: TeamWorkHoursSummaryDTO | null | undefined,
  memberId: string | null | undefined
): MemberWorkHoursDTO | null {
  if (!summary || !memberId) return null;
  return summary.members.find((m) => m.memberId === memberId) ?? null;
}

// ============================================================================
// Vereins-Admin (CLUB_ADMIN)
// ============================================================================

export interface ClubAdminNextMatchdaySummary {
  matchday: MatchdayDTO;
  totalSlots: number;
  assignedSlots: number;
  openSlots: number;
}

export interface ClubAdminSummary {
  clubTeamsCount: number;
  openClubDutySlots: number;
  swapRequestCount: number;
  nextMatchday: ClubAdminNextMatchdaySummary | null;
  missingClubLogo: boolean;
}

/**
 * Verdichtet Vereins-Kennzahlen für die Vereins-Admin-Startseite:
 * Anzahl Mannschaften, offene Vereins-/Heimspieltag-Dienste, nächster Heimspieltag
 * inkl. Dienst-Besetzungsgrad sowie fehlendes Vereinslogo.
 */
export function getClubAdminSummary(params: {
  clubTeamsCount: number;
  clubLogoUrl: string | null | undefined;
  matchdays: readonly MatchdayDTO[];
  duties: readonly WorkDutyDTO[];
  nowMs?: number;
}): ClubAdminSummary {
  const nowMs = params.nowMs ?? Date.now();
  const cutoff = nowMs - PAST_DUTY_CUTOFF_MS;

  let openClubDutySlots = 0;
  let swapRequestCount = 0;

  for (const duty of params.duties) {
    const refIso = duty.endAt ?? duty.startAt;
    if (refIso) {
      const refMs = new Date(refIso).getTime();
      if (!Number.isNaN(refMs) && refMs < cutoff) continue;
    }
    openClubDutySlots += Math.max(0, duty.openSlots);
    swapRequestCount += duty.assignments.filter(
      (a) => a.status === "SWAP_REQUESTED"
    ).length;
  }

  const upcomingMatchdays = [...params.matchdays]
    .filter((md) => {
      const ms = new Date(md.date).getTime();
      return !Number.isNaN(ms) && ms >= cutoff;
    })
    .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

  const firstMatchday = upcomingMatchdays[0] ?? null;
  let nextMatchday: ClubAdminNextMatchdaySummary | null = null;
  if (firstMatchday) {
    const mdDuties = params.duties.filter(
      (d) => d.matchdayId === firstMatchday.id
    );
    const totalSlots = mdDuties.reduce((sum, d) => sum + d.slotsNeeded, 0);
    const openSlots = mdDuties.reduce(
      (sum, d) => sum + Math.max(0, d.openSlots),
      0
    );
    const assignedSlots = Math.max(0, totalSlots - openSlots);
    nextMatchday = {
      matchday: firstMatchday,
      totalSlots,
      assignedSlots,
      openSlots,
    };
  }

  return {
    clubTeamsCount: params.clubTeamsCount,
    openClubDutySlots,
    swapRequestCount,
    nextMatchday,
    missingClubLogo: !params.clubLogoUrl,
  };
}
