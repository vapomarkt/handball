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

function findHtmlLinks(
  html: string,
  needle: string
): Array<{ href: string; text: string }> {
  const out: Array<{ href: string; text: string }> = [];
  const pattern = /<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  for (const match of html.matchAll(pattern)) {
    if (!match[1].includes(needle)) continue;
    const text = stripHtml(match[2]);
    if (!text) continue;
    out.push({ href: decodeHtmlEntities(match[1]), text });
  }
  return out;
}

function normalizeStandingsMatchText(value: string): string {
  return value
    .toLowerCase()
    .replace(/ä/g, "ae")
    .replace(/ö/g, "oe")
    .replace(/ü/g, "ue")
    .replace(/ß/g, "ss")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function matchesAgeAndGenderHint(
  text: string,
  ageGroup?: string | null,
  gender?: string | null
): number {
  if (!ageGroup) return 0;
  const lower = text.toLowerCase();

  const youthLetter = ageGroup.startsWith("YOUTH_")
    ? ageGroup === "YOUTH_F_MINI"
      ? "f"
      : ageGroup.slice("YOUTH_".length).toLowerCase()
    : null;

  if (youthLetter) {
    const genderPrefix =
      gender === "FEMALE" ? "w" : gender === "MIXED" ? "g" : "m";
    const exactShort = new RegExp(`\\b${genderPrefix}j?${youthLetter}\\b`, "i");
    const longForm = new RegExp(
      `${
        gender === "FEMALE"
          ? "weibl"
          : gender === "MIXED"
            ? "gemischt"
            : "m[äa]nnl"
      }[^\\n]{0,20}jugend\\s*${youthLetter}\\b|\\b${youthLetter}[\\s-]?jugend\\b`,
      "i"
    );
    if (exactShort.test(lower) || longForm.test(lower)) return 30;

    // Andere Jugend-Altersklasse oder anderes Geschlecht -> stark abwerten
    const otherYouth = lower.match(/\b([mwg])j?([a-f])\b/i);
    if (
      otherYouth &&
      (otherYouth[2].toLowerCase() !== youthLetter ||
        (gender !== "MIXED" &&
          otherYouth[1].toLowerCase() !== genderPrefix))
    ) {
      return -60;
    }
    if (/\b(herren|m[äa]nner|damen|frauen)\b/i.test(lower)) return -60;
  } else if (ageGroup === "ADULT") {
    if (gender === "FEMALE" && /\b(damen|frauen)\b/i.test(lower)) return 25;
    if (gender === "MALE" && /\b(herren|m[äa]nner)\b/i.test(lower)) return 25;
    if (/\bjugend\b|\b[mwg]j[a-f]\b/i.test(lower)) return -60;
  }

  return 0;
}

function pickBestLiveGroupLinkFromClubTeams(
  html: string,
  target: {
    groupName?: string | null;
    ageGroup?: string | null;
    gender?: string | null;
  }
): { href: string; text: string } | null {
  const wantedGroup = normalizeStandingsMatchText(target.groupName ?? "");
  const targetIsCup = CUP_COMPETITION_PATTERN.test(target.groupName ?? "");
  const wantedTokens = wantedGroup
    .split(" ")
    .filter(
      (t) =>
        t.length >= 2 &&
        !new Set(["jugend", "maennliche", "weibliche", "gemischte", "liga"]).has(
          t
        )
    );

  const rows = html.split(/<tr\b[^>]*>/i).slice(1);
  let best: { href: string; text: string; score: number } | null = null;

  for (const row of rows) {
    const links = findHtmlLinks(row, "groupPage");
    if (links.length === 0) continue;
    const rowText = stripHtml(row);
    const rowNorm = normalizeStandingsMatchText(rowText);

    for (const link of links) {
      const linkIsCup = CUP_COMPETITION_PATTERN.test(
        `${link.text} ${link.href}`
      );
      if (linkIsCup && !targetIsCup) continue;

      const linkNorm = normalizeStandingsMatchText(link.text);
      let score = 0;

      if (wantedGroup && linkNorm === wantedGroup) {
        score += 100;
      } else if (
        wantedGroup &&
        (linkNorm.includes(wantedGroup) || wantedGroup.includes(linkNorm))
      ) {
        score += 80;
      } else if (wantedTokens.length > 0) {
        let matched = 0;
        for (const token of wantedTokens) {
          if (linkNorm.includes(token) || rowNorm.includes(token)) {
            matched += 1;
          }
        }
        score += Math.round((matched / wantedTokens.length) * 65);
      }

      score += matchesAgeAndGenderHint(
        `${rowText} ${link.text}`,
        target.ageGroup,
        target.gender
      );

      if (score >= 40 && (!best || score > best.score)) {
        best = { href: link.href, text: link.text, score };
      }
    }
  }

  return best ? { href: best.href, text: best.text } : null;
}

async function resolveLiveGroupUrlViaClubSearch(
  fetchText: FetchTextFn,
  target: {
    baseUrl: URL;
    federationParam: string;
    clubNames: string[];
    groupName?: string | null;
    ageGroup?: string | null;
    gender?: string | null;
  }
): Promise<string | null> {
  const uniqueClubs = Array.from(
    new Set(target.clubNames.map((c) => c.trim()).filter((c) => c.length >= 2))
  ).slice(0, 2);

  for (const clubName of uniqueClubs) {
    try {
      const searchTerm = (clubName.split("/")[0] ?? clubName)
        .replace(/\([^)]*\)/g, "")
        .trim();
      if (searchTerm.length < 2) continue;

      const searchUrl = new URL(
        `clubSearch?federation=${encodeURIComponent(target.federationParam)}&searchFor=${encodeURIComponent(searchTerm)}`,
        target.baseUrl
      ).toString();
      const searchHtml = await fetchText(searchUrl);
      const clubLinks = findHtmlLinks(searchHtml, "clubInfoDisplay");
      const wantedClub = normalizeStandingsMatchText(clubName);
      const clubLink =
        clubLinks.find(
          (l) => normalizeStandingsMatchText(l.text) === wantedClub
        ) ??
        clubLinks.find((l) => {
          const norm = normalizeStandingsMatchText(l.text);
          return norm.includes(wantedClub) || wantedClub.includes(norm);
        }) ??
        clubLinks[0];

      const clubId = clubLink?.href.match(/club=(\d+)/)?.[1];
      if (!clubId) continue;

      const teamsUrl = new URL(
        `clubTeams?club=${clubId}`,
        target.baseUrl
      ).toString();
      const teamsHtml = await fetchText(teamsUrl);
      const bestGroup = pickBestLiveGroupLinkFromClubTeams(teamsHtml, {
        groupName: target.groupName,
        ageGroup: target.ageGroup,
        gender: target.gender,
      });
      if (!bestGroup) continue;

      const absGroupUrl = new URL(bestGroup.href, target.baseUrl).toString();
      if (isAllowedNuligaUrl(absGroupUrl)) {
        return absGroupUrl;
      }
    } catch {
      // Best-effort: nächsten Vereinsnamen versuchen
    }
  }

  return null;
}

