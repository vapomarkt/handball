import type {
  CompetitionPhaseType,
  TeamCompetitionRole,
  TeamCompetitionStatus,
} from "../schemas/competition";

/**
 * Pure-TS Phasen-Klassifikation & deterministische Auswahl der aktiven Haupttabelle.
 *
 * Bildet den realen Mehrphasen-Spielbetrieb im deutschen & österreichischen Handball ab:
 *  - Vorrunde / Findungsrunde im Herbst (PRELIMINARY)
 *  - Überlappungsphase (Rückrunden-Staffel schon veröffentlicht, letztes Vorrundenspiel läuft noch):
 *    Spielplan der Rückrunde wird sofort importiert, Tabelle bleibt bis zum letzten Vorrundenspiel
 *    auf der Vorrunde und schaltet direkt danach automatisch um!
 *  - Rückrunde / Hauptrunde / Platzierungsrunde / Regionsoberliga im Winter/Frühjahr (MAIN_ROUND / PLACEMENT / REGULAR)
 *  - Paralleler Pokal (CUP): liefert Pokalspiele, überschreibt niemals die Liga-Tabelle als PRIMARY.
 */

const PROMOTION_LEAD_WINDOW_MS = 3 * 24 * 60 * 60 * 1000; // 3 Tage vor erstem Rückrundenspiel

const CUP_PATTERN =
  /pokal|\bcup\b|k\.?\s*-?\s*o\.?\s*-?\s*runde|final\s*four|final4/i;
const QUALIFICATION_PATTERN = /\bquali(?:fikation)?\b/i;
const PRELIMINARY_PATTERN =
  /vorrunde|findungsrunde|orientierungsrunde|einteilungsrunde|herbstrunde|hinrunde\s*\(vor\)|grunddurchgang/i;
const PLACEMENT_PATTERN =
  /platzierungsrunde|trostrunde|endrunde|meisterrunde|finalrunde|absteigerrunde|abstiegsrunde|aufstiegsrunde|relegation|play[\s-]?off/i;
const MAIN_ROUND_PATTERN =
  /hauptrunde|r[üu]ckrunde|fr[üu]hjahrsrunde|meisterschaftsrunde/i;

export function classifyCompetitionPhase(
  groupName: string
): CompetitionPhaseType {
  const normalized = groupName.trim();
  if (CUP_PATTERN.test(normalized)) return "CUP";
  if (PLACEMENT_PATTERN.test(normalized)) return "PLACEMENT";
  if (MAIN_ROUND_PATTERN.test(normalized)) return "MAIN_ROUND";
  if (PRELIMINARY_PATTERN.test(normalized)) return "PRELIMINARY";
  if (QUALIFICATION_PATTERN.test(normalized)) return "QUALIFICATION";
  return "REGULAR";
}

export function getCompetitionPhaseRank(
  phaseType: CompetitionPhaseType
): number {
  switch (phaseType) {
    case "CUP":
      return 0;
    case "QUALIFICATION":
      return 10;
    case "PRELIMINARY":
      return 20;
    case "REGULAR":
      return 30;
    case "MAIN_ROUND":
      return 40;
    case "PLACEMENT":
      return 45;
  }
}

export function competitionPhaseHasTable(
  phaseType: CompetitionPhaseType
): boolean {
  return phaseType !== "CUP";
}

/**
 * Bestimmt datengetrieben, ob ein Wettbewerb eine anzeigbare Tabelle hat.
 * Unterstützt explizit auch Pokal-Vorrunden (3er/4er-Gruppen) mit echter nuLiga-Tabelle.
 */
export function resolveCompetitionHasTable(
  phaseType: CompetitionPhaseType,
  standingsStatus?: string | null
): boolean {
  if (standingsStatus === "AVAILABLE") return true;
  if (
    standingsStatus === "NOT_APPLICABLE_YOUTH" ||
    standingsStatus === "UNSUPPORTED_COMPETITION"
  ) {
    return false;
  }
  return phaseType !== "CUP";
}

export interface CompetitionResolutionCandidate {
  id: string;
  phaseType: CompetitionPhaseType;
  isManualPrimary: boolean;
  upcomingMatchCount: number;
  finishedMatchCount: number;
  firstMatchAt: Date | null;
  lastMatchAt: Date | null;
  linkedAt: Date;
}

export interface ResolvedCompetitionState {
  id: string;
  role: TeamCompetitionRole;
  status: TeamCompetitionStatus;
}

function comparePhasePriorityDesc(
  a: CompetitionResolutionCandidate,
  b: CompetitionResolutionCandidate
): number {
  const rankDiff =
    getCompetitionPhaseRank(b.phaseType) - getCompetitionPhaseRank(a.phaseType);
  if (rankDiff !== 0) return rankDiff;

  // Späterer Saisonstart (z. B. Rückrunde ab Jan. vs. Vorrunde ab Sept.) hat Vorrang
  const aStart = a.firstMatchAt?.getTime() ?? 0;
  const bStart = b.firstMatchAt?.getTime() ?? 0;
  if (aStart !== bStart) return bStart - aStart;

  // Zuletzt verknüpfte Staffel als Tie-Breaker
  return b.linkedAt.getTime() - a.linkedAt.getTime();
}

