import {
  formatGermanCalendarDate,
  GERMAN_TIME_ZONE,
  isValidCalendarDate,
  type DateInput,
} from "../date-time";
import type { EventDTO } from "../schemas/event";
import {
  AVAILABILITY_STATUS_LABELS,
  INJURY_BODY_AREA_LABELS,
  INJURY_TRAINING_CAPABILITY_LABELS,
  type AvailabilityStatus,
  type InjuryBodyArea,
  type InjuryTrainingCapability,
} from "../schemas/handball";
import type { TeamMemberResponseDTO } from "../schemas/member";
import { isEventRsvpLocked } from "./player-dashboard";

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

/**
 * Konvertiert einen Zeitstempel zeitzonenstabil in das Kalenderdatum (`YYYY-MM-DD`)
 * in `Europe/Berlin`. Reine ISO-Kalenderdaten (`YYYY-MM-DD`) bleiben unverändert.
 */
export function toBerlinIsoDate(value: DateInput): string | null {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "string") {
    const trimmed = value.trim();
    const pureDate = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (pureDate) {
      const y = Number(pureDate[1]);
      const m = Number(pureDate[2]);
      const d = Number(pureDate[3]);
      return isValidCalendarDate(y, m, d) ? trimmed : null;
    }
  }
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;

  try {
    const parts = new Intl.DateTimeFormat("de-DE", {
      timeZone: GERMAN_TIME_ZONE,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(date);
    const map: Record<string, string> = {};
    for (const part of parts) {
      if (part.type !== "literal") map[part.type] = part.value;
    }
    if (map.year && map.month && map.day) {
      return `${map.year}-${map.month.padStart(2, "0")}-${map.day.padStart(2, "0")}`;
    }
  } catch {
    // Fallback auf lokale Komponenten
  }
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

/**
 * Konvertiert ein normalisiertes Kalenderdatum (`YYYY-MM-DD`) in ein UTC-Mitternachts-Date
 * zur verlustfreien Persistenz in PostgreSQL (`TIMESTAMP(3)`).
 */
export function calendarIsoToUtcDate(
  iso: string | null | undefined
): Date | null {
  if (!iso) return null;
  const match = iso.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (!isValidCalendarDate(year, month, day)) return null;
  return new Date(Date.UTC(year, month - 1, day, 0, 0, 0, 0));
}

/**
 * Konvertiert ein gespeichertes UTC-Mitternachts-Date (oder ISO-String) in `YYYY-MM-DD`.
 */
export function utcDateToCalendarIso(
  value: Date | string | null | undefined
): string | null {
  if (!value) return null;
  if (typeof value === "string") {
    const match = value.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!match) return null;
    const y = Number(match[1]);
    const m = Number(match[2]);
    const d = Number(match[3]);
    return isValidCalendarDate(y, m, d) ? `${match[1]}-${match[2]}-${match[3]}` : null;
  }
  if (Number.isNaN(value.getTime())) return null;
  return `${value.getUTCFullYear()}-${pad2(value.getUTCMonth() + 1)}-${pad2(value.getUTCDate())}`;
}

/**
 * Formatiert ein Kalenderdatum kompakt als `TT.MM.` (im selben Jahr) oder `TT.MM.JJJJ`.
 */
export function formatCalendarDateCompactDe(
  iso: string | null | undefined,
  now: Date = new Date()
): string {
  const normalized = utcDateToCalendarIso(iso);
  if (!normalized) return "";
  const full = formatGermanCalendarDate(normalized);
  const currentBerlin = toBerlinIsoDate(now);
  if (currentBerlin && normalized.slice(0, 4) === currentBerlin.slice(0, 4)) {
    return full.slice(0, 6); // "TT.MM."
  }
  return full;
}

/**
 * Prüft, ob ein angegebenes `unavailableUntil`-Datum streng vor dem heutigen
 * deutschen Kalendertag liegt (inkl. aktuellem Tag gilt es noch als aktiv).
 */
export function isUnavailableUntilExpired(
  unavailableUntil: string | null | undefined,
  now: Date = new Date()
): boolean {
  const untilIso = utcDateToCalendarIso(unavailableUntil);
  if (!untilIso) return false;
  const todayIso = toBerlinIsoDate(now);
  if (!todayIso) return false;
  return untilIso < todayIso;
}

/**
 * Addiert `days` Tage auf das heutige deutsche Kalenderdatum und liefert `YYYY-MM-DD`.
 */
export function addDaysFromTodayIso(days: number, now: Date = new Date()): string {
  const todayIso = toBerlinIsoDate(now) ?? "2026-01-01";
  const base = calendarIsoToUtcDate(todayIso) ?? new Date(Date.UTC(2026, 0, 1));
  base.setUTCDate(base.getUTCDate() + days);
  return utcDateToCalendarIso(base) ?? todayIso;
}

/**
 * Ermittelt alle anstehenden, nicht abgesagten Termine bis einschließlich `unavailableUntilIso`
 * (in `Europe/Berlin`), für die `memberId` noch nicht abgesagt hat und die noch rückmeldbar sind.
 */
export function getEventsInUnavailableRange(
  events: readonly EventDTO[],
  memberId: string,
  unavailableUntilIso: string | null | undefined,
  options: { nowMs?: number; isStaff?: boolean } = {}
): EventDTO[] {
  const untilIso = utcDateToCalendarIso(unavailableUntilIso);
  if (!untilIso) return [];
  const nowMs = options.nowMs ?? Date.now();
  const isStaff = options.isStaff ?? false;

  return events
    .filter((ev) => {
      if (ev.isCancelled) return false;
      const startMs = new Date(ev.startAt).getTime();
      if (Number.isNaN(startMs) || startMs < nowMs) return false;
      const eventDateIso = toBerlinIsoDate(ev.startAt);
      if (!eventDateIso || eventDateIso > untilIso) return false;
      if (isEventRsvpLocked(ev, isStaff, nowMs)) return false;
      const existing = ev.attendances.find((a) => a.memberId === memberId);
      if (existing?.status === "DECLINED") return false;
      return true;
    })
    .sort(
      (a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime()
    );
}

export interface AvailabilityDetailsLike {
  availabilityStatus: AvailabilityStatus;
  injuryBodyArea?: InjuryBodyArea | null;
  injuryCapability?: InjuryTrainingCapability | null;
  medicalSportsBan?: boolean;
  unavailableUntil?: string | null;
  injuryNote?: string | null;
}

/**
 * Erzeugt eine prägnante, DSGVO-geschützte Absagenotiz für automatisch abgesagte Termine.
 */
export function buildAutoDeclineReason(
  status: "INJURED" | "UNAVAILABLE",
  details: Omit<AvailabilityDetailsLike, "availabilityStatus">
): string | null {
  const parts: string[] = [];

  if (status === "INJURED") {
    if (details.medicalSportsBan) {
      parts.push("Ärztliches Sportverbot");
    }
    if (details.injuryBodyArea) {
      parts.push(INJURY_BODY_AREA_LABELS[details.injuryBodyArea].short);
    }
    if (details.injuryCapability && !details.medicalSportsBan) {
      parts.push(INJURY_TRAINING_CAPABILITY_LABELS[details.injuryCapability].label);
    }
  }

  if (details.unavailableUntil) {
    const formatted = formatGermanCalendarDate(details.unavailableUntil);
    if (formatted) {
      parts.push(`bis ${formatted}`);
    }
  }

  const trimmedNote = details.injuryNote?.trim();
  if (trimmedNote && parts.length === 0) {
    parts.push(trimmedNote);
  }

  const joined = parts.join(" · ").trim();
  if (!joined) return null;
  return joined.length > 300 ? `${joined.slice(0, 297)}…` : joined;
}

export interface FormattedAvailabilitySummary {
  /** Kompaktes Badge-Label für Staff/Selbst (z. B. `Sportverbot · bis 18.05.`). */
  badgeLabel: string;
  /** Strukturierte Detail-Bausteine für Metazeilen (z. B. `["Sprunggelenk", "Reha", "bis 18.05."]`). */
  summaryParts: string[];
  /** Ob das angegebene Enddatum in der Vergangenheit liegt. */
  isExpired: boolean;
  /** Ob mindestens eine optionale Angabe gepflegt ist. */
  hasDetails: boolean;
}

/**
 * Formatiert sensible Verletzungs- und Ausfalldetails kompakt und lesbar
 * für Trainer-Ausfall-Radar, Kader-Badges (Staff) und den eigenen Status-Umschalter.
 */
export function formatMemberAvailabilityDetails(
  member: AvailabilityDetailsLike,
  options: { now?: Date; compactDate?: boolean } = {}
): FormattedAvailabilitySummary {
  const now = options.now ?? new Date();
  const compactDate = options.compactDate ?? true;
  const isExpired = isUnavailableUntilExpired(member.unavailableUntil, now);

  if (member.availabilityStatus === "FIT") {
    return {
      badgeLabel: AVAILABILITY_STATUS_LABELS.FIT,
      summaryParts: [],
      isExpired: false,
      hasDetails: Boolean(member.injuryNote?.trim()),
    };
  }

  const dateText = member.unavailableUntil
    ? compactDate
      ? formatCalendarDateCompactDe(member.unavailableUntil, now)
      : formatGermanCalendarDate(member.unavailableUntil)
    : "";

  const isInjured = member.availabilityStatus === "INJURED";
  const summaryParts: string[] = [];

  if (isInjured && member.medicalSportsBan) {
    summaryParts.push("Sportverbot");
  }
  if (isInjured && member.injuryBodyArea) {
    summaryParts.push(INJURY_BODY_AREA_LABELS[member.injuryBodyArea].short);
  }
  if (isInjured && member.injuryCapability) {
    const capLabel = INJURY_TRAINING_CAPABILITY_LABELS[member.injuryCapability].short;
    if (!(member.medicalSportsBan && member.injuryCapability === "NONE")) {
      summaryParts.push(capLabel);
    }
  }
  if (dateText) {
    summaryParts.push(isExpired ? `bis ${dateText} (abgelaufen)` : `bis ${dateText}`);
  }

  let badgeLabel = AVAILABILITY_STATUS_LABELS[member.availabilityStatus];
  if (isInjured && member.medicalSportsBan) {
    badgeLabel = dateText ? `Sportverbot · bis ${dateText}` : "Sportverbot";
  } else if (dateText) {
    const prefix = isInjured ? "Verletzt" : "Abwesend";
    badgeLabel = `${prefix} · bis ${dateText}`;
  } else if (isInjured && member.injuryCapability) {
    badgeLabel = `Verletzt · ${INJURY_TRAINING_CAPABILITY_LABELS[member.injuryCapability].short}`;
  }

  const hasDetails = Boolean(
    member.medicalSportsBan ||
      member.injuryBodyArea ||
      member.injuryCapability ||
      member.unavailableUntil ||
      member.injuryNote?.trim()
  );

  return {
    badgeLabel,
    summaryParts,
    isExpired,
    hasDetails,
  };
}

export interface EventRestrictionWarning {
  restricted: boolean;
  severity: "ban" | "injured" | "unavailable" | null;
  shortTag: string | null;
  message: string | null;
}

/**
 * Prüft für die Spieltags-Nominierung, ob ein Spieler am Spieltag voraussichtlich
 * durch Sportverbot, Verletzung oder Abwesenheit eingeschränkt ist.
 * Bewusst nicht-blockierend – dient der Trainer-Fürsorgepflicht.
 */
export function getEventRestrictionWarning(
  member: TeamMemberResponseDTO,
  eventStartAt: DateInput
): EventRestrictionWarning {
  if (member.availabilityStatus === "FIT") {
    return { restricted: false, severity: null, shortTag: null, message: null };
  }

  const eventDateIso = toBerlinIsoDate(eventStartAt);
  const sensitive = member.canViewSensitive ? member : null;
  const untilIso = sensitive?.unavailableUntil ?? null;

  // Wenn ein Enddatum gepflegt ist und der Spieltag streng NACH diesem Datum liegt,
  // ist der Spieler voraussichtlich wieder einsatzbereit -> keine Warnung.
  if (untilIso && eventDateIso && eventDateIso > untilIso) {
    return { restricted: false, severity: null, shortTag: null, message: null };
  }

  const displayName = `${member.jerseyNumber ? `#${member.jerseyNumber} ` : ""}${member.firstName} ${member.lastName}`.trim();
  const formattedUntil = untilIso ? formatGermanCalendarDate(untilIso) : null;
  const bodyAreaLabel = sensitive?.injuryBodyArea
    ? INJURY_BODY_AREA_LABELS[sensitive.injuryBodyArea].short
    : null;

  if (member.availabilityStatus === "INJURED") {
    if (sensitive?.medicalSportsBan) {
      const details = [
        formattedUntil ? `bis ${formattedUntil}` : null,
        bodyAreaLabel,
      ]
        .filter(Boolean)
        .join(", ");
      return {
        restricted: true,
        severity: "ban",
        shortTag: "Sportverbot",
        message: `${displayName} hat ein ärztliches Sportverbot${details ? ` (${details})` : ""}.`,
      };
    }

    const capLabel = sensitive?.injuryCapability
      ? INJURY_TRAINING_CAPABILITY_LABELS[sensitive.injuryCapability].label
      : null;
    const details = [
      capLabel,
      bodyAreaLabel,
      formattedUntil ? `bis ${formattedUntil}` : null,
    ]
      .filter(Boolean)
      .join(" · ");

    return {
      restricted: true,
      severity: "injured",
      shortTag: "Verletzt",
      message: `${displayName} ist aktuell verletzt gemeldet${details ? ` (${details})` : ""}.`,
    };
  }

  return {
    restricted: true,
    severity: "unavailable",
    shortTag: "Abwesend",
    message: `${displayName} ist aktuell als abwesend gemeldet${formattedUntil ? ` (bis ${formattedUntil})` : ""}.`,
  };
}
