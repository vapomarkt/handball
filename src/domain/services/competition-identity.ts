/**
 * Pure-TS Identitäts-Erkennung & -Abgleich für offizielle Verbandsmannschaften.
 *
 * Löst das Kernproblem im deutschen Jugend- & Aktivenhandball:
 * In nuLiga erhalten Mannschaften beim Phasenwechsel (Vorrunde -> Rückrunde/Hauptrunde)
 * sowie im Pokal jeweils eine NEUE `group`-ID und `teamtable`-ID.
 * Stabil bleibt die Kombination aus:
 *   - Verband + Saison + Altersklasse + Geschlecht
 *   - Vereinsidentität (`externalClubId` oder normalisierter Basis-Vereinsname)
 *   - Team-Ordnungszahl (`1` = 1. Mannschaft, `2` = II, `3` = III …)
 *   - `a.K.`-Marker (außer Konkurrenz)
 *
 * Strenge Sicherheitsregel:
 *   `TuS Jahn Hollenstedt` (Ordinal 1) und `TuS Jahn Hollenstedt II` (Ordinal 2)
 *   dürfen sich beim automatischen Übergang NIEMALS gegenseitig Staffeln zuordnen.
 */

export interface ParsedOfficialTeamIdentity {
  /** Bereinigter Vereinsname ohne Ordinal-Suffix und ohne a.K.-Marker. */
  baseClubName: string;
  /** Normalisierte Suchform (Kleinschreibung, Umlaute aufgelöst, nur a-z0-9). */
  normalizedBaseClubName: string;
  /** 1 = 1. Mannschaft (kein Suffix oder "I"/"1"), 2 = "II"/"2", 3 = "III"/"3" … */
  ordinal: number;
  /** true bei "a.K.", "(aK)", "außer Konkurrenz". */
  isOutOfCompetition: boolean;
}

export interface TeamDirectoryIdentityProfile {
  federationCode?: string | null;
  regionCode?: string | null;
  externalClubId?: string | null;
  clubName: string;
  teamOrdinal: number;
  isOutOfCompetition: boolean;
}

export type TeamIdentityMatchVerdict = "AUTO_CONFIDENT" | "NEEDS_REVIEW" | "NO_MATCH";

export interface TeamIdentityMatchResult {
  score: number;
  verdict: TeamIdentityMatchVerdict;
  reason: string;
  candidateIdentity: ParsedOfficialTeamIdentity;
}

const ROMAN_TO_ORDINAL: Record<string, number> = {
  I: 1,
  II: 2,
  III: 3,
  IV: 4,
  V: 5,
  VI: 6,
  VII: 7,
  VIII: 8,
  IX: 9,
};

const OUT_OF_COMPETITION_REGEX =
  /(?:\(\s*a\.?\s*k\.?\s*\)|\ba\.?\s*k\.?\b|au(?:ss|ß)er\s+konkurrenz)/gi;

