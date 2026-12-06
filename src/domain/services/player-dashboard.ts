import {
  formatGermanDate,
  GERMAN_TIME_ZONE,
} from "../date-time";
import type {
  TeamAnnouncementDTO,
  TeamPollDTO,
} from "../schemas/community";
import type {
  WorkDutyAssignmentDTO,
  WorkDutyDTO,
} from "../schemas/duty";
import {
  formatMatchScore,
  getMatchOutcome,
  type EventAttendanceResponseDTO,
  type EventDTO,
  type MatchOutcome,
  type VenueDTO,
} from "../schemas/event";
import type { RsvpStatus } from "../schemas/handball";

const UPCOMING_EVENT_CUTOFF_MS = 2 * 60 * 60 * 1000;
const PAST_DUTY_CUTOFF_MS = 4 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export interface PersonalDutyItem {
  duty: WorkDutyDTO;
  assignment: WorkDutyAssignmentDTO;
  isLaundry: boolean;
  isSwapRequested: boolean;
}

export interface RsvpDeadlineState {
  deadlineAt: string;
  isUrgent: boolean;
  isExpired: boolean;
}

export interface CompletedMatchFormItem {
  eventId: string;
  opponentName: string;
  isHome: boolean;
  startAt: string;
  outcome: MatchOutcome;
  scoreText: string;
  scoreWithHalfText: string;
}

export interface PlayerSeasonSummary {
  played: number;
  wins: number;
  draws: number;
  losses: number;
  plusPoints: number;
  minusPoints: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDiff: number;
  lastMatch: CompletedMatchFormItem;
  recentForm: CompletedMatchFormItem[];
}

/**
 * Liefert alle nicht abgesagten, anstehenden Termine (inkl. laufender Termine bis 2h nach Start),
 * aufsteigend nach Startzeit sortiert.
 */