/**
 * Berechnet für alle aktiven/geplanten/archivierten Wettbewerbs-Verknüpfungen eines Teams
 * deterministisch die Ziel-Rollen (`PRIMARY` | `SECONDARY` | `ARCHIVED`) und Stati.
 */
export function resolveCompetitionStates(
  candidates: readonly CompetitionResolutionCandidate[],
  now: Date = new Date()
): ResolvedCompetitionState[] {
  if (candidates.length === 0) return [];

  const leagueCandidates = candidates.filter((c) => c.phaseType !== "CUP");
  const cupCandidates = candidates.filter((c) => c.phaseType === "CUP");

  const results = new Map<string, ResolvedCompetitionState>();

  // Pokal-Wettbewerbe: niemals PRIMARY, solange es mind. eine Liga-Staffel gibt
  for (const cup of cupCandidates) {
    const isFinished =
      cup.upcomingMatchCount === 0 &&
      cup.finishedMatchCount > 0 &&
      cup.lastMatchAt !== null &&
      cup.lastMatchAt.getTime() < now.getTime();

    results.set(cup.id, {
      id: cup.id,
      role: leagueCandidates.length === 0 ? "PRIMARY" : "SECONDARY",
      status: isFinished ? "ARCHIVED" : "ACTIVE",
    });
  }

  if (leagueCandidates.length === 0) {
    // Falls nur Pokale existieren, maximal einen als PRIMARY belassen
    const sortedCups = [...cupCandidates].sort(comparePhasePriorityDesc);
    for (let i = 0; i < sortedCups.length; i++) {
      const cup = sortedCups[i];
      const existing = results.get(cup.id)!;
      results.set(cup.id, {
        id: cup.id,
        role: i === 0 ? "PRIMARY" : "SECONDARY",
        status: existing.status,
      });
    }
    return candidates.map((c) => results.get(c.id)!);
  }

  // 1. Manuelle Staff-Auswahl respektieren
  const manualPrimary = leagueCandidates.find((c) => c.isManualPrimary);
  let primaryId: string;

  if (manualPrimary) {
    primaryId = manualPrimary.id;
  } else if (leagueCandidates.length === 1) {
    primaryId = leagueCandidates[0].id;
  } else {
    const sorted = [...leagueCandidates].sort(comparePhasePriorityDesc);
    const newest = sorted[0];

    // Überlappungsschutz:
    // Gibt es eine ältere Phase (z. B. Vorrunde), die noch offene Spiele hat,
    // während die neue Phase noch 0 gespielte Spiele hat und frühestens in > 3 Tagen startet?
    const newestNotStartedYet =
      newest.finishedMatchCount === 0 &&
      (newest.firstMatchAt === null ||
        newest.firstMatchAt.getTime() > now.getTime() + PROMOTION_LEAD_WINDOW_MS);

    const activeEarlierPhase = newestNotStartedYet
      ? sorted
          .slice(1)
          .find(
            (earlier) =>
              earlier.upcomingMatchCount > 0 &&
              (getCompetitionPhaseRank(earlier.phaseType) <
                getCompetitionPhaseRank(newest.phaseType) ||
                (earlier.firstMatchAt !== null &&
                  newest.firstMatchAt !== null &&
                  earlier.firstMatchAt.getTime() <
                    newest.firstMatchAt.getTime()))
          )
      : undefined;

    primaryId = activeEarlierPhase ? activeEarlierPhase.id : newest.id;
  }

  const primaryCandidate = leagueCandidates.find((c) => c.id === primaryId)!;

  for (const item of leagueCandidates) {
    if (item.id === primaryId) {
      results.set(item.id, {
        id: item.id,
        role: "PRIMARY",
        status: "ACTIVE",
      });
      continue;
    }

    // Ist diese nicht-primäre Staffel zukünftig (z. B. schon veröffentlichte Rückrunde während letztem Vorrundenspiel)?
    const isLaterPhaseThanPrimary =
      getCompetitionPhaseRank(item.phaseType) >
        getCompetitionPhaseRank(primaryCandidate.phaseType) ||
      (item.firstMatchAt !== null &&
        primaryCandidate.firstMatchAt !== null &&
        item.firstMatchAt.getTime() > primaryCandidate.firstMatchAt.getTime());

    if (
      isLaterPhaseThanPrimary &&
      item.finishedMatchCount === 0 &&
      (item.upcomingMatchCount > 0 ||
        item.firstMatchAt === null ||
        item.firstMatchAt.getTime() > now.getTime())
    ) {
      results.set(item.id, {
        id: item.id,
        role: "SECONDARY",
        status: "UPCOMING",
      });
    } else {
      results.set(item.id, {
        id: item.id,
        role: "ARCHIVED",
        status: "ARCHIVED",
      });
    }
  }

  return candidates.map((c) => results.get(c.id)!);
}
