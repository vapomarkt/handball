import type { TeamPublicEventSource } from "../adapters/calendar-repositories";
import {
  formatDepartureTime,
  formatGermanDateTime,
  formatGermanTime,
  GERMAN_TIME_ZONE,
} from "../date-time";
import {
  ALLOWED_REMINDER_MINUTES,
  CalendarEntry,
  CalendarEntryBusyState,
  CalendarEntryStatus,
  CalendarPersonalDutySource,
  CalendarPersonalEventSource,
  CalendarPreferencesDTO,
  CalendarVenueInput,
  getDefaultCalendarDomain,
} from "../schemas/calendar";
import { DUTY_CATEGORY_LABELS, type DutyCategory } from "../schemas/duty";
import {
  EVENT_TYPE_LABELS,
  EventType,
  RESIN_POLICY_LABELS,
  RSVP_STATUS_LABELS,
} from "../schemas/event";
import { buildVenueMapsHref } from "./player-dashboard";

const DEFAULT_DURATION_MINUTES: Record<EventType, number> = {
  TRAINING: 90,
  MATCH: 90,
  TOURNAMENT: 240,
  CLUB_EVENT: 120,
};

/**
 * Reine, framework- und runtimefreie SHA-256-Implementierung (UTF-8 -> Hex),
 * damit `src/domain/` 100 % frei von Node-/Framework-Imports bleibt.
 */
export function sha256HexPure(input: string): string {
  const bytes = new TextEncoder().encode(input);
  const K = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1,
    0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
    0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786,
    0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147,
    0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
    0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b,
    0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a,
    0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
    0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ];
  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  const bitLen = bytes.length * 8;
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(bytes);
  padded[bytes.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  const w = new Uint32Array(64);
  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i++) {
      const s0 =
        ((w[i - 15] >>> 7) | (w[i - 15] << 25)) ^
        ((w[i - 15] >>> 18) | (w[i - 15] << 14)) ^
        (w[i - 15] >>> 3);
      const s1 =
        ((w[i - 2] >>> 17) | (w[i - 2] << 15)) ^
        ((w[i - 2] >>> 19) | (w[i - 2] << 13)) ^
        (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let h = h7;

    for (let i = 0; i < 64; i++) {
      const S1 =
        ((e >>> 6) | (e << 26)) ^
        ((e >>> 11) | (e << 21)) ^
        ((e >>> 25) | (e << 7));
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K[i] + w[i]) >>> 0;
      const S0 =
        ((a >>> 2) | (a << 30)) ^
        ((a >>> 13) | (a << 19)) ^
        ((a >>> 22) | (a << 10));
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }

  return [h0, h1, h2, h3, h4, h5, h6, h7]
    .map((x) => x.toString(16).padStart(8, "0"))
    .join("");
}

export function computeDefaultEventEnd(type: EventType, startAt: Date): Date {
  const minutes = DEFAULT_DURATION_MINUTES[type] ?? 90;
  return new Date(startAt.getTime() + minutes * 60_000);
}

export function computeDefaultDutyEnd(
  startAt: Date,
  hoursCredit: number
): Date {
  const minutes = Math.max(60, Math.round((hoursCredit || 2) * 60));
  return new Date(startAt.getTime() + minutes * 60_000);
}

export function formatVenueLocation(
  venue: CalendarVenueInput | null | undefined
): string | null {
  if (!venue) return null;
  const name = venue.name.trim();
  const address = venue.address?.trim() ?? "";
  if (name && address) return `${name}, ${address}`;
  return name || address || null;
}

export function extractVenueGeo(
  venue: CalendarVenueInput | null | undefined
): { lat: number; lng: number } | null {
  if (
    !venue ||
    typeof venue.latitude !== "number" ||
    typeof venue.longitude !== "number" ||
    !Number.isFinite(venue.latitude) ||
    !Number.isFinite(venue.longitude)
  ) {
    return null;
  }
  return { lat: venue.latitude, lng: venue.longitude };
}

