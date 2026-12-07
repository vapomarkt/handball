import type { FetchTextFn } from "../adapters/league-provider";
import type {
  LeagueStandingEntryStatus,
  LeagueStandingsStatus,
  StandingZoneType,
} from "../schemas/standings";
import {
  decodeHtmlEntities,
  isAllowedNuligaUrl,
} from "./nuliga-opponent-players";

export interface ParsedNuligaStandingRow {
  position: number;
  rank: number | null;
  rankLabel: string | null;
  status: LeagueStandingEntryStatus;
  externalTeamId: string | null;
  teamName: string;
  externalUrl: string | null;
  played: number;
  wins: number;
  draws: number;
  losses: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDiff: number;
  plusPoints: number;
  minusPoints: number;
  pointAdjustmentNote: string | null;
  zoneType: StandingZoneType | null;
}

export interface ParsedNuligaStandingsResult {
  status: LeagueStandingsStatus;
  rows: ParsedNuligaStandingRow[];
  sourceUrl: string | null;
}

const OUT_OF_COMPETITION_PATTERN =
  /(?:^|[\s(])a\.?\s*k\.?(?:$|[\s),])|außer\s+konkurrenz/i;
const WITHDRAWN_PATTERN =
  /(?:^|[\s(])(?:zg\.?|zurückgezogen|zurueckgezogen|abgemeldet|disqualifiziert)(?:$|[\s),])/i;
const YOUTH_NO_TABLE_PATTERN =
  /keine\s+tabelle|ohne\s+tabellenwertung|ohne\s+wertung|spielfest|kinderhandball|mini[\s-]?turnier/i;
const CUP_COMPETITION_PATTERN =
  /(?:pokal|\bcup\b|k\.?o\.?-runde|final\s*4)/i;