export function getUpcomingEvents(
  events: readonly EventDTO[],
  nowMs: number = Date.now()
): EventDTO[] {
  const cutoff = nowMs - UPCOMING_EVENT_CUTOFF_MS;
  return events
    .filter((e) => !e.isCancelled && new Date(e.startAt).getTime() >= cutoff)
    .sort(
      (a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime()
    );
}

/**
 * Findet das nächste anstehende Punktspiel mit Spieltagsdetails (optional ohne das bereits
 * im Hero angezeigte Event, um Duplikate zu vermeiden).
 */
export function getNextUpcomingMatch(
  upcomingEvents: readonly EventDTO[],
  excludeEventId?: string | null
): EventDTO | null {
  return (
    upcomingEvents.find(
      (e) =>
        e.type === "MATCH" &&
        e.matchDetails !== null &&
        e.id !== excludeEventId
    ) ?? null
  );
}

/**
 * Filtert bereits prominent angezeigte Termine (z. B. Hero + separates nächstes Punktspiel)
 * aus der Liste der weiteren anstehenden Termine heraus.
 */
export function getDashboardFollowUpEvents(
  upcomingEvents: readonly EventDTO[],
  excludedIds: readonly (string | null | undefined)[]
): EventDTO[] {
  const excluded = new Set(
    excludedIds.filter((id): id is string => typeof id === "string" && id.length > 0)
  );
  return upcomingEvents.filter((e) => !excluded.has(e.id));
}

/**
 * Ermittelt den aktuellen RSVP-Status eines Mitglieds für einen Termin.
 */
export function getMemberRsvpStatus(
  event: Pick<EventDTO, "attendances">,
  memberId: string
): RsvpStatus {
  const found = event.attendances.find((a) => a.memberId === memberId);
  return found?.status ?? "PENDING";
}

/**
 * Liefert einen Frist-Hinweis, solange der Spieler für den Termin noch keine Rückmeldung
 * abgegeben hat (`PENDING`) und eine Rückmeldefrist hinterlegt ist.
 */
export function getRsvpDeadlineState(
  event: Pick<EventDTO, "rsvpDeadlineAt" | "isCancelled">,
  currentStatus: RsvpStatus,
  nowMs: number = Date.now()
): RsvpDeadlineState | null {
  if (event.isCancelled || !event.rsvpDeadlineAt || currentStatus !== "PENDING") {
    return null;
  }
  const deadlineMs = new Date(event.rsvpDeadlineAt).getTime();
  if (Number.isNaN(deadlineMs)) {
    return null;
  }
  const diffMs = deadlineMs - nowMs;
  return {
    deadlineAt: event.rsvpDeadlineAt,
    isUrgent: diffMs >= 0 && diffMs <= DAY_MS,
    isExpired: diffMs < 0,
  };
}

/**
 * Prüft, ob die Rückmeldung für diesen Termin für Nicht-Staff bereits gesperrt ist
 * (abgesagt oder abgelaufene Rückmeldefrist).
 */
export function isEventRsvpLocked(
  event: Pick<EventDTO, "isCancelled" | "rsvpDeadlineAt">,
  isStaff: boolean,
  nowMs: number = Date.now()
): boolean {
  if (event.isCancelled) return true;
  if (isStaff) return false;
  if (!event.rsvpDeadlineAt) return false;
  const deadlineMs = new Date(event.rsvpDeadlineAt).getTime();
  if (Number.isNaN(deadlineMs)) return false;
  return nowMs > deadlineMs;
}

/**
 * Prüft, ob mindestens eines der übergebenen Mitglieder im Spieltagskader nominiert ist.
 */
export function isAnyMemberNominated(
  event: Pick<EventDTO, "matchDetails">,
  memberIds: readonly string[]
): boolean {
  const nominated = event.matchDetails?.nominatedMemberIds;
  if (!nominated || nominated.length === 0 || memberIds.length === 0) {
    return false;
  }
  const nominatedSet = new Set(nominated);
  return memberIds.some((id) => nominatedSet.has(id));
}

export interface OptimisticRsvpInput {
  eventId: string;
  memberId: string;
  status: RsvpStatus;
  memberFirstName?: string;
  memberLastName?: string;
  respondedAt?: string;
  attendance?: EventAttendanceResponseDTO;
}

/**
 * Wendet eine einzelne RSVP-Änderung optimistisch (oder nach Server-Antwort)
 * auf die Terminliste an und aktualisiert `attendances` sowie `summary` konsistent.
 */
export function applyOptimisticRsvpToEvents(
  events: readonly EventDTO[],
  input: OptimisticRsvpInput
): EventDTO[] {
  return events.map((ev) => {
    if (ev.id !== input.eventId) return ev;

    const existingIndex = ev.attendances.findIndex(
      (a) => a.memberId === input.memberId
    );
    const existing = existingIndex >= 0 ? ev.attendances[existingIndex] : null;
    const prevStatus: RsvpStatus = existing?.status ?? "PENDING";
    const nextStatus: RsvpStatus = input.attendance?.status ?? input.status;

    const nextAttendance: EventAttendanceResponseDTO =
      input.attendance ??
      (existing
        ? {
            ...existing,
            status: nextStatus,
            respondedAt: input.respondedAt ?? new Date().toISOString(),
          }
        : {
            id: `optimistic-${ev.id}-${input.memberId}`,
            eventId: ev.id,
            memberId: input.memberId,
            memberFirstName: input.memberFirstName ?? "",
            memberLastName: input.memberLastName ?? "",
            memberJerseyNumber: null,
            memberPrimaryPosition: null,
            status: nextStatus,
            respondedAt: input.respondedAt ?? new Date().toISOString(),
            canViewSensitive: false,
          });

    const nextAttendances =
      existingIndex >= 0
        ? ev.attendances.map((a, idx) =>
            idx === existingIndex ? nextAttendance : a
          )
        : [...ev.attendances, nextAttendance];

    const summary = { ...ev.summary };
    if (prevStatus !== nextStatus) {
      if (prevStatus === "ACCEPTED") {
        summary.accepted = Math.max(0, summary.accepted - 1);
      } else if (prevStatus === "DECLINED") {
        summary.declined = Math.max(0, summary.declined - 1);
      } else if (prevStatus === "MAYBE") {
        summary.maybe = Math.max(0, summary.maybe - 1);
      } else if (prevStatus === "PENDING") {
        summary.pending = Math.max(0, summary.pending - 1);
      }

      if (nextStatus === "ACCEPTED") summary.accepted += 1;
      else if (nextStatus === "DECLINED") summary.declined += 1;
      else if (nextStatus === "MAYBE") summary.maybe += 1;
      else if (nextStatus === "PENDING") summary.pending += 1;
    }

    return {
      ...ev,
      attendances: nextAttendances,
      summary,
    };
  });
}

/**
 * Filtert alle aktiven, anstehenden Dienste des Spielers (oder verknüpfter Kinder)
 * über sämtliche Dienst-Kategorien (Zeitnehmer, Kiosk, Trikotwäsche, Aufbau etc.).
 */
export function getPersonalUpcomingDuties(
  duties: readonly WorkDutyDTO[],
  params: {
    userId: string;
    memberId?: string | null;
    linkedChildIds: ReadonlySet<string>;
    nowMs?: number;
  }
): PersonalDutyItem[] {
  const nowMs = params.nowMs ?? Date.now();
  const cutoff = nowMs - PAST_DUTY_CUTOFF_MS;
  const items: PersonalDutyItem[] = [];

  for (const duty of duties) {
    const referenceIso = duty.endAt ?? duty.startAt;
    if (referenceIso) {
      const refMs = new Date(referenceIso).getTime();
      if (!Number.isNaN(refMs) && refMs < cutoff) {
        continue;
      }
    }

    const matchingAssignment = duty.assignments.find(
      (a) =>
        (a.status === "ASSIGNED" || a.status === "SWAP_REQUESTED") &&
        (a.assignedMemberUserId === params.userId ||
          (params.memberId != null && a.assignedMemberId === params.memberId) ||
          (a.assignedMemberId !== null &&
            params.linkedChildIds.has(a.assignedMemberId)))
    );

    if (matchingAssignment) {
      items.push({
        duty,
        assignment: matchingAssignment,
        isLaundry: duty.category === "JERSEY_LAUNDRY",
        isSwapRequested: matchingAssignment.status === "SWAP_REQUESTED",
      });
    }
  }

  return items.sort((a, b) => {
    const aMs = a.duty.startAt
      ? new Date(a.duty.startAt).getTime()
      : Number.POSITIVE_INFINITY;
    const bMs = b.duty.startAt
      ? new Date(b.duty.startAt).getTime()
      : Number.POSITIVE_INFINITY;
    if (aMs !== bMs) return aMs - bMs;
    return a.duty.title.localeCompare(b.duty.title, "de");
  });
}

/**
 * Zählt offene Tauschgesuche anderer Teammitglieder bei anstehenden Diensten dieses Teams,
 * damit Mitspieler auf der Startseite sofort sehen, ob jemand Unterstützung braucht.
 */
export function getTeamDutySwapRequestsForViewer(
  duties: readonly WorkDutyDTO[],
  params: {
    teamId: string;
    userId: string;
    memberId?: string | null;
    linkedChildIds: ReadonlySet<string>;
    nowMs?: number;
  }
): number {
  const nowMs = params.nowMs ?? Date.now();
  const cutoff = nowMs - PAST_DUTY_CUTOFF_MS;
  let count = 0;

  for (const duty of duties) {
    const belongsToTeam =
      duty.teamId === params.teamId || duty.assignedTeamId === params.teamId;
    if (!belongsToTeam) continue;

    const referenceIso = duty.endAt ?? duty.startAt;
    if (referenceIso) {
      const refMs = new Date(referenceIso).getTime();
      if (!Number.isNaN(refMs) && refMs < cutoff) {
        continue;
      }
    }

    for (const a of duty.assignments) {
      if (a.status !== "SWAP_REQUESTED") continue;
      const isOwnOrChild =
        a.assignedMemberUserId === params.userId ||
        (params.memberId != null && a.assignedMemberId === params.memberId) ||
        (a.assignedMemberId !== null &&
          params.linkedChildIds.has(a.assignedMemberId));
      if (!isOwnOrChild) {
        count += 1;
      }
    }
  }

  return count;
}

/**
 * Markiert besonders zeitnahe Dienste oder Mitbring-Zusagen als "Heute" oder "Morgen"
 * (in deutscher Zeitzone).
 */
export function getDutyUrgencyLabel(
  startAt: string | null | undefined,
  nowMs: number = Date.now(),
  timeZone: string = GERMAN_TIME_ZONE
): "Heute" | "Morgen" | null {
  if (!startAt) return null;
  const dutyDate = formatGermanDate(startAt, { timeZone });
  if (!dutyDate) return null;
  const today = formatGermanDate(nowMs, { timeZone });
  if (dutyDate === today) return "Heute";
  const tomorrow = formatGermanDate(nowMs + DAY_MS, { timeZone });
  if (dutyDate === tomorrow) return "Morgen";
  return null;
}

/**
 * Liefert offene Team-Umfragen, bei denen der aktuelle Nutzer noch nicht abgestimmt hat.
 */
export function getOpenUnvotedPolls(polls: readonly TeamPollDTO[]): TeamPollDTO[] {
  return polls
    .filter((p) => !p.isClosed && !p.options.some((o) => o.votedByMe))
    .sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
}

/**
 * Liefert die wichtigsten Team-Ankündigungen (angepinnte zuerst, dann neueste).
 */
export function getDashboardAnnouncements(
  announcements: readonly TeamAnnouncementDTO[],
  limit = 3
): TeamAnnouncementDTO[] {
  return [...announcements]
    .sort((a, b) => {
      if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
      return (
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
    })
    .slice(0, Math.max(0, limit));
}

/**
 * Prüft, ob eine Team-Ankündigung innerhalb der letzten `freshDays` Tage erstellt wurde.
 */
export function isAnnouncementFresh(
  announcement: Pick<TeamAnnouncementDTO, "createdAt">,
  nowMs: number = Date.now(),
  freshDays = 3
): boolean {
  const createdMs = new Date(announcement.createdAt).getTime();
  if (Number.isNaN(createdMs)) return false;
  return createdMs >= nowMs - freshDays * DAY_MS;
}

/**
 * Berechnet aus allen gewerteten Punktspielen des Teams eine kompakte Handball-Saisonbilanz
 * (Plus:Minus-Punkte nach 2-Punkte-Regel, Tore/Differenz, letztes Ergebnis & letzte 5 Formspiele).
 */
export function getPlayerSeasonSummary(
  events: readonly EventDTO[]
): PlayerSeasonSummary | null {
  const completed = events
    .filter(
      (e) =>
        !e.isCancelled &&
        e.type === "MATCH" &&
        e.matchDetails !== null &&
        e.matchDetails.homeScoreFull !== null &&
        e.matchDetails.awayScoreFull !== null
    )
    .sort((a, b) => {
      const diff =
        new Date(a.startAt).getTime() - new Date(b.startAt).getTime();
      return diff !== 0 ? diff : a.id.localeCompare(b.id);
    });

  if (completed.length === 0) {
    return null;
  }

  let wins = 0;
  let draws = 0;
  let losses = 0;
  let goalsFor = 0;
  let goalsAgainst = 0;
  const items: CompletedMatchFormItem[] = [];

  for (const ev of completed) {
    const md = ev.matchDetails!;
    const outcome = getMatchOutcome(md);
    if (!outcome) continue;

    if (outcome === "WIN") wins += 1;
    else if (outcome === "DRAW") draws += 1;
    else losses += 1;

    const ownScore = md.isHome ? md.homeScoreFull! : md.awayScoreFull!;
    const opponentScore = md.isHome ? md.awayScoreFull! : md.homeScoreFull!;
    goalsFor += ownScore;
    goalsAgainst += opponentScore;

    const scoreText = `${md.homeScoreFull}:${md.awayScoreFull}`;
    const scoreWithHalfText = formatMatchScore(md) ?? scoreText;

    items.push({
      eventId: ev.id,
      opponentName: md.opponentName,
      isHome: md.isHome,
      startAt: ev.startAt,
      outcome,
      scoreText,
      scoreWithHalfText,
    });
  }

  if (items.length === 0) {
    return null;
  }

  return {
    played: items.length,
    wins,
    draws,
    losses,
    plusPoints: wins * 2 + draws,
    minusPoints: losses * 2 + draws,
    goalsFor,
    goalsAgainst,
    goalDiff: goalsFor - goalsAgainst,
    lastMatch: items[items.length - 1],
    recentForm: items.slice(-5),
  };
}

/**
 * Erzeugt einen sicheren Maps-/Navigations-Link für eine Halle
 * (bevorzugt gepflegte `mapsUrl`, sonst Google-Maps-Suche anhand der Adresse).
 */
export function buildVenueMapsHref(
  venue: Pick<VenueDTO, "mapsUrl" | "address" | "name"> | null | undefined
): string | null {
  if (!venue) return null;
  if (venue.mapsUrl && /^https?:\/\//i.test(venue.mapsUrl.trim())) {
    return venue.mapsUrl.trim();
  }
  const address = venue.address?.trim();
  if (address && address.length > 0) {
    const query = venue.name ? `${venue.name}, ${address}` : address;
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
  }
  return null;
}