export function computeCalendarEntryHash(
  entry: Omit<CalendarEntry, "contentHash" | "updatedAt" | "sequence">
): string {
  const canonical = JSON.stringify({
    sourceKey: entry.sourceKey,
    uid: entry.uid,
    kind: entry.kind,
    title: entry.title,
    description: entry.description,
    location: entry.location,
    geo: entry.geo,
    startAt: entry.startAt.toISOString(),
    endAt: entry.endAt.toISOString(),
    status: entry.status,
    busyState: entry.busyState,
    categories: entry.categories,
    deepLinkUrl: entry.deepLinkUrl,
    reminderMinutes: entry.reminderMinutes,
  });
  return sha256HexPure(canonical);
}

function resolveEventTimeRange(params: {
  type: EventType;
  startAt: Date;
  endAt: Date | null;
  meetingAt: Date | null;
  blockFromMeetingTime: boolean;
}): {
  calendarStartAt: Date;
  calendarEndAt: Date;
  usedMeetingStart: boolean;
} {
  const hasEarlierMeeting = Boolean(
    params.meetingAt && params.meetingAt.getTime() < params.startAt.getTime()
  );
  const usedMeetingStart = params.blockFromMeetingTime && hasEarlierMeeting;
  const calendarStartAt = usedMeetingStart ? params.meetingAt! : params.startAt;
  const baseEnd =
    params.endAt && params.endAt.getTime() > params.startAt.getTime()
      ? params.endAt
      : computeDefaultEventEnd(params.type, params.startAt);
  const calendarEndAt =
    baseEnd.getTime() > calendarStartAt.getTime()
      ? baseEnd
      : new Date(calendarStartAt.getTime() + 60 * 60_000);

  return { calendarStartAt, calendarEndAt, usedMeetingStart };
}

function buildEventDeepLink(appBaseUrl: string, eventId: string): string {
  const base = appBaseUrl.replace(/\/+$/, "");
  return `${base}/termine?eventId=${encodeURIComponent(eventId)}`;
}

function buildDutyDeepLink(appBaseUrl: string): string {
  const base = appBaseUrl.replace(/\/+$/, "");
  return `${base}/dienste`;
}

function isEventTypeEnabled(
  type: EventType,
  prefs: Pick<
    CalendarPreferencesDTO,
    "includeTraining" | "includeMatch" | "includeTournament" | "includeClubEvent"
  >
): boolean {
  switch (type) {
    case "TRAINING":
      return prefs.includeTraining;
    case "MATCH":
      return prefs.includeMatch;
    case "TOURNAMENT":
      return prefs.includeTournament;
    case "CLUB_EVENT":
      return prefs.includeClubEvent;
  }
}

export interface PersonalCalendarProjectionInput {
  events: readonly CalendarPersonalEventSource[];
  duties: readonly CalendarPersonalDutySource[];
  preferences: CalendarPreferencesDTO;
  appBaseUrl: string;
  distinctTeamCount: number;
  uidDomain?: string;
}

/**
 * Projiziert alle persönlichen Termine, Spiele, Kinder-Termine, Dienste & Buffet-Mitbringsel
 * eines Nutzers in kanonische, DSGVO-geprüfte `CalendarEntry`-Objekte.
 *
 * DSGVO-Garantie: Es werden ausschließlich eigene bzw. verknüpfte Kind-Statusinformationen
 * sowie allgemeine Hallen-/Spieltagsdaten aufgenommen – niemals fremde Absagegründe,
 * Verletzungshinweise, Notfallkontakte, Passnummern oder interne Trainer-Notizen.
 */