export function normalizeIdentityText(value: string): string {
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

/**
 * Extrahiert die Team-Ordnungszahl (1, 2, 3 …) aus einem lokalen ThrowOff-Teamnamen,
 * z. B. "mD2-Jugend" -> 2, "Herren 3" -> 3, "Damen II" -> 2, "mD-Jugend" -> 1.
 */
export function extractTeamOrdinalFromLocalTeamName(teamName: string): number {
  const cleaned = teamName
    .replace(OUT_OF_COMPETITION_REGEX, " ")
    .replace(/\s+/g, " ")
    .trim();

  // Jugend-Kurzformen wie "mD2", "wC2-Jugend", "mJA 2", "D2-Jugend", "D2"
  const youthShort = cleaned.match(
    /(?:^|\b)(?:[mwg]j?)?[a-f]\s*([2-9])(?:\s*-\s*jugend|\b)/i
  );
  if (youthShort) {
    return Number.parseInt(youthShort[1], 10);
  }

  // "mD1" / "D1-Jugend" -> explizit 1
  if (/(?:^|\b)(?:[mwg]j?)?[a-f]\s*1(?:\s*-\s*jugend|\b)/i.test(cleaned)) {
    return 1;
  }

  // Römische Ziffer am Ende: "Herren II", "mD-Jugend III"
  const trailingRoman = cleaned.match(/\b(IX|VIII|VII|VI|IV|V|III|II|I)\s*$/);
  if (trailingRoman) {
    return ROMAN_TO_ORDINAL[trailingRoman[1]] ?? 1;
  }

  // Arabische Ziffer am Ende (nur 1–9, keine Jahreszahlen wie 2014 oder Ü32)
  const trailingArabic = cleaned.match(/(?:^|\s)([1-9])(?:\.)?\s*$/);
  if (trailingArabic) {
    return Number.parseInt(trailingArabic[1], 10);
  }

  return 1;
}

/**
 * Zerlegt einen offiziellen Verbands-Teamnamen (z. B. "TuS Jahn Hollenstedt II (aK)")
 * in Basis-Vereinsname, Ordinalzahl und a.K.-Flag.
 */
export function parseOfficialTeamIdentity(
  officialTeamName: string,
  fallbackClubName?: string | null
): ParsedOfficialTeamIdentity {
  const raw = officialTeamName.trim();
  const isOutOfCompetition = OUT_OF_COMPETITION_REGEX.test(raw);
  // Reset lastIndex für global regex
  OUT_OF_COMPETITION_REGEX.lastIndex = 0;

  let stripped = raw
    .replace(OUT_OF_COMPETITION_REGEX, " ")
    .replace(/\(\s*\)/g, " ")
    .replace(/[\s\-–]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();

  let ordinal = 1;

  // 1. Römische Ziffer am Ende (Großschreibung, damit Wörter wie "im"/"in" nie matchen)
  const romanEnd = stripped.match(/\s+(IX|VIII|VII|VI|IV|V|III|II|I)$/);
  if (romanEnd) {
    ordinal = ROMAN_TO_ORDINAL[romanEnd[1]] ?? 1;
    stripped = stripped.slice(0, romanEnd.index).trim();
  } else {
    // 2. Arabische Ziffer am Ende (1–9), aber NICHT Jahreszahlen/Vereinsnamen wie "1899", "04", "96"
    const arabicEnd = stripped.match(/\s+([1-9])$/);
    if (arabicEnd) {
      const prefix = stripped.slice(0, arabicEnd.index).trim();
      // Nur als Team-Ordinal werten, wenn davor nicht schon eine Vereinsgründungs-Abkürzung steht (z. B. "SV 04" hat 2 Ziffern und matcht oben ohnehin nicht)
      if (prefix.length >= 3) {
        ordinal = Number.parseInt(arabicEnd[1], 10);
        stripped = prefix;
      }
    }
  }

  const baseClubName =
    stripped.length >= 2 ? stripped : (fallbackClubName?.trim() || raw);
  const normalizedBaseClubName = normalizeIdentityText(baseClubName);

  return {
    baseClubName,
    normalizedBaseClubName,
    ordinal,
    isOutOfCompetition,
  };
}

/**
 * Gruppierungsschlüssel für dieselbe reale Mannschaft im Onboarding / Verzeichnis
 * (bündelt z. B. Vorrunde + Rückrunde + Pokal derselben Mannschaft in einer Saison).
 */
export function buildDirectoryTeamIdentityKey(params: {
  federationCode: string;
  seasonName: string;
  ageGroup: string;
  gender: string;
  officialTeamName: string;
  clubName?: string | null;
  externalClubId?: string | null;
}): string {
  const parsed = parseOfficialTeamIdentity(
    params.officialTeamName,
    params.clubName
  );
  const clubPart = params.externalClubId
    ? `cid:${params.externalClubId}`
    : `name:${parsed.normalizedBaseClubName}`;
  const akPart = parsed.isOutOfCompetition ? "ak" : "reg";
  return [
    params.federationCode.toUpperCase(),
    params.seasonName.trim(),
    params.ageGroup,
    params.gender,
    clubPart,
    `ord:${parsed.ordinal}`,
    akPart,
  ].join("|");
}

function tokenJaccardScore(a: string, b: string): number {
  const stopWords = new Set(["ev", "e", "v", "handball", "abteilung"]);
  const tokensA = a
    .split(" ")
    .filter((t) => t.length >= 2 && !stopWords.has(t));
  const tokensB = b
    .split(" ")
    .filter((t) => t.length >= 2 && !stopWords.has(t));

  if (tokensA.length === 0 || tokensB.length === 0) return 0;

  const setA = new Set(tokensA);
  const setB = new Set(tokensB);
  let overlap = 0;
  for (const token of setA) {
    if (setB.has(token)) overlap += 1;
  }

  if (overlap === 0) return 0;
  const union = new Set([...setA, ...setB]).size;
  return overlap / union;
}

/**
 * Bewertet deterministisch, ob ein neu im Verzeichnis erschienener Mannschafts-Eintrag
 * zur gespeicherten Team-Identität passt.
 */
export function scoreTeamIdentityMatch(
  team: TeamDirectoryIdentityProfile,
  candidate: {
    name: string;
    clubName: string;
    externalClubId?: string | null;
    federationCode?: string | null;
    regionCode?: string | null;
  }
): TeamIdentityMatchResult {
  const candidateIdentity = parseOfficialTeamIdentity(
    candidate.name,
    candidate.clubName
  );

  // Harte Schutzregel 1: Ordinalzahl muss exakt übereinstimmen (mD1 != mD2!)
  if (candidateIdentity.ordinal !== team.teamOrdinal) {
    return {
      score: 0,
      verdict: "NO_MATCH",
      reason: `Andere Mannschaftsnummer (${candidateIdentity.ordinal}. statt ${team.teamOrdinal}. Mannschaft)`,
      candidateIdentity,
    };
  }

  const teamNormClub = normalizeIdentityText(
    parseOfficialTeamIdentity(team.clubName, team.clubName).baseClubName
  );
  const candNormClub = candidateIdentity.normalizedBaseClubName;

  let baseScore = 0;
  let reason = "Keine Übereinstimmung";

  // 1. Exakte nuLiga-Vereins-ID (höchste Sicherheit)
  if (
    team.externalClubId &&
    candidate.externalClubId &&
    team.externalClubId === candidate.externalClubId
  ) {
    baseScore = 100;
    reason = "Exakte Verbands-Vereins-ID";
  } else if (teamNormClub && candNormClub && teamNormClub === candNormClub) {
    // 2. Exakter normalisierter Basis-Vereinsname
    baseScore = 96;
    reason = "Exakter Vereinsname";
  } else if (
    teamNormClub.length >= 5 &&
    candNormClub.length >= 5 &&
    (candNormClub.includes(teamNormClub) || teamNormClub.includes(candNormClub))
  ) {
    // 3. Teilstring-Match (z. B. "TuS Jahn Hollenstedt" vs. "Jahn Hollenstedt" oder "JSG ...")
    const shorter = Math.min(teamNormClub.length, candNormClub.length);
    const longer = Math.max(teamNormClub.length, candNormClub.length);
    const ratio = shorter / longer;
    if (ratio >= 0.72) {
      baseScore = 88;
      reason = "Sehr ähnlicher Vereinsname";
    } else if (ratio >= 0.5) {
      baseScore = 76;
      reason = "Ähnlicher Vereinsname";
    }
  } else {
    // 4. Token-Überlappung (z. B. abweichende Schreibweise / Präfix)
    const jaccard = tokenJaccardScore(teamNormClub, candNormClub);
    if (jaccard >= 0.8) {
      baseScore = 86;
      reason = "Hohe Namensübereinstimmung";
    } else if (jaccard >= 0.6) {
      baseScore = 74;
      reason = "Teilweise Namensübereinstimmung";
    }
  }

  if (baseScore === 0) {
    return {
      score: 0,
      verdict: "NO_MATCH",
      reason,
      candidateIdentity,
    };
  }

  // Tie-Breaker-Bonus bei gleicher Region innerhalb des Verbands
  const sameRegionBonus =
    team.regionCode &&
    candidate.regionCode &&
    team.regionCode.toUpperCase() === candidate.regionCode.toUpperCase()
      ? 2
      : 0;

  const finalScore = Math.min(100, baseScore + sameRegionBonus);

  // Harte Schutzregel 2: a.K.-Wechsel niemals blind auto-verknüpfen -> immer prüfen lassen
  if (candidateIdentity.isOutOfCompetition !== team.isOutOfCompetition) {
    return {
      score: Math.min(finalScore, 84),
      verdict: finalScore >= 74 ? "NEEDS_REVIEW" : "NO_MATCH",
      reason: `${reason} (abweichender a.K.-Status – bitte kurz prüfen)`,
      candidateIdentity,
    };
  }

  if (finalScore >= 92) {
    return {
      score: finalScore,
      verdict: "AUTO_CONFIDENT",
      reason,
      candidateIdentity,
    };
  }

  if (finalScore >= 74) {
    return {
      score: finalScore,
      verdict: "NEEDS_REVIEW",
      reason,
      candidateIdentity,
    };
  }

  return {
    score: finalScore,
    verdict: "NO_MATCH",
    reason,
    candidateIdentity,
  };
}

/**
 * Normalisiert einen Staffelnamen für den Duplikat-Vergleich zwischen
 * Seed-Verzeichnis ("Regionsoberliga männliche Jugend D Nord") und
 * Live-nuLiga-Crawl ("Regionsoberliga MJD Nord").
 */
export function normalizeCompetitionGroupName(name: string): string {
  const base = normalizeIdentityText(name);
  if (!base) return "";

  return base
    .replace(/\bmaennliche\s+jugend\s+([a-f])\b/g, "mj$1")
    .replace(/\bweibliche\s+jugend\s+([a-f])\b/g, "wj$1")
    .replace(/\bgemischte\s+jugend\s+([a-f])\b/g, "gj$1")
    .replace(/\bm\s+jugend\s+([a-f])\b/g, "mj$1")
    .replace(/\bw\s+jugend\s+([a-f])\b/g, "wj$1")
    .replace(/\bg\s+jugend\s+([a-f])\b/g, "gj$1")
    .replace(/\b([mwg])\s+j\s+([a-f])\b/g, "$1j$2")
    .replace(/\b([a-f])\s+jugend\s+maennlich\b/g, "mj$1")
    .replace(/\b([a-f])\s+jugend\s+weiblich\b/g, "wj$1")
    .replace(/\b([a-f])\s+jugend\s+gemischt\b/g, "gj$1")
    .replace(/\s+/g, " ")
    .trim();
}

function extractExternalGroupIdFromUrl(
  externalUrl: string | null | undefined
): string | null {
  if (!externalUrl) return null;
  const match = externalUrl.match(/[?&]group=(\d+)\b/i);
  return match?.[1] ?? null;
}

function normalizeExternalGroupUrl(
  externalUrl: string | null | undefined
): string | null {
  if (!externalUrl) return null;
  const trimmed = externalUrl.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    parsed.searchParams.delete("displayDetail");
    const sorted = new URLSearchParams(
      [...parsed.searchParams.entries()].sort(([a], [b]) => a.localeCompare(b))
    );
    const qs = sorted.toString();
    return `${parsed.protocol.toLowerCase()}//${parsed.host.toLowerCase()}${parsed.pathname}${qs ? `?${qs}` : ""}`;
  } catch {
    return trimmed.toLowerCase();
  }
}

export interface ExternalCompetitionGroupIdentityInput {
  id?: string | null;
  federationCode: string;
  seasonName: string;
  name?: string | null;
  externalGroupId?: string | null;
  externalUrl?: string | null;
  isActive?: boolean;
}

/**
 * Erzeugt einen kanonischen Schlüssel für die externe Verbands-Staffel
 * (Verband + Saison + externe Gruppen-ID oder normalisierte URL).
 */
export function buildCanonicalExternalGroupKey(
  group: ExternalCompetitionGroupIdentityInput
): string | null {
  const fed = group.federationCode.trim().toUpperCase();
  const season = group.seasonName.trim();
  const extId =
    group.externalGroupId?.trim() ||
    extractExternalGroupIdFromUrl(group.externalUrl);

  if (fed && season && extId) {
    return `ext:${fed}:${season}:${extId}`;
  }

  const normalizedUrl = normalizeExternalGroupUrl(group.externalUrl);
  if (normalizedUrl) {
    return `url:${normalizedUrl}`;
  }

  return null;
}

/**
 * Prüft deterministisch, ob zwei LeagueGroup-Datensätze in der Datenbank
 * dieselbe reale Verbands-Staffel repräsentieren (z. B. veralteter Seed-Eintrag
 * vs. live gecrawlte Staffel mit derselben nuLiga-groupId oder nach Self-Healing).
 */
export function areSameExternalCompetitionGroup(
  a: ExternalCompetitionGroupIdentityInput,
  b: ExternalCompetitionGroupIdentityInput
): boolean {
  if (a.id && b.id && a.id === b.id) return true;

  const keyA = buildCanonicalExternalGroupKey(a);
  const keyB = buildCanonicalExternalGroupKey(b);
  if (keyA && keyB && keyA === keyB) return true;

  // Fallback nur für Alt-/Seed-Einträge (mindestens eine Seite ist inaktiv):
  // gleicher Verband + gleiche Saison + normalisierter Staffelname identisch
  const hasInactiveSide = a.isActive === false || b.isActive === false;
  if (
    hasInactiveSide &&
    a.federationCode.trim().toUpperCase() ===
      b.federationCode.trim().toUpperCase() &&
    a.seasonName.trim() === b.seasonName.trim() &&
    a.name &&
    b.name
  ) {
    const normA = normalizeCompetitionGroupName(a.name);
    const normB = normalizeCompetitionGroupName(b.name);
    if (normA.length >= 4 && normA === normB) {
      return true;
    }
  }

  return false;
}

