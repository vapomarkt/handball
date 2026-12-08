import type { FetchTextFn } from "../adapters/league-provider";
import type {
  CompetitionMatchDTO,
  CupRoundDTO,
  LeagueGroupMatchStatus,
  MatchDecidedBy,
} from "../schemas/standings";
import {
  deriveNuligaGroupMeetingsUrl,
  parseScoreWithOptionalHalf,
} from "./nuliga-match-results";
import {
  decodeHtmlEntities,
  isAllowedNuligaUrl,
  normalizeCompareText,
} from "./nuliga-opponent-players";
import { deriveNuligaGroupStandingsUrl } from "./nuliga-standings-parser";

export interface ParsedNuligaGroupMatch {
  externalMatchId: string;
  matchNumber: string | null;
  roundName: string | null;
  roundOrder: number | null;
  bracketSlot: number | null;
  startsAt: Date | null;
  timeTbd: boolean;
  venueName: string | null;
  homeExternalTeamId: string | null;
  awayExternalTeamId: string | null;
  homeTeamName: string;
  awayTeamName: string;
  status: LeagueGroupMatchStatus;
  homeScoreHalf: number | null;
  awayScoreHalf: number | null;
  homeScoreFull: number | null;
  awayScoreFull: number | null;
  decidedBy: MatchDecidedBy;
  winnerSide: "HOME" | "AWAY" | null;
}

export interface ParsedNuligaGroupMatchesResult {
  matches: ParsedNuligaGroupMatch[];
  sourceUrl: string | null;
}

const BYE_PATTERN = /\b(?:freilos|spielfrei)\b/i;
const CANCELLED_PATTERN = /\b(?:abgesagt|ausgefallen|abgesetzt|zur[uü]ckgezogen)\b/i;
const POSTPONED_PATTERN = /\bverlegt\b/i;
const FORFEIT_PATTERN = /\b(?:kampflos|wertung|nicht\s+angetreten|n\.?\s*a\.?)\b/i;
const PENALTIES_PATTERN = /\b(?:n\.?\s*7\s*m|n\.?\s*s\.?|7\s*-?\s*meter|siebenmeter)\b/i;
const OVERTIME_PATTERN = /\b(?:n\.?\s*v\.?|verl[äa]ngerung)\b/i;

