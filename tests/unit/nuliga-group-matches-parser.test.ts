import { describe, expect, it } from "vitest";
import {
  canRenderKnockoutBracket,
  deriveCupStatusSummary,
  normalizeCupRound,
  parseNuligaGroupMatchesHtml,
} from "@/domain/services/nuliga-group-matches-parser";
import { isImportableGroupName } from "@/infrastructure/leagues/nuliga-live-crawler";
import type { CompetitionMatchDTO, CupRoundDTO } from "@/domain/schemas/standings";

const SAMPLE_MULTI_ROUND_CUP_HTML = `
<html>
<body>
  <h3>Viertelfinale</h3>
  <table class="result-set">
    <tr>
      <th>Datum</th><th>Zeit</th><th>Nr.</th><th>Halle</th><th>Heimmannschaft</th><th>Gastmannschaft</th><th>Tore</th>
    </tr>
    <tr>
      <td>Sa. 14.02.2026</td><td>16:00</td><td>101</td><td title="Sporthalle Nord">SHN</td>
      <td><a href="teamPortrait?teamtable=111">SG Musterstadt</a></td>
      <td><a href="teamPortrait?teamtable=222">TV Beispiel</a></td>
      <td><span title="14:12 zur Halbzeit">28:25</span></td>
    </tr>
    <tr>
      <td>So. 15.02.2026</td><td>15:00</td><td>102</td><td>Halle Süd</td>
      <td><a href="teamPortrait?teamtable=333">HSG Nord</a></td>
      <td><a href="teamPortrait?teamtable=444">VfL West</a></td>
      <td>31:30 n.7m (13:13)</td>
    </tr>
    <tr>
      <td colspan="7">Halbfinale</td>
    </tr>
    <tr>
      <td>Sa. 07.03.2026</td><td>18:00</td><td>201</td><td>Arena</td>
      <td><a href="teamPortrait?teamtable=111">SG Musterstadt</a></td>
      <td><a href="teamPortrait?teamtable=333">HSG Nord</a></td>
      <td>29:27 n.V.</td>
    </tr>
    <tr>
      <td>Sa. 07.03.2026</td><td>20:00</td><td>202</td><td>Arena</td>
      <td>TSV Ost</td>
      <td>Freilos</td>
      <td></td>
    </tr>
    <tr>
      <td colspan="7">Finale</td>
    </tr>
    <tr>
      <td>So. 08.03.2026</td><td>17:00</td><td>301</td><td>Arena</td>
      <td><a href="teamPortrait?teamtable=111">SG Musterstadt</a></td>
      <td>TSV Ost</td>
      <td></td>
    </tr>
  </table>
</body>
</html>
`;

function makeMatch(overrides: Partial<CompetitionMatchDTO>): CompetitionMatchDTO {
  return {
    id: overrides.id ?? "m1",
    externalMatchId: null,
    eventId: null,
    matchNumber: null,
    roundName: "Viertelfinale",
    roundOrder: 80,
    bracketSlot: 1,
    startsAt: "2026-02-14T15:00:00.000Z",
    timeTbd: false,
    venueName: null,
    homeTeamName: "SG Musterstadt",
    awayTeamName: "TV Beispiel",
    isOwnMatch: false,
    isOwnHome: null,
    status: "FINISHED",
    homeScoreHalf: null,
    awayScoreHalf: null,
    homeScoreFull: 28,
    awayScoreFull: 25,
    decidedBy: "REGULAR",
    winnerSide: "HOME",
    ...overrides,
  };
}