export function projectPersonalCalendarEntries(
  input: PersonalCalendarProjectionInput
): CalendarEntry[] {
  const {
    events,
    duties,
    preferences,
    appBaseUrl,
    distinctTeamCount,
    uidDomain = getDefaultCalendarDomain(),
  } = input;

  const selectedTeamsSet =
    preferences.selectedTeamIds.length > 0
      ? new Set(preferences.selectedTeamIds)
      : null;
  const showTeamPrefix =
    distinctTeamCount > 1 &&
    (!selectedTeamsSet || selectedTeamsSet.size > 1);

  const entries: CalendarEntry[] = [];

  for (const event of events) {
    if (selectedTeamsSet && !selectedTeamsSet.has(event.teamId)) {
      continue;
    }
    if (!isEventTypeEnabled(event.type, preferences)) {
      continue;
    }

    const hasRsvpSubjects = event.rsvps.length > 0;
    const allDeclined =
      hasRsvpSubjects && event.rsvps.every((r) => r.status === "DECLINED");
    const hasOpenOrMaybe =
      hasRsvpSubjects &&
      event.rsvps.some((r) => r.status === "PENDING" || r.status === "MAYBE");

    if (allDeclined && preferences.hideDeclinedEvents && !event.isCancelled) {
      continue;
    }

    const { calendarStartAt, calendarEndAt, usedMeetingStart } =
      resolveEventTimeRange({
        type: event.type,
        startAt: event.startAt,
        endAt: event.endAt,
        meetingAt: event.meetingAt,
        blockFromMeetingTime: preferences.blockFromMeetingTime,
      });

    const teamPrefix = showTeamPrefix ? `[${event.teamName}] ` : "";
    const startTimeDe = formatGermanTime(event.startAt, {
      timeZone: GERMAN_TIME_ZONE,
    });
    const meetingTimeDe = event.meetingAt
      ? formatGermanTime(event.meetingAt, { timeZone: GERMAN_TIME_ZONE })
      : null;

    let baseTitle = `${teamPrefix}${event.title}`;
    if (usedMeetingStart && startTimeDe) {
      const label = event.type === "MATCH" ? "Anwurf" : "Beginn";
      baseTitle = `${baseTitle} (${label} ${startTimeDe})`;
    }

    let status: CalendarEntryStatus = "CONFIRMED";
    let busyState: CalendarEntryBusyState = "BUSY";
    let title = baseTitle;

    if (event.isCancelled) {
      title = `ABGESAGT · ${baseTitle}`;
      status = "CANCELLED";
      busyState = "FREE";
    } else if (allDeclined) {
      title = `[Abgesagt] ${baseTitle}`;
      status = "CANCELLED";
      busyState = "FREE";
    } else if (hasOpenOrMaybe) {
      status = "TENTATIVE";
      busyState = "BUSY";
    }

    const deepLinkUrl = buildEventDeepLink(appBaseUrl, event.id);
    const lines: string[] = [];

    if (event.isCancelled) {
      lines.push("HINWEIS: Dieser Termin wurde vom Verein/Trainer abgesagt.");
      lines.push("");
    }

    lines.push(`${event.clubName} · ${event.teamName}`);
    lines.push(`Terminart: ${EVENT_TYPE_LABELS[event.type]}`);

    if (event.matchDetails) {
      const locLabel = event.matchDetails.isHome ? "Heimspiel" : "Auswärtsspiel";
      lines.push(`${locLabel} gegen ${event.matchDetails.opponentName}`);
      if (
        event.matchDetails.homeScoreFull !== null &&
        event.matchDetails.awayScoreFull !== null
      ) {
        lines.push(
          `Ergebnis: ${event.matchDetails.homeScoreFull}:${event.matchDetails.awayScoreFull}`
        );
      }
      const jerseyLabel = event.matchDetails.jerseySetName
        ? `${event.matchDetails.jerseySetName}${
            event.matchDetails.jerseySetColors
              ? ` (${event.matchDetails.jerseySetColors})`
              : ""
          }`
        : event.matchDetails.jerseyColor;
      if (jerseyLabel) {
        lines.push(`Trikots: ${jerseyLabel}`);
      }
    }

    if (meetingTimeDe) {
      const startLabel = event.type === "MATCH" ? "Anwurf" : "Beginn";
      lines.push(
        `Treffpunkt: ${meetingTimeDe} Uhr · ${startLabel}: ${startTimeDe} Uhr`
      );
    } else if (startTimeDe) {
      const startLabel = event.type === "MATCH" ? "Anwurf" : "Beginn";
      lines.push(`${startLabel}: ${startTimeDe} Uhr`);
    }

    if (hasRsvpSubjects) {
      if (event.rsvps.length === 1 && !event.rsvps[0].isChild) {
        const only = event.rsvps[0];
        lines.push(
          `Deine Rückmeldung: ${RSVP_STATUS_LABELS[only.status]}${
            only.isNominated ? " · Im Spieltagskader nominiert" : ""
          }`
        );
      } else {
        const statusSummary = event.rsvps
          .map(
            (r) =>
              `${r.displayName}: ${RSVP_STATUS_LABELS[r.status]}${
                r.isNominated ? " (Nominiert)" : ""
              }`
          )
          .join(" | ");
        lines.push(`Rückmeldung: ${statusSummary}`);
      }
      if (hasOpenOrMaybe && !event.isCancelled) {
        lines.push(`Jetzt zu- oder absagen: ${deepLinkUrl}`);
      }
    }

    if (
      event.teamUsesResin &&
      event.venue &&
      event.venue.resinPolicy !== "UNKNOWN"
    ) {
      const prefix =
        event.venue.resinPolicy === "RESIN_FORBIDDEN" ? "ACHTUNG: " : "";
      lines.push(
        `${prefix}Harz-Regel: ${RESIN_POLICY_LABELS[event.venue.resinPolicy]}`
      );
    }

    if (event.carpools.length > 0) {
      for (const cp of event.carpools) {
        const roleLabel =
          cp.role === "DRIVER"
            ? "Du fährst (Fahrgemeinschaft)"
            : cp.forName
              ? `Mitfahrt (${cp.forName})`
              : "Deine Mitfahrt";
        const depTime = formatDepartureTime(cp.departureTime, {
          timeZone: GERMAN_TIME_ZONE,
        });
        lines.push(
          `${roleLabel}: ab ${cp.departureLocation}${depTime ? ` (${depTime})` : ""}`
        );
      }
    }

    if (preferences.includeBuffetNotes && event.buffetContributions.length > 0) {
      const itemsText = event.buffetContributions
        .map((c) => {
          const qty = c.unit ? `${c.quantity} ${c.unit}` : `${c.quantity}x`;
          return `${qty} ${c.title}${c.brought ? " (erledigt)" : ""}`;
        })
        .join(", ");
      lines.push(`Dein Heimspiel-Buffet-Mitbringsel: ${itemsText}`);
    }

    if (event.description?.trim()) {
      lines.push("");
      lines.push(event.description.trim());
    }

    const mapsHref = buildVenueMapsHref(event.venue);
    if (mapsHref) {
      lines.push("");
      lines.push(`Route zur Halle: ${mapsHref}`);
    }

    lines.push(`Details in ThrowOff: ${deepLinkUrl}`);

    const updatedAt =
      event.matchDetails && event.matchDetails.updatedAt > event.updatedAt
        ? event.matchDetails.updatedAt
        : event.updatedAt;

    const baseEntry: Omit<CalendarEntry, "contentHash"> = {
      sourceKey: `event:${event.id}`,
      uid: `event-${event.id}@${uidDomain}`,
      kind: "EVENT",
      title,
      description: lines.join("\n"),
      location: formatVenueLocation(event.venue),
      geo: extractVenueGeo(event.venue),
      startAt: calendarStartAt,
      endAt: calendarEndAt,
      status,
      busyState,
      categories: [EVENT_TYPE_LABELS[event.type], event.teamName],
      deepLinkUrl,
      reminderMinutes: preferences.reminderMinutes,
      updatedAt,
      sequence: Math.max(0, Math.floor(updatedAt.getTime() / 1000)),
    };

    entries.push({
      ...baseEntry,
      contentHash: computeCalendarEntryHash(baseEntry),
    });
  }

  if (preferences.includeDuties) {
    for (const duty of duties) {
      const categoryLabel =
        DUTY_CATEGORY_LABELS[duty.category as DutyCategory] ?? "Dienst";
      const dutyEndAt =
        duty.endAt && duty.endAt.getTime() > duty.startAt.getTime()
          ? duty.endAt
          : computeDefaultDutyEnd(duty.startAt, duty.hoursCredit);

      const swapPrefix =
        duty.status === "SWAP_REQUESTED" ? "Tausch angefragt · " : "";
      const title = `${swapPrefix}Dienst: ${duty.title}`;
      const deepLinkUrl = buildDutyDeepLink(appBaseUrl);

      const lines: string[] = [
        `${duty.clubName}${duty.teamName ? ` · ${duty.teamName}` : ""}`,
        `Kategorie: ${categoryLabel}`,
        duty.isChild
          ? `Eingeteilt für: ${duty.assigneeDisplayName}`
          : "Eingeteilt: Du",
        `Zeitraum: ${formatGermanDateTime(duty.startAt, {
          includeWeekday: true,
          includeUhr: true,
          timeZone: GERMAN_TIME_ZONE,
        })} – ${formatGermanTime(dutyEndAt, {
          includeUhr: true,
          timeZone: GERMAN_TIME_ZONE,
        })}`,
        `Stundengutschrift: ${duty.hoursCredit.toLocaleString("de-DE")} Std.`,
      ];

      if (duty.status === "SWAP_REQUESTED") {
        lines.push("Status: Tausch angefragt – bitte in ThrowOff prüfen.");
      }
      if (duty.jerseyCareInstructions?.trim()) {
        lines.push("");
        lines.push(`Pflegehinweis Trikots: ${duty.jerseyCareInstructions.trim()}`);
      }
      if (duty.description?.trim()) {
        lines.push("");
        lines.push(duty.description.trim());
      }
      const mapsHref = buildVenueMapsHref(duty.venue);
      if (mapsHref) {
        lines.push("");
        lines.push(`Route: ${mapsHref}`);
      }
      lines.push(`Dienste in ThrowOff: ${deepLinkUrl}`);

      const baseEntry: Omit<CalendarEntry, "contentHash"> = {
        sourceKey: `duty:${duty.assignmentId}`,
        uid: `duty-${duty.assignmentId}@${uidDomain}`,
        kind: "DUTY",
        title,
        description: lines.join("\n"),
        location: formatVenueLocation(duty.venue),
        geo: extractVenueGeo(duty.venue),
        startAt: duty.startAt,
        endAt: dutyEndAt,
        status: duty.status === "SWAP_REQUESTED" ? "TENTATIVE" : "CONFIRMED",
        busyState: "BUSY",
        categories: ["Dienst", categoryLabel],
        deepLinkUrl,
        reminderMinutes: preferences.reminderMinutes,
        updatedAt: duty.updatedAt,
        sequence: Math.max(0, Math.floor(duty.updatedAt.getTime() / 1000)),
      };

      entries.push({
        ...baseEntry,
        contentHash: computeCalendarEntryHash(baseEntry),
      });
    }
  }

  return entries.sort(
    (a, b) =>
      a.startAt.getTime() - b.startAt.getTime() ||
      a.sourceKey.localeCompare(b.sourceKey)
  );
}

