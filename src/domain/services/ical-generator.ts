import { BRANDING } from "../../config/branding";
import type { CalendarEntry } from "../schemas/calendar";
import { sha256HexPure } from "./calendar-projection";

const CRLF = "\r\n";
const MAX_LINE_OCTETS = 75;
const UTF8_ENCODER = new TextEncoder();

export interface IcalCalendarOptions {
  calendarName: string;
  description?: string;
  method?: "PUBLISH" | "CANCEL";
  refreshIntervalIso?: string;
  colorHex?: string;
  now?: Date;
}

/**
 * Escaped Text gemäß RFC 5545 Abschnitt 3.3.11.
 */
export function escapeIcalText(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\n/g, "\\n");
}

/**
 * Faltet eine einzelne iCalendar-Zeile gemäß RFC 5545 Abschnitt 3.1 auf maximal
 * 75 UTF-8-Oktette ohne jemals mitten durch Multi-Byte-Zeichen (Umlaute/Emojis) zu trennen.
 */
export function foldIcalLine(line: string): string {
  if (UTF8_ENCODER.encode(line).length <= MAX_LINE_OCTETS) {
    return line;
  }

  const chunks: string[] = [];
  let current = "";
  let currentBytes = 0;

  for (const char of line) {
    const charBytes = UTF8_ENCODER.encode(char).length;
    const limit = chunks.length === 0 ? MAX_LINE_OCTETS : MAX_LINE_OCTETS - 1;
    if (currentBytes + charBytes > limit && current.length > 0) {
      chunks.push(current);
      current = char;
      currentBytes = charBytes;
    } else {
      current += char;
      currentBytes += charBytes;
    }
  }
  if (current.length > 0) {
    chunks.push(current);
  }

  return chunks.join(`${CRLF} `);
}

export function formatIcalUtcDateTime(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return (
    `${date.getUTCFullYear()}` +
    `${pad(date.getUTCMonth() + 1)}` +
    `${pad(date.getUTCDate())}T` +
    `${pad(date.getUTCHours())}` +
    `${pad(date.getUTCMinutes())}` +
    `${pad(date.getUTCSeconds())}Z`
  );
}

/**
 * Erzeugt einen vollständigen RFC 5545 / RFC 7986 konformen iCalendar-String (.ics).
 */
export function generateIcalCalendar(
  options: IcalCalendarOptions,
  entries: readonly CalendarEntry[]
): string {
  const method = options.method ?? "PUBLISH";
  const refreshInterval = options.refreshIntervalIso ?? "PT1H";
  const colorHex = options.colorHex ?? BRANDING.colors.primaryHex;
  const fallbackStamp = options.now ?? new Date();

  const rawLines: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    `PRODID:-//${BRANDING.appName}//Handball Calendar//DE`,
    "CALSCALE:GREGORIAN",
    `METHOD:${method}`,
    `NAME:${escapeIcalText(options.calendarName)}`,
    `X-WR-CALNAME:${escapeIcalText(options.calendarName)}`,
    "X-WR-TIMEZONE:Europe/Berlin",
    `REFRESH-INTERVAL;VALUE=DURATION:${refreshInterval}`,
    `X-PUBLISHED-TTL:${refreshInterval}`,
    `COLOR:${colorHex}`,
  ];

  if (options.description) {
    rawLines.push(`X-WR-CALDESC:${escapeIcalText(options.description)}`);
  }

  for (const entry of entries) {
    const stampDate = entry.updatedAt ?? fallbackStamp;
    rawLines.push("BEGIN:VEVENT");
    rawLines.push(`UID:${entry.uid}`);
    rawLines.push(`DTSTAMP:${formatIcalUtcDateTime(stampDate)}`);
    rawLines.push(`LAST-MODIFIED:${formatIcalUtcDateTime(stampDate)}`);
    rawLines.push(`SEQUENCE:${entry.sequence}`);
    rawLines.push(`DTSTART:${formatIcalUtcDateTime(entry.startAt)}`);
    rawLines.push(`DTEND:${formatIcalUtcDateTime(entry.endAt)}`);
    rawLines.push(`SUMMARY:${escapeIcalText(entry.title)}`);
    if (entry.description) {
      rawLines.push(`DESCRIPTION:${escapeIcalText(entry.description)}`);
    }
    if (entry.location) {
      rawLines.push(`LOCATION:${escapeIcalText(entry.location)}`);
    }
    if (entry.geo) {
      rawLines.push(`GEO:${entry.geo.lat.toFixed(6)};${entry.geo.lng.toFixed(6)}`);
    }
    if (entry.deepLinkUrl) {
      rawLines.push(`URL:${entry.deepLinkUrl}`);
    }
    rawLines.push(`STATUS:${entry.status}`);
    rawLines.push(
      `TRANSP:${entry.busyState === "FREE" ? "TRANSPARENT" : "OPAQUE"}`
    );
    if (entry.categories.length > 0) {
      rawLines.push(
        `CATEGORIES:${entry.categories.map(escapeIcalText).join(",")}`
      );
    }

    if (
      entry.reminderMinutes !== null &&
      entry.reminderMinutes > 0 &&
      entry.status !== "CANCELLED"
    ) {
      rawLines.push("BEGIN:VALARM");
      rawLines.push("ACTION:DISPLAY");
      rawLines.push(`TRIGGER:-PT${entry.reminderMinutes}M`);
      rawLines.push(`DESCRIPTION:${escapeIcalText(entry.title)}`);
      rawLines.push("END:VALARM");
    }

    rawLines.push("END:VEVENT");
  }

  rawLines.push("END:VCALENDAR");

  return `${rawLines.map(foldIcalLine).join(CRLF)}${CRLF}`;
}

/**
 * Erzeugt einen starken HTTP-ETag für den generierten Kalender-Inhalt.
 */
export function computeIcalEtag(icsContent: string): string {
  return `"${sha256HexPure(icsContent).slice(0, 32)}"`;
}