describe("nuliga-group-matches-parser", () => {
  it("normalisiert deutsche und österreichische Pokalrunden sauber", () => {
    expect(normalizeCupRound("1. Runde")).toEqual({
      roundName: "1. Runde",
      roundOrder: 20,
    });
    expect(normalizeCupRound("Achtelfinale")).toEqual({
      roundName: "Achtelfinale",
      roundOrder: 70,
    });
    expect(normalizeCupRound("VF")).toEqual({
      roundName: "Viertelfinale",
      roundOrder: 80,
    });
    expect(normalizeCupRound("Semifinale")).toEqual({
      roundName: "Halbfinale",
      roundOrder: 90,
    });
    expect(normalizeCupRound("Spiel um Platz 3")).toEqual({
      roundName: "Spiel um Platz 3",
      roundOrder: 95,
    });
    expect(normalizeCupRound("Finale")).toEqual({
      roundName: "Finale",
      roundOrder: 100,
    });
  });

  it("parst alle Paarungen, Runden-Header, Halbzeitstände, n.V., n.7m und Freilose", () => {
    const parsed = parseNuligaGroupMatchesHtml(SAMPLE_MULTI_ROUND_CUP_HTML, {
      groupName: "Regionspokal Herren",
    });

    expect(parsed).toHaveLength(5);

    expect(parsed[0]).toMatchObject({
      externalMatchId: "nr-101",
      roundName: "Viertelfinale",
      roundOrder: 80,
      venueName: "Sporthalle Nord",
      homeExternalTeamId: "111",
      awayExternalTeamId: "222",
      homeScoreFull: 28,
      awayScoreFull: 25,
      homeScoreHalf: 14,
      awayScoreHalf: 12,
      status: "FINISHED",
      decidedBy: "REGULAR",
      winnerSide: "HOME",
    });

    expect(parsed[1]).toMatchObject({
      externalMatchId: "nr-102",
      roundName: "Viertelfinale",
      homeScoreFull: 31,
      awayScoreFull: 30,
      homeScoreHalf: 13,
      awayScoreHalf: 13,
      status: "FINISHED",
      decidedBy: "PENALTIES",
      winnerSide: "HOME",
    });

    expect(parsed[2]).toMatchObject({
      externalMatchId: "nr-201",
      roundName: "Halbfinale",
      roundOrder: 90,
      homeScoreFull: 29,
      awayScoreFull: 27,
      status: "FINISHED",
      decidedBy: "OVERTIME",
      winnerSide: "HOME",
    });

    expect(parsed[3]).toMatchObject({
      externalMatchId: "nr-202",
      roundName: "Halbfinale",
      status: "BYE",
      decidedBy: "BYE",
      winnerSide: "HOME",
    });

    expect(parsed[4]).toMatchObject({
      externalMatchId: "nr-301",
      roundName: "Finale",
      roundOrder: 100,
      status: "SCHEDULED",
      homeScoreFull: null,
      awayScoreFull: null,
    });
  });

  it("erkennt K.O.-Turnierbäume defensiv (Final4 / VF->HF->F = true, unvollständige/freie Runden = false)", () => {
    const finalFourRounds: CupRoundDTO[] = [
      {
        roundKey: "90:halbfinale",
        roundName: "Halbfinale",
        roundOrder: 90,
        hasOwnMatch: true,
        matches: [makeMatch({ id: "hf1" }), makeMatch({ id: "hf2" })],
      },
      {
        roundKey: "95:platz3",
        roundName: "Spiel um Platz 3",
        roundOrder: 95,
        hasOwnMatch: false,
        matches: [makeMatch({ id: "p3", roundOrder: 95 })],
      },
      {
        roundKey: "100:finale",
        roundName: "Finale",
        roundOrder: 100,
        hasOwnMatch: true,
        matches: [makeMatch({ id: "f1", roundOrder: 100 })],
      },
    ];
    expect(canRenderKnockoutBracket(finalFourRounds)).toBe(true);

    // Einzelne Vorrunde / freie Auslosung mit nur 1 Runde → kein Baum
    expect(canRenderKnockoutBracket([finalFourRounds[0]])).toBe(false);

    // 16er-Runde (12 Partien) → zu groß / unregelmäßig → Rundenliste statt Baum
    const hugeRound: CupRoundDTO[] = [
      {
        roundKey: "60:r1",
        roundName: "Sechzehntelfinale",
        roundOrder: 60,
        hasOwnMatch: true,
        matches: Array.from({ length: 12 }, (_, idx) =>
          makeMatch({ id: `m-${idx}` })
        ),
      },
      {
        roundKey: "100:finale",
        roundName: "Finale",
        roundOrder: 100,
        hasOwnMatch: false,
        matches: [makeMatch({ id: "f1", roundOrder: 100 })],
      },
    ];
    expect(canRenderKnockoutBracket(hugeRound)).toBe(false);
  });

  it("leitet den Pokal-Status klar ab (Im Finale, Pokalsieger, Ausgeschieden)", () => {
    expect(
      deriveCupStatusSummary({
        rounds: [],
        hasGroupTable: false,
        ownMatches: [
          makeMatch({
            roundName: "Finale",
            roundOrder: 100,
            status: "SCHEDULED",
            isOwnMatch: true,
            isOwnHome: true,
            homeScoreFull: null,
            awayScoreFull: null,
            winnerSide: null,
          }),
        ],
      })
    ).toBe("Im Finale");

    expect(
      deriveCupStatusSummary({
        rounds: [],
        hasGroupTable: false,
        ownMatches: [
          makeMatch({
            roundName: "Finale",
            roundOrder: 100,
            status: "FINISHED",
            isOwnMatch: true,
            isOwnHome: true,
            winnerSide: "HOME",
          }),
        ],
      })
    ).toBe("Pokalsieger");

    expect(
      deriveCupStatusSummary({
        rounds: [],
        hasGroupTable: false,
        ownMatches: [
          makeMatch({
            roundName: "Achtelfinale",
            roundOrder: 70,
            status: "FINISHED",
            isOwnMatch: true,
            isOwnHome: false,
            winnerSide: "HOME",
          }),
        ],
      })
    ).toBe("Ausgeschieden (Achtelfinale)");
  });

  it("erlaubt Final4-Pokalgruppen im nuLiga-Multi-Verbands-Crawler", () => {
    expect(isImportableGroupName("Final4 Herren Pokal")).toBe(true);
    expect(isImportableGroupName("Final4 mJB")).toBe(true);
    expect(isImportableGroupName("Nachmeldungen 2026")).toBe(false);
  });
});