function stripHtml(html: string): string {
  return decodeHtmlEntities(html.replace(/<[^>]+>/g, " "))
    .replace(/\u00a0/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function extractResultSetTables(html: string): string[] {
  const pattern =
    /<table\b[^>]*class\s*=\s*["'][^"']*\bresult-set\b[^"']*["'][^>]*>[\s\S]*?<\/table>/gi;
  return [...html.matchAll(pattern)].map((m) => m[0]);
}

function extractTagCells(rowHtml: string, tag: "th" | "td"): string[] {
  const pattern = new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)<\\/${tag}>`, "gi");
  return [...rowHtml.matchAll(pattern)].map((m) => m[1]);
}

function parseIntSafe(raw: string): number | null {
  const cleaned = raw.replace(/\s+/g, "").replace(/^\+/, "");
  if (!/^-?\d+$/.test(cleaned)) return null;
  const val = Number.parseInt(cleaned, 10);
  return Number.isFinite(val) ? val : null;
}

function parseColonPair(
  raw: string
): { left: number; right: number; extraNote: string | null } | null {
  const trimmed = raw.trim();
  const match = trimmed.match(/(-?\d+)\s*:\s*(-?\d+)/);
  if (!match) return null;
  const left = Number.parseInt(match[1], 10);
  const right = Number.parseInt(match[2], 10);
  if (!Number.isFinite(left) || !Number.isFinite(right)) return null;

  const remainder = trimmed
    .replace(match[0], "")
    .replace(/^[\s()[\]*]+|[\s()[\]]+$/g, "")
    .trim();

  return {
    left,
    right,
    extraNote: remainder.length > 0 ? remainder : null,
  };
}

function inferZoneFromRowHtml(rowTag: string): StandingZoneType | null {
  const lower = rowTag.toLowerCase();
  if (/aufstieg|promotion|up-rank|rank-up/.test(lower)) return "PROMOTION";
  if (/relegation|playoff/.test(lower)) return "PLAYOFF";
  if (/abstieg|relegat(?:ed|ion-down)|down-rank|rank-down/.test(lower)) {
    return "RELEGATION";
  }
  return null;
}

/**
 * Leitet die kanonische nuLiga-Tabellenseite (`groupPage?championship=...&group=...`)
 * aus einer `groupPage`- oder `teamPortrait`-URL ab.
 */
export function deriveNuligaGroupStandingsUrl(
  sourceUrl: string
): string | null {
  if (!isAllowedNuligaUrl(sourceUrl)) return null;
  try {
    const parsed = new URL(sourceUrl);
    const championship = parsed.searchParams.get("championship");
    const group = parsed.searchParams.get("group");
    if (championship && group) {
      const base = new URL(".", parsed);
      const groupUrl = new URL("groupPage", base);
      groupUrl.searchParams.set("championship", championship);
      groupUrl.searchParams.set("group", group);
      return groupUrl.toString();
    }
    if (parsed.pathname.includes("groupPage")) {
      parsed.searchParams.delete("displayDetail");
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Parst die offizielle Handball-Tabelle aus einer nuLiga-`groupPage`-HTML-Seite
 * (unterstützt alle deutschen Landesverbände auf `*.liga.nu` sowie ÖHB/AT).
 *
 * Erkennt zuverlässig:
 * - Offizielle Sortierung inkl. direktem Vergleich (Rang 1:1 aus nuLiga)
 * - `Plus:Minus`-Punkte, Tore, Tordifferenz, Spiele, S/U/N
 * - Mannschaften außer Konkurrenz (`a.K.`) und Rückzüge (`zg.` / `zurückgezogen`)
 * - Optionale Punktabzüge / Hinweise in der Punktespalte
 * - Staffeln ohne Wertungstabelle (Kinderhandball / Spielfeste / Pokal)
 */
export function parseNuligaStandingsHtml(
  html: string,
  options?: {
    baseUrl?: string | null;
    groupName?: string | null;
    isYouthNoTableGroup?: boolean;
  }
): ParsedNuligaStandingsResult {
  const baseUrl = options?.baseUrl ?? null;
  const tables = extractResultSetTables(html);

  for (const table of tables) {
    const trMatches = [...table.matchAll(/<tr(\b[^>]*)>([\s\S]*?)<\/tr>/gi)];
    if (trMatches.length < 2) continue;

    let rankIdx = -1;
    let teamIdx = -1;
    let playedIdx = -1;
    let winsIdx = -1;
    let drawsIdx = -1;
    let lossesIdx = -1;
    let goalsIdx = -1;
    let diffIdx = -1;
    let pointsIdx = -1;
    let headerRowIndex = -1;

    for (let i = 0; i < Math.min(trMatches.length, 3); i++) {
      const ths = extractTagCells(trMatches[i][2], "th").map((h) =>
        stripHtml(h).toLowerCase()
      );
      if (ths.length < 5) continue;

      const tIdx = ths.findIndex(
        (h) => h.includes("mannschaft") || h === "team" || h === "verein"
      );
      const pIdx = ths.findIndex(
        (h) => h.includes("punkte") || h === "pkt" || h === "pkt."
      );
      if (tIdx === -1 || pIdx === -1) continue;

      teamIdx = tIdx;
      pointsIdx = pIdx;
      rankIdx = ths.findIndex(
        (h) =>
          h.includes("rang") ||
          h.includes("platz") ||
          h === "pl" ||
          h === "pl." ||
          h === "#"
      );
      playedIdx = ths.findIndex(
        (h) =>
          h.includes("begegnungen") ||
          h.includes("spiele") ||
          h === "sp" ||
          h === "sp." ||
          h === "anz."
      );
      winsIdx = ths.findIndex((h) => h === "s" || h === "g" || h.includes("siege"));
      drawsIdx = ths.findIndex((h) => h === "u" || h.includes("unent"));
      lossesIdx = ths.findIndex(
        (h) => h === "n" || h === "v" || h.includes("niederl")
      );
      goalsIdx = ths.findIndex((h) => h.includes("tore") && !h.includes("diff"));
      diffIdx = ths.findIndex(
        (h) =>
          h === "+/-" ||
          h === "+ / -" ||
          h.includes("diff") ||
          h === "td" ||
          h === "td."
      );

      headerRowIndex = i;
      break;
    }

    if (headerRowIndex === -1) continue;

    // Einige nuLiga-Tabellen haben eine schmale Icon-Spalte vor Rang (leeres <th>).
    // Deshalb lesen wir Zeilen flexibel mit Offset-Ausgleich aus, falls tds.length > ths.length.
    const headerThCount = extractTagCells(
      trMatches[headerRowIndex][2],
      "th"
    ).length;

    const rows: ParsedNuligaStandingRow[] = [];
    let position = 0;

    for (let i = headerRowIndex + 1; i < trMatches.length; i++) {
      const rowAttrs = trMatches[i][1] ?? "";
      const rowBody = trMatches[i][2] ?? "";
      const cells = extractTagCells(rowBody, "td");
      if (cells.length < 4) continue;

      const offset =
        cells.length > headerThCount ? cells.length - headerThCount : 0;

      const cellAt = (idx: number): string => {
        if (idx < 0) return "";
        return cells[idx + offset] ?? cells[idx] ?? "";
      };

      const teamCellHtml = cellAt(teamIdx);
      const rawTeamText = stripHtml(teamCellHtml);
      if (!rawTeamText) continue;

      // teamPortrait-Link für stabile externalTeamId extrahieren
      let externalTeamId: string | null = null;
      let externalUrl: string | null = null;
      const portraitMatch = teamCellHtml.match(
        /<a\b[^>]*href=["']([^"']*teamPortrait[^"']*)["'][^>]*>/i
      );
      if (portraitMatch) {
        const rawHref = decodeHtmlEntities(portraitMatch[1]);
        externalTeamId = rawHref.match(/teamtable=(\d+)/i)?.[1] ?? null;
        if (baseUrl) {
          try {
            externalUrl = new URL(rawHref, baseUrl).toString();
          } catch {
            externalUrl = rawHref;
          }
        } else {
          externalUrl = rawHref;
        }
      }

      const rankText =
        rankIdx >= 0
          ? stripHtml(cellAt(rankIdx))
          : stripHtml(cells[0] ?? "");
      const pointsText = stripHtml(cellAt(pointsIdx));
      const goalsText = goalsIdx >= 0 ? stripHtml(cellAt(goalsIdx)) : "";
      const diffText = diffIdx >= 0 ? stripHtml(cellAt(diffIdx)) : "";
      const playedText = playedIdx >= 0 ? stripHtml(cellAt(playedIdx)) : "";
      const winsText = winsIdx >= 0 ? stripHtml(cellAt(winsIdx)) : "";
      const drawsText = drawsIdx >= 0 ? stripHtml(cellAt(drawsIdx)) : "";
      const lossesText = lossesIdx >= 0 ? stripHtml(cellAt(lossesIdx)) : "";

      const combinedStatusText = `${rankText} ${rawTeamText} ${pointsText}`;
      const isWithdrawn = WITHDRAWN_PATTERN.test(combinedStatusText);
      const isOutOfCompetition =
        !isWithdrawn && OUT_OF_COMPETITION_PATTERN.test(combinedStatusText);

      const status: LeagueStandingEntryStatus = isWithdrawn
        ? "WITHDRAWN"
        : isOutOfCompetition
          ? "OUT_OF_COMPETITION"
          : "ACTIVE";

      const rankNumberMatch = rankText.match(/\b(\d{1,2})\b/);
      const parsedRank =
        status === "ACTIVE" && rankNumberMatch
          ? Number.parseInt(rankNumberMatch[1], 10)
          : null;

      const rankLabel =
        status === "OUT_OF_COMPETITION"
          ? "a.K."
          : status === "WITHDRAWN"
            ? "zg."
            : parsedRank !== null
              ? String(parsedRank)
              : rankText || null;

      const parsedPoints = parseColonPair(pointsText);
      // Falls eine Tabelle keine Plus:Minus-Punkte nutzt (z. B. reine Zahl)
      const fallbackSinglePoints =
        !parsedPoints && parseIntSafe(pointsText) !== null
          ? parseIntSafe(pointsText)!
          : null;

      const parsedGoals = parseColonPair(goalsText);
      const goalsFor = parsedGoals?.left ?? 0;
      const goalsAgainst = parsedGoals?.right ?? 0;
      const parsedDiff = parseIntSafe(diffText);
      const goalDiff = parsedDiff ?? goalsFor - goalsAgainst;

      const wins = parseIntSafe(winsText) ?? 0;
      const draws = parseIntSafe(drawsText) ?? 0;
      const losses = parseIntSafe(lossesText) ?? 0;
      const played = parseIntSafe(playedText) ?? wins + draws + losses;

      const plusPoints = parsedPoints?.left ?? fallbackSinglePoints ?? 0;
      const minusPoints =
        parsedPoints?.right ??
        (fallbackSinglePoints !== null
          ? Math.max(0, played * 2 - fallbackSinglePoints)
          : 0);

      // Punktabzugs-Erkennung: expliziter Zusatztext in der Punktespalte ODER
      // Abweichung zwischen offiziellen Punkten und 2*S + U bei regulären aktiven Teams
      let pointAdjustmentNote = parsedPoints?.extraNote ?? null;
      if (
        !pointAdjustmentNote &&
        status === "ACTIVE" &&
        played > 0 &&
        winsIdx >= 0 &&
        drawsIdx >= 0 &&
        lossesIdx >= 0 &&
        wins + draws + losses === played
      ) {
        const expectedPlus = wins * 2 + draws;
        const delta = plusPoints - expectedPlus;
        if (delta !== 0) {
          pointAdjustmentNote =
            delta < 0
              ? `inkl. ${delta} Pkt. Abzug/Wertung`
              : `inkl. +${delta} Pkt. Wertung`;
        }
      }

      // Teamnamen von überflüssigen Klammer-Markierungen wie "(a.K.)" oder "(zg.)" befreien
      const cleanedTeamName = rawTeamText
        .replace(/\(\s*(?:a\.?\s*k\.?|zg\.?|zurückgezogen)\s*\)/gi, "")
        .replace(/\s+(?:a\.?\s*k\.?|zg\.?)$/i, "")
        .replace(/\s+/g, " ")
        .trim();

      position += 1;
      rows.push({
        position,
        rank: parsedRank,
        rankLabel,
        status,
        externalTeamId,
        teamName: cleanedTeamName || rawTeamText,
        externalUrl,
        played,
        wins,
        draws,
        losses,
        goalsFor,
        goalsAgainst,
        goalDiff,
        plusPoints,
        minusPoints,
        pointAdjustmentNote,
        zoneType: status === "ACTIVE" ? inferZoneFromRowHtml(rowAttrs) : null,
      });
    }

    if (rows.length > 0) {
      // Falls alle Zeilen keinen Rang, 0 Spiele und 0:0 Punkte haben und Kinderhandball-Hinweis vorliegt
      const hasAnyScoredOrRanked = rows.some(
        (r) => r.rank !== null || r.played > 0 || r.plusPoints > 0
      );
      if (
        !hasAnyScoredOrRanked &&
        (options?.isYouthNoTableGroup || YOUTH_NO_TABLE_PATTERN.test(html))
      ) {
        return {
          status: "NOT_APPLICABLE_YOUTH",
          rows: [],
          sourceUrl: baseUrl,
        };
      }

      return {
        status: "AVAILABLE",
        rows,
        sourceUrl: baseUrl,
      };
    }
  }

  // Keine Tabelle gefunden → sauber klassifizieren (kein Sync-Fehler bei Kinderhandball/Pokal!)
  const groupName = options?.groupName ?? "";
  if (
    options?.isYouthNoTableGroup ||
    YOUTH_NO_TABLE_PATTERN.test(html) ||
    YOUTH_NO_TABLE_PATTERN.test(groupName)
  ) {
    return {
      status: "NOT_APPLICABLE_YOUTH",
      rows: [],
      sourceUrl: baseUrl,
    };
  }

  if (CUP_COMPETITION_PATTERN.test(groupName)) {
    return {
      status: "UNSUPPORTED_COMPETITION",
      rows: [],
      sourceUrl: baseUrl,
    };
  }

  return {
    status: "UNAVAILABLE",
    rows: [],
    sourceUrl: baseUrl,
  };
}

export async function fetchNuligaGroupStandings(
  fetchText: FetchTextFn,
  target: {
    groupUrl?: string | null;
    teamUrl?: string | null;
    groupName?: string | null;
    isYouthNoTableGroup?: boolean;
  }
): Promise<ParsedNuligaStandingsResult> {
  const candidates = Array.from(
    new Set(
      [
        target.groupUrl ? deriveNuligaGroupStandingsUrl(target.groupUrl) : null,
        target.groupUrl && isAllowedNuligaUrl(target.groupUrl)
          ? target.groupUrl
          : null,
        target.teamUrl ? deriveNuligaGroupStandingsUrl(target.teamUrl) : null,
      ].filter((u): u is string => Boolean(u))
    )
  );

  if (candidates.length === 0) {
    return {
      status: target.isYouthNoTableGroup
        ? "NOT_APPLICABLE_YOUTH"
        : "UNAVAILABLE",
      rows: [],
      sourceUrl: null,
    };
  }

  let lastResult: ParsedNuligaStandingsResult | null = null;
  for (const url of candidates) {
    const html = await fetchText(url);
    const parsed = parseNuligaStandingsHtml(html, {
      baseUrl: url,
      groupName: target.groupName,
      isYouthNoTableGroup: target.isYouthNoTableGroup,
    });
    if (
      parsed.status === "AVAILABLE" ||
      parsed.status === "NOT_APPLICABLE_YOUTH" ||
      parsed.status === "UNSUPPORTED_COMPETITION"
    ) {
      return parsed;
    }
    lastResult = parsed;
  }

  return (
    lastResult ?? {
      status: "UNAVAILABLE",
      rows: [],
      sourceUrl: candidates[0] ?? null,
    }
  );
}