function stripHtml(html: string): string {
  return decodeHtmlEntities(html.replace(/<[^>]+>/g, " "))
    .replace(/\u00a0/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function extractTagCells(rowHtml: string, tag: "th" | "td"): string[] {
  const pattern = new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)<\\/${tag}>`, "gi");
  return [...rowHtml.matchAll(pattern)].map((m) => m[1]);
}

function extractFullTagCells(rowHtml: string, tag: "td"): string[] {
  const pattern = new RegExp(`<${tag}\\b[^>]*>[\\s\\S]*?<\\/${tag}>`, "gi");
  return [...rowHtml.matchAll(pattern)].map((m) => m[0]);
}

function parseGermanDateParts(
  raw: string
): { year: number; month: number; day: number } | null {
  const m = raw.match(/\b(\d{1,2})\.(\d{1,2})\.(\d{2,4})\b/);
  if (!m) return null;
  const day = Number.parseInt(m[1], 10);
  const month = Number.parseInt(m[2], 10);
  let year = Number.parseInt(m[3], 10);
  if (year < 100) year += 2000;
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return { year, month, day };
}

function buildZonedDate(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  timeZone = "Europe/Berlin"
): Date {
  const utcGuess = new Date(Date.UTC(year, month - 1, day, hour, minute, 0, 0));
  try {
    const formatter = new Intl.DateTimeFormat("en-US", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });
    const parts = formatter.formatToParts(utcGuess);
    const get = (type: string) =>
      Number.parseInt(parts.find((p) => p.type === type)?.value ?? "0", 10);
    const tzYear = get("year");
    const tzMonth = get("month");
    const tzDay = get("day");
    const tzHour = get("hour") === 24 ? 0 : get("hour");
    const tzMinute = get("minute");
    const renderedAsUtc = Date.UTC(
      tzYear,
      tzMonth - 1,
      tzDay,
      tzHour,
      tzMinute,
      0,
      0
    );
    const offsetMs = renderedAsUtc - utcGuess.getTime();
    return new Date(utcGuess.getTime() - offsetMs);
  } catch {
    return utcGuess;
  }
}

function extractExternalTeamId(cellHtml: string): string | null {
  const match = cellHtml.match(/teamPortrait[^"']*teamtable=(\d+)/i);
  return match?.[1] ?? null;
}

/**
 * Normalisiert deutsche/österreichische Pokal-Rundenbezeichnungen
 * auf einen kanonischen Anzeigenamen und eine stabile Sortierreihenfolge.
 */
export function normalizeCupRound(raw: string | null | undefined): {
  roundName: string | null;
  roundOrder: number | null;
} {
  if (!raw) return { roundName: null, roundOrder: null };
  const cleaned = raw
    .replace(/\s+/g, " ")
    .replace(/^[-–—:\s]+|[-–—:\s]+$/g, "")
    .trim();
  if (!cleaned) return { roundName: null, roundOrder: null };

  const lower = cleaned.toLowerCase();

  if (
    /spiel\s+um\s+platz\s*3|kleines\s+finale|platz\s*3(?:\/4)?/i.test(lower)
  ) {
    return { roundName: "Spiel um Platz 3", roundOrder: 95 };
  }
  if (/(?:^|\b)(?:endspiel|finale)(?:$|\b)/i.test(lower) && !/halbfinale|viertelfinale|achtelfinale|sechzehntelfinale/i.test(lower)) {
    return { roundName: "Finale", roundOrder: 100 };
  }
  if (/halbfinale|semifinale|\bhf\b/i.test(lower)) {
    return { roundName: "Halbfinale", roundOrder: 90 };
  }
  if (/viertelfinale|\bvf\b|letzten\s*8/i.test(lower)) {
    return { roundName: "Viertelfinale", roundOrder: 80 };
  }
  if (/achtelfinale|\baf\b|letzten\s*16/i.test(lower)) {
    return { roundName: "Achtelfinale", roundOrder: 70 };
  }
  if (/sechzehntelfinale|letzten\s*32/i.test(lower)) {
    return { roundName: "Sechzehntelfinale", roundOrder: 60 };
  }
  if (/final\s*four|final4/i.test(lower)) {
    return { roundName: "Final Four", roundOrder: 90 };
  }
  if (/vorrunde|qualifikation|gruppe\s*[a-z0-9]/i.test(lower)) {
    return { roundName: cleaned, roundOrder: 10 };
  }

  const numberedRound =
    lower.match(/\b(\d+)\.?\s*(?:haupt)?runde\b/) ??
    lower.match(/\brunde\s*(\d+)\b/);
  if (numberedRound) {
    const n = Number.parseInt(numberedRound[1], 10);
    if (Number.isFinite(n) && n >= 1 && n <= 10) {
      return { roundName: `${n}. Runde`, roundOrder: 10 + n * 10 };
    }
  }

  return { roundName: cleaned, roundOrder: 50 };
}

function isLikelyRoundHeading(text: string): boolean {
  const t = text.trim();
  if (!t || t.length > 80) return false;
  return /(?:runde|finale|halbfinale|viertelfinale|achtelfinale|sechzehntelfinale|final\s*four|final4|vorrunde|gruppe\s*[a-z0-9]|platz\s*3|endspiel|pokal)/i.test(
    t
  );
}

function parseGroupMatchScoreCell(cellHtml: string): {
  status: LeagueGroupMatchStatus;
  decidedBy: MatchDecidedBy;
  homeScoreFull: number | null;
  awayScoreFull: number | null;
  homeScoreHalf: number | null;
  awayScoreHalf: number | null;
  winnerSide: "HOME" | "AWAY" | null;
} {
  const text = stripHtml(cellHtml);
  const fullAttrText = decodeHtmlEntities(cellHtml);

  if (BYE_PATTERN.test(text)) {
    return {
      status: "BYE",
      decidedBy: "BYE",
      homeScoreFull: null,
      awayScoreFull: null,
      homeScoreHalf: null,
      awayScoreHalf: null,
      winnerSide: null,
    };
  }

  if (CANCELLED_PATTERN.test(text)) {
    return {
      status: "CANCELLED",
      decidedBy: "REGULAR",
      homeScoreFull: null,
      awayScoreFull: null,
      homeScoreHalf: null,
      awayScoreHalf: null,
      winnerSide: null,
    };
  }

  if (POSTPONED_PATTERN.test(text)) {
    return {
      status: "POSTPONED",
      decidedBy: "REGULAR",
      homeScoreFull: null,
      awayScoreFull: null,
      homeScoreHalf: null,
      awayScoreHalf: null,
      winnerSide: null,
    };
  }

  const parsed = parseScoreWithOptionalHalf(text);
  let half = parsed?.half ?? null;
  if (parsed && !half) {
    const inlineParenHalf = text.match(/\(\s*(\d{1,2})\s*:\s*(\d{1,2})\s*\)/);
    if (inlineParenHalf) {
      half = {
        home: Number.parseInt(inlineParenHalf[1], 10),
        away: Number.parseInt(inlineParenHalf[2], 10),
      };
    }
  }
  if (parsed && !half) {
    const halfAttr = fullAttrText.match(
      /(?:title|alt)\s*=\s*["'][^"']*?(\d{1,2})\s*:\s*(\d{1,2})\s*(?:zur\s+)?Halbzeit[^"']*["']/i
    );
    if (halfAttr) {
      half = {
        home: Number.parseInt(halfAttr[1], 10),
        away: Number.parseInt(halfAttr[2], 10),
      };
    }
  }

  const isForfeit = FORFEIT_PATTERN.test(text) || FORFEIT_PATTERN.test(fullAttrText);
  const isPenalties =
    PENALTIES_PATTERN.test(text) || PENALTIES_PATTERN.test(fullAttrText);
  const isOvertime =
    !isPenalties &&
    (OVERTIME_PATTERN.test(text) || OVERTIME_PATTERN.test(fullAttrText));

  if (isForfeit) {
    const homeFull = parsed?.full.home ?? null;
    const awayFull = parsed?.full.away ?? null;
    const winnerSide =
      homeFull !== null && awayFull !== null && homeFull !== awayFull
        ? homeFull > awayFull
          ? "HOME"
          : "AWAY"
        : null;
    return {
      status: "FORFEIT",
      decidedBy: "FORFEIT",
      homeScoreFull: homeFull,
      awayScoreFull: awayFull,
      homeScoreHalf: half?.home ?? null,
      awayScoreHalf: half?.away ?? null,
      winnerSide,
    };
  }

  if (parsed) {
    const homeFull = parsed.full.home;
    const awayFull = parsed.full.away;
    const winnerSide =
      homeFull > awayFull ? "HOME" : awayFull > homeFull ? "AWAY" : null;
    return {
      status: "FINISHED",
      decidedBy: isPenalties
        ? "PENALTIES"
        : isOvertime
          ? "OVERTIME"
          : "REGULAR",
      homeScoreFull: homeFull,
      awayScoreFull: awayFull,
      homeScoreHalf: half?.home ?? null,
      awayScoreHalf: half?.away ?? null,
      winnerSide,
    };
  }

  return {
    status: "SCHEDULED",
    decidedBy: "REGULAR",
    homeScoreFull: null,
    awayScoreFull: null,
    homeScoreHalf: null,
    awayScoreHalf: null,
    winnerSide: null,
  };
}

/**
 * Parst ALLE Begegnungen einer nuLiga-`groupPage` (insbesondere Pokalrunden & Gruppenphasen)
 * inklusive Runden-Zuordnung, `n.V.`, `n.7m`, `Freilos` und `kampflos`.
 */
export function parseNuligaGroupMatchesHtml(
  html: string,
  options?: {
    groupName?: string | null;
    timeZone?: string;
  }
): ParsedNuligaGroupMatch[] {
  const timeZone = options?.timeZone ?? "Europe/Berlin";
  const defaultRound = normalizeCupRound(options?.groupName);
  const matches: ParsedNuligaGroupMatch[] = [];
  const seenIds = new Set<string>();

  // Alle result-set-Tabellen inkl. optionaler vorhergehender Überschrift (<h2>/<h3>) finden
  const tableRegex =
    /<table\b[^>]*class\s*=\s*["'][^"']*\bresult-set\b[^"']*["'][^>]*>[\s\S]*?<\/table>/gi;

  let tableMatch: RegExpExecArray | null;
  while ((tableMatch = tableRegex.exec(html)) !== null) {
    const tableHtml = tableMatch[0];
    const precedingChunk = html.slice(
      Math.max(0, tableMatch.index - 400),
      tableMatch.index
    );
    const headingMatches = [
      ...precedingChunk.matchAll(/<h[2-4]\b[^>]*>([\s\S]*?)<\/h[2-4]>/gi),
    ];
    const lastHeading =
      headingMatches.length > 0
        ? stripHtml(headingMatches[headingMatches.length - 1][1])
        : null;

    let currentRound =
      lastHeading && isLikelyRoundHeading(lastHeading)
        ? normalizeCupRound(lastHeading)
        : defaultRound;

    const trMatches = [...tableHtml.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)];
    if (trMatches.length < 2) continue;

    let dateIdx = -1;
    let timeIdx = -1;
    let nrIdx = -1;
    let roundIdx = -1;
    let venueIdx = -1;
    let homeIdx = -1;
    let awayIdx = -1;
    let scoreIdx = -1;
    let headerRowIndex = -1;

    for (let i = 0; i < Math.min(trMatches.length, 3); i++) {
      const ths = extractTagCells(trMatches[i][1], "th").map((h) =>
        stripHtml(h).toLowerCase()
      );
      if (ths.length < 4) continue;

      const dIdx = ths.findIndex((h) => h.includes("datum"));
      const hIdx = ths.findIndex(
        (h) => h.includes("heimmannschaft") || h === "heim"
      );
      const aIdx = ths.findIndex(
        (h) => h.includes("gastmannschaft") || h === "gast"
      );
      if (dIdx !== -1 && hIdx !== -1 && aIdx !== -1) {
        dateIdx = dIdx;
        homeIdx = hIdx;
        awayIdx = aIdx;
        timeIdx = ths.findIndex((h) => h.includes("zeit"));
        nrIdx = ths.findIndex(
          (h) => h === "nr." || h === "nr" || h.includes("spiel-nr") || h.includes("begegnung")
        );
        roundIdx = ths.findIndex(
          (h) => h.includes("runde") || h.includes("spieltag")
        );
        venueIdx = ths.findIndex(
          (h) => h.includes("halle") || h.includes("ort") || h.includes("spielstätte")
        );
        scoreIdx = ths.findIndex(
          (h) => h.includes("tore") || h.includes("ergebnis") || h.includes("erg")
        );
        headerRowIndex = i;
        break;
      }
    }

    if (headerRowIndex === -1) continue;

    let lastDate: { year: number; month: number; day: number } | null = null;
    const slotCounterByRound = new Map<string, number>();

    for (let i = headerRowIndex + 1; i < trMatches.length; i++) {
      const rowBody = trMatches[i][1];
      const cells = extractTagCells(rowBody, "td");
      const fullCells = extractFullTagCells(rowBody, "td");

      // Colspan-Zwischenzeile als Runden-Überschrift erkennen (z. B. <td colspan="8">Viertelfinale</td>)
      if (cells.length === 1) {
        const sepText = stripHtml(cells[0]);
        if (isLikelyRoundHeading(sepText)) {
          currentRound = normalizeCupRound(sepText);
        }
        continue;
      }

      if (cells.length <= awayIdx) continue;

      const rawDate = stripHtml(cells[dateIdx] ?? "");
      const parsedDate = parseGermanDateParts(rawDate);
      if (parsedDate) lastDate = parsedDate;

      const homeCellHtml = cells[homeIdx] ?? "";
      const awayCellHtml = cells[awayIdx] ?? "";
      const homeTeamName = stripHtml(homeCellHtml);
      const awayTeamName = stripHtml(awayCellHtml);
      if (!homeTeamName || !awayTeamName) continue;

      const rowRoundRaw = roundIdx >= 0 ? stripHtml(cells[roundIdx] ?? "") : "";
      const effectiveRound =
        rowRoundRaw && isLikelyRoundHeading(rowRoundRaw)
          ? normalizeCupRound(rowRoundRaw)
          : currentRound;

      const rawTime = timeIdx >= 0 ? stripHtml(cells[timeIdx] ?? "") : "";
      const timeMatch = rawTime.match(/\b(\d{1,2}):(\d{2})\b/);
      const hasTime = Boolean(timeMatch);
      const hour = timeMatch ? Number.parseInt(timeMatch[1], 10) : 12;
      const minute = timeMatch ? Number.parseInt(timeMatch[2], 10) : 0;

      const startsAt = lastDate
        ? buildZonedDate(
            lastDate.year,
            lastDate.month,
            lastDate.day,
            hour,
            minute,
            timeZone
          )
        : null;

      const rawNr = nrIdx >= 0 ? stripHtml(cells[nrIdx] ?? "") : "";
      const matchNumber = rawNr.match(/\b(\d+)\b/)?.[1] ?? null;

      let venueName: string | null = null;
      if (venueIdx >= 0 && cells[venueIdx]) {
        const titleAttr = decodeHtmlEntities(
          fullCells[venueIdx] ?? cells[venueIdx]
        ).match(/\btitle\s*=\s*["']([^"']+)["']/i)?.[1];
        const cellText = stripHtml(cells[venueIdx]);
        venueName = (titleAttr || cellText || "").trim() || null;
      }

      const resolvedScoreIdx =
        scoreIdx >= 0 && cells[scoreIdx] !== undefined ? scoreIdx : awayIdx + 1;
      const scoreCellHtml = cells[resolvedScoreIdx] ?? "";
      const scoreParsed = parseGroupMatchScoreCell(scoreCellHtml);

      // Freilos-Erkennung auch direkt über Mannschaftsnamen ("Freilos" / "spielfrei")
      const homeIsBye = BYE_PATTERN.test(homeTeamName);
      const awayIsBye = BYE_PATTERN.test(awayTeamName);
      let status = scoreParsed.status;
      let decidedBy = scoreParsed.decidedBy;
      let winnerSide = scoreParsed.winnerSide;
      if (homeIsBye || awayIsBye) {
        status = "BYE";
        decidedBy = "BYE";
        winnerSide = homeIsBye && !awayIsBye ? "AWAY" : awayIsBye && !homeIsBye ? "HOME" : null;
      } else if (CANCELLED_PATTERN.test(rawTime)) {
        status = "CANCELLED";
      } else if (POSTPONED_PATTERN.test(rawTime)) {
        status = "POSTPONED";
      }

      const dateSlug = lastDate
        ? `${lastDate.year}-${String(lastDate.month).padStart(2, "0")}-${String(lastDate.day).padStart(2, "0")}`
        : "tbd";
      const externalMatchId = matchNumber
        ? `nr-${matchNumber}`
        : `${dateSlug}-${normalizeCompareText(homeTeamName).slice(0, 24)}-${normalizeCompareText(awayTeamName).slice(0, 24)}`;

      if (seenIds.has(externalMatchId)) continue;
      seenIds.add(externalMatchId);

      const roundKey = `${effectiveRound.roundOrder ?? 50}:${effectiveRound.roundName ?? "default"}`;
      const nextSlot = (slotCounterByRound.get(roundKey) ?? 0) + 1;
      slotCounterByRound.set(roundKey, nextSlot);

      matches.push({
        externalMatchId,
        matchNumber,
        roundName: effectiveRound.roundName,
        roundOrder: effectiveRound.roundOrder,
        bracketSlot: nextSlot,
        startsAt,
        timeTbd: !hasTime,
        venueName,
        homeExternalTeamId: extractExternalTeamId(homeCellHtml),
        awayExternalTeamId: extractExternalTeamId(awayCellHtml),
        homeTeamName,
        awayTeamName,
        status,
        homeScoreHalf: scoreParsed.homeScoreHalf,
        awayScoreHalf: scoreParsed.awayScoreHalf,
        homeScoreFull: scoreParsed.homeScoreFull,
        awayScoreFull: scoreParsed.awayScoreFull,
        decidedBy,
        winnerSide,
      });
    }
  }

  return matches;
}

export interface FetchNuligaGroupMatchesTarget {
  groupUrl?: string | null;
  teamUrl?: string | null;
  groupName?: string | null;
  timeZone?: string;
}

export async function fetchNuligaGroupMatches(
  fetchText: FetchTextFn,
  target: FetchNuligaGroupMatchesTarget
): Promise<ParsedNuligaGroupMatchesResult> {
  const candidates: string[] = [];
  const pushUnique = (url: string | null | undefined) => {
    if (!url || !isAllowedNuligaUrl(url)) return;
    if (!candidates.includes(url)) candidates.push(url);
  };

  if (target.groupUrl) {
    pushUnique(deriveNuligaGroupMeetingsUrl(target.groupUrl));
    pushUnique(deriveNuligaGroupStandingsUrl(target.groupUrl));
    pushUnique(target.groupUrl);
  }
  if (target.teamUrl) {
    pushUnique(deriveNuligaGroupMeetingsUrl(target.teamUrl));
    pushUnique(deriveNuligaGroupStandingsUrl(target.teamUrl));
  }

  let lastError: unknown = null;
  for (const url of candidates) {
    try {
      const html = await fetchText(url);
      const parsed = parseNuligaGroupMatchesHtml(html, {
        groupName: target.groupName,
        timeZone: target.timeZone,
      });
      if (parsed.length > 0) {
        return { matches: parsed, sourceUrl: url };
      }
    } catch (err) {
      lastError = err;
    }
  }

  if (lastError && candidates.length > 0) {
    throw lastError;
  }

  return { matches: [], sourceUrl: candidates[0] ?? null };
}

/**
 * Prüft streng defensiv, ob die Pokalrunden als sauberer K.O.-Turnierbaum
 * (z. B. VF → HF → Finale oder Final Four HF → Finale) gerendert werden können.
 * Verhindert fehlerhafte Bäume bei freien Auslosungen oder unvollständigen Daten.
 */
export function canRenderKnockoutBracket(rounds: readonly CupRoundDTO[]): boolean {
  // Spiel um Platz 3 separat behandeln, nicht als K.O.-Fortschritt zählen
  const koRounds = rounds.filter(
    (r) => r.roundOrder >= 60 && r.roundOrder !== 95 && r.matches.length > 0
  );
  if (koRounds.length < 2) return false;

  const sorted = [...koRounds].sort((a, b) => a.roundOrder - b.roundOrder);
  const firstRound = sorted[0];
  const lastRound = sorted[sorted.length - 1];

  // Maximal 8 Partien in der Startrunde (Achtelfinale / 16 Teams), Finale hat 1 Partie
  if (firstRound.matches.length > 8 || firstRound.matches.length < 2) {
    return false;
  }
  if (lastRound.matches.length !== 1) return false;

  for (let i = 1; i < sorted.length; i++) {
    const prevCount = sorted[i - 1].matches.length;
    const currCount = sorted[i].matches.length;
    if (currCount > Math.ceil(prevCount / 2) || currCount < 1) {
      return false;
    }
  }

  return true;
}

/**
 * Leitet einen knappen, hallentauglichen Pokal-Status für das eigene Team ab.
 */
export function deriveCupStatusSummary(input: {
  rounds: readonly CupRoundDTO[];
  ownMatches: readonly CompetitionMatchDTO[];
  hasGroupTable: boolean;
}): string | null {
  const { rounds, ownMatches, hasGroupTable } = input;
  if (ownMatches.length === 0) {
    return hasGroupTable ? "Gruppenphase" : rounds.length > 0 ? "Pokalrunde" : null;
  }

  const upcomingOwn = ownMatches
    .filter((m) => m.status === "SCHEDULED" || m.status === "POSTPONED")
    .sort((a, b) => (a.startsAt ?? "").localeCompare(b.startsAt ?? ""));

  if (upcomingOwn.length > 0) {
    const next = upcomingOwn[0];
    if (next.roundName) {
      return next.roundName === "Finale"
        ? "Im Finale"
        : next.roundName === "Halbfinale" ||
            next.roundName === "Viertelfinale" ||
            next.roundName === "Achtelfinale"
          ? `Im ${next.roundName}`
          : next.roundName;
    }
    return hasGroupTable ? "Gruppenphase aktiv" : "Im Wettbewerb";
  }

  // Alle eigenen Pokalspiele abgeschlossen
  const finishedOwn = [...ownMatches]
    .filter(
      (m) =>
        m.status === "FINISHED" ||
        m.status === "FORFEIT" ||
        m.status === "BYE"
    )
    .sort((a, b) => {
      const orderDiff = (b.roundOrder ?? 0) - (a.roundOrder ?? 0);
      if (orderDiff !== 0) return orderDiff;
      return (b.startsAt ?? "").localeCompare(a.startsAt ?? "");
    });

  if (finishedOwn.length === 0) return null;
  const latest = finishedOwn[0];
  const ownWon =
    (latest.isOwnHome === true && latest.winnerSide === "HOME") ||
    (latest.isOwnHome === false && latest.winnerSide === "AWAY");
  const ownLost =
    (latest.isOwnHome === true && latest.winnerSide === "AWAY") ||
    (latest.isOwnHome === false && latest.winnerSide === "HOME");

  if (latest.roundOrder === 100 && ownWon) {
    return "Pokalsieger";
  }
  if (latest.roundOrder === 100 && ownLost) {
    return "Finalist";
  }
  if (hasGroupTable) {
    return "Gruppenphase abgeschlossen";
  }
  if (ownLost) {
    return latest.roundName
      ? `Ausgeschieden (${latest.roundName})`
      : "Ausgeschieden";
  }
  if (ownWon) {
    return latest.roundName
      ? `Weiter nach ${latest.roundName}`
      : "Eine Runde weiter";
  }

  return latest.roundName ?? "Abgeschlossen";
}