export async function fetchNuligaGroupStandings(
  fetchText: FetchTextFn,
  target: {
    groupUrl?: string | null;
    teamUrl?: string | null;
    groupName?: string | null;
    federationCode?: string | null;
    seasonName?: string | null;
    ageGroup?: string | null;
    gender?: string | null;
    clubNames?: string[];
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

  let lastResult: ParsedNuligaStandingsResult | null = null;
  let lastError: unknown = null;

  // 1. Direkte Staffelseite(n) versuchen (resilient gegen 404/Fehler auf einzelnen Kandidaten)
  for (const url of candidates) {
    try {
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
    } catch (err) {
      lastError = err;
    }
  }

  // 2. Self-Healing Fallback: falls gespeicherte groupUrl veraltet / 404 ist (z. B. Seed-URL oder neue nuLiga-ID),
  // aktuelle Live-groupPage über clubSearch -> clubTeams auflösen!
  const sampleUrl = target.groupUrl ?? target.teamUrl ?? null;
  if (
    sampleUrl &&
    isAllowedNuligaUrl(sampleUrl) &&
    target.clubNames &&
    target.clubNames.length > 0
  ) {
    try {
      const parsedSample = new URL(sampleUrl);
      const baseUrl = new URL(".", parsedSample);
      const hostPrefix = parsedSample.hostname.split("-")[0]?.toUpperCase();
      const fedParam =
        (target.federationCode && target.federationCode.trim().toUpperCase()) ||
        (hostPrefix && hostPrefix.length >= 2 ? hostPrefix : "HVNB");

      const healedUrl = await resolveLiveGroupUrlViaClubSearch(fetchText, {
        baseUrl,
        federationParam: fedParam,
        clubNames: target.clubNames,
        groupName: target.groupName,
        ageGroup: target.ageGroup,
        gender: target.gender,
      });

      if (healedUrl && !candidates.includes(healedUrl)) {
        const html = await fetchText(healedUrl);
        const parsed = parseNuligaStandingsHtml(html, {
          baseUrl: healedUrl,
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
    } catch (err) {
      lastError = err;
    }
  }

  if (lastResult) {
    return lastResult;
  }

  if (lastError) {
    throw new Error(
      "Die offizielle Staffelseite beim Verband konnte derzeit nicht erreicht werden (HTTP 404). Bitte prüfe unter Wettbewerbe, ob die aktuelle Staffel ausgewählt ist."
    );
  }

  return {
    status: target.isYouthNoTableGroup
      ? "NOT_APPLICABLE_YOUTH"
      : "UNAVAILABLE",
    rows: [],
    sourceUrl: candidates[0] ?? null,
  };
}