export interface TeamPublicCalendarProjectionInput {
  events: readonly TeamPublicEventSource[];
  includeTraining: boolean;
  includeMatch: boolean;
  includeTournament: boolean;
  includeClubEvent: boolean;
  blockFromMeetingTime: boolean;
  appBaseUrl: string;
  uidDomain?: string;
}

/**
 * Projiziert einen nicht-personenbezogenen, öffentlich teilbaren Team-Spielplan
 * (für Familienkalender, Großeltern oder Vereins-Websites).
 * Enthält keinerlei Spielernamen, RSVPs, Fahrgemeinschaften, Dienste oder sensible Daten.
 */
export function projectTeamPublicCalendarEntries(
  input: TeamPublicCalendarProjectionInput
): CalendarEntry[] {
  const {
    events,
    includeTraining,
    includeMatch,
    includeTournament,
    includeClubEvent,
    blockFromMeetingTime,
    appBaseUrl,
    uidDomain = getDefaultCalendarDomain(),
  } = input;

  const entries: CalendarEntry[] = [];

  for (const event of events) {
    if (
      !isEventTypeEnabled(event.type, {
        includeTraining,
        includeMatch,
        includeTournament,
        includeClubEvent,
      })
    ) {
      continue;
    }

    const { calendarStartAt, calendarEndAt, usedMeetingStart } =
      resolveEventTimeRange({
        type: event.type,
        startAt: event.startAt,
        endAt: event.endAt,
        meetingAt: event.meetingAt,
        blockFromMeetingTime,
      });

    const startTimeDe = formatGermanTime(event.startAt, {
      timeZone: GERMAN_TIME_ZONE,
    });
    const meetingTimeDe = event.meetingAt
      ? formatGermanTime(event.meetingAt, { timeZone: GERMAN_TIME_ZONE })
      : null;

    let title = `${event.teamName}: ${event.title}`;
    if (usedMeetingStart && startTimeDe) {
      const label = event.type === "MATCH" ? "Anwurf" : "Beginn";
      title = `${title} (${label} ${startTimeDe})`;
    }
    if (event.isCancelled) {
      title = `ABGESAGT · ${title}`;
    }

    const deepLinkUrl = buildEventDeepLink(appBaseUrl, event.id);
    const lines: string[] = [];

    if (event.isCancelled) {
      lines.push("HINWEIS: Dieser Termin wurde abgesagt.");
      lines.push("");
    }
    lines.push(`${event.clubName} · ${event.teamName}`);
    lines.push(`Terminart: ${EVENT_TYPE_LABELS[event.type]}`);

    if (event.matchDetails) {
      lines.push(
        `${event.matchDetails.isHome ? "Heimspiel" : "Auswärtsspiel"} gegen ${event.matchDetails.opponentName}`
      );
      if (
        event.matchDetails.homeScoreFull !== null &&
        event.matchDetails.awayScoreFull !== null
      ) {
        lines.push(
          `Ergebnis: ${event.matchDetails.homeScoreFull}:${event.matchDetails.awayScoreFull}`
        );
      }
    }

    if (meetingTimeDe) {
      const startLabel = event.type === "MATCH" ? "Anwurf" : "Beginn";
      lines.push(
        `Treffpunkt: ${meetingTimeDe} Uhr · ${startLabel}: ${startTimeDe} Uhr`
      );
    } else if (startTimeDe) {
      const startLabel = event.type === "MATCH" ? "Anwurf" : "Beginn";
      lines.push(`${startLabel}: ${startTimeDe} Uhr`);
    }

    if (
      event.teamUsesResin &&
      event.venue &&
      event.venue.resinPolicy !== "UNKNOWN"
    ) {
      lines.push(
        `Harz-Regel: ${RESIN_POLICY_LABELS[event.venue.resinPolicy]}`
      );
    }

    const mapsHref = buildVenueMapsHref(event.venue);
    if (mapsHref) {
      lines.push("");
      lines.push(`Route zur Halle: ${mapsHref}`);
    }

    const updatedAt =
      event.matchDetails && event.matchDetails.updatedAt > event.updatedAt
        ? event.matchDetails.updatedAt
        : event.updatedAt;

    const baseEntry: Omit<CalendarEntry, "contentHash"> = {
      sourceKey: `team-event:${event.id}`,
      uid: `team-event-${event.id}@${uidDomain}`,
      kind: "EVENT",
      title,
      description: lines.join("\n"),
      location: formatVenueLocation(event.venue),
      geo: extractVenueGeo(event.venue),
      startAt: calendarStartAt,
      endAt: calendarEndAt,
      status: event.isCancelled ? "CANCELLED" : "CONFIRMED",
      busyState: event.isCancelled ? "FREE" : "BUSY",
      categories: [EVENT_TYPE_LABELS[event.type], event.teamName],
      deepLinkUrl,
      reminderMinutes: null,
      updatedAt,
      sequence: Math.max(0, Math.floor(updatedAt.getTime() / 1000)),
    };

    entries.push({
      ...baseEntry,
      contentHash: computeCalendarEntryHash(baseEntry),
    });
  }

  return entries.sort(
    (a, b) =>
      a.startAt.getTime() - b.startAt.getTime() ||
      a.sourceKey.localeCompare(b.sourceKey)
  );
}

/**
 * Projiziert einen einzelnen Termin für den direkten Einzeltermin-Download (.ics)
 * oder Kurzfrist-Änderungs-E-Mail-Anhänge.
 */
export function projectSingleEventCalendarEntry(params: {
  event: CalendarPersonalEventSource;
  blockFromMeetingTime: boolean;
  reminderMinutes?: (typeof ALLOWED_REMINDER_MINUTES)[number] | null;
  appBaseUrl: string;
  uidDomain?: string;
}): CalendarEntry {
  const [entry] = projectPersonalCalendarEntries({
    events: [params.event],
    duties: [],
    preferences: {
      selectedTeamIds: [],
      includeTraining: true,
      includeMatch: true,
      includeTournament: true,
      includeClubEvent: true,
      includeDuties: false,
      includeBuffetNotes: true,
      blockFromMeetingTime: params.blockFromMeetingTime,
      hideDeclinedEvents: false,
      reminderMinutes: params.reminderMinutes ?? null,
      emailShortNoticeChanges: false,
    },
    appBaseUrl: params.appBaseUrl,
    distinctTeamCount: 1,
    uidDomain: params.uidDomain,
  });
  return entry;
}
