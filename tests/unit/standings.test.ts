import { describe, expect, it, vi } from "vitest";
import { LeagueProviderRegistry } from "@/domain/adapters/league-data-provider";
import type {
  ClubTeamStandingsRecord,
  LeagueGroupStandingsTargetRecord,
  StandingsRepository,
  StoredLeagueGroupStandingRow,
  TeamStandingsContextRecord,
  UpsertLeagueGroupStandingRowInput,
} from "@/domain/adapters/standings-repository";
import type { ViewerContext } from "@/domain/policies/rbac";
import type {
  LeagueStandingsStatus,
  StandingsZoneConfig,
} from "@/domain/schemas/standings";
import { NuligaProviderAdapter } from "@/domain/services/nuliga-provider-adapter";
import {
  deriveNuligaGroupStandingsUrl,
  fetchNuligaGroupStandings,
  parseNuligaStandingsHtml,
} from "@/domain/services/nuliga-standings-parser";
import {
  computeHeadToHeadHint,
  findStandingRowForOpponent,
  formatClubStandingsClipboardSummary,
  StandingsService,
} from "@/domain/services/standings-service";

const SAMPLE_NULIGA_GROUP_PAGE_HTML = `
<html>
  <body>
    <table class="result-set" cellspacing="0" cellpadding="0">
      <tr>
        <th></th>
        <th>Rang</th>
        <th>Mannschaft</th>
        <th>Begegnungen</th>
        <th>S</th>
        <th>U</th>
        <th>N</th>
        <th>Tore</th>
        <th>+/-</th>
        <th>Punkte</th>
      </tr>
      <tr class="row-promotion">
        <td></td>
        <td>1</td>
        <td><a href="/cgi-bin/WebObjects/nuLigaHBDE.woa/wa/teamPortrait?teamtable=101&amp;championship=HVNB+26%2F27&amp;group=450001">TV Oberdorf</a></td>
        <td>10</td>
        <td>9</td>
        <td>0</td>
        <td>1</td>
        <td>310:250</td>
        <td>+60</td>
        <td>18:2</td>
      </tr>
      <tr>
        <td></td>
        <td>2</td>
        <td><a href="/cgi-bin/WebObjects/nuLigaHBDE.woa/wa/teamPortrait?teamtable=102&amp;championship=HVNB+26%2F27&amp;group=450001">TSV Musterdorf II</a></td>
        <td>10</td>
        <td>7</td>
        <td>1</td>
        <td>2</td>
        <td>285:260</td>
        <td>+25</td>
        <td>15:5</td>
      </tr>
      <tr>
        <td></td>
        <td>3</td>
        <td><a href="/cgi-bin/WebObjects/nuLigaHBDE.woa/wa/teamPortrait?teamtable=103&amp;championship=HVNB+26%2F27&amp;group=450001">HSG Beispiel</a></td>
        <td>10</td>
        <td>6</td>
        <td>0</td>
        <td>4</td>
        <td>270:266</td>
        <td>+4</td>
        <td>10:10</td>
      </tr>
      <tr>
        <td></td>
        <td>a.K.</td>
        <td><a href="/cgi-bin/WebObjects/nuLigaHBDE.woa/wa/teamPortrait?teamtable=104&amp;championship=HVNB+26%2F27&amp;group=450001">SG Jugend-Gast (a.K.)</a></td>
        <td>10</td>
        <td>5</td>
        <td>0</td>
        <td>5</td>
        <td>240:240</td>
        <td>0</td>
        <td>10:10</td>
      </tr>
      <tr>
        <td></td>
        <td></td>
        <td>VfL Altstadt (zurückgezogen)</td>
        <td>0</td>
        <td>0</td>
        <td>0</td>
        <td>0</td>
        <td>0:0</td>
        <td>0</td>
        <td>0:0</td>
      </tr>
    </table>
  </body>
</html>
`;

function createViewer(
  role: "CLUB_ADMIN" | "COACH" | "PLAYER" | "PARENT",
  opts?: { clubId?: string; teamId?: string }
): ViewerContext {
  const clubId = opts?.clubId ?? "club-1";
  const teamId = opts?.teamId ?? "team-1";
  return {
    userId: `user-${role.toLowerCase()}`,
    email: `${role.toLowerCase()}@example.com`,
    name: role,
    memberships: [
      {
        memberId: `member-${role.toLowerCase()}`,
        clubId,
        teamId,
        role,
        roles: [role],
        isClubAdmin: role === "CLUB_ADMIN",
      },
    ],
    linkedChildMemberIds: [],
    linkedChildTeamIds: role === "PARENT" ? [teamId] : [],
  };
}

class InMemoryStandingsRepository implements StandingsRepository {
  group: LeagueGroupStandingsTargetRecord = {
    id: "group-1",
    name: "Regionsoberliga Männer",
    seasonName: "2026/27",
    countryCode: "DE",
    federationCode: "HVNB",
    ageGroup: "ADULT",
    externalProvider: "NULIGA",
    externalGroupId: "450001",
    externalUrl:
      "https://hvnb-handball.liga.nu/cgi-bin/WebObjects/nuLigaHBDE.woa/wa/groupPage?championship=HVNB+26%2F27&group=450001",
    standingsStatus: "UNAVAILABLE",
    standingsSyncedAt: null,
    standingsError: null,
    teams: [
      {
        id: "gt-101",
        externalTeamId: "101",
        name: "TV Oberdorf",
        clubName: "TV Oberdorf",
        externalUrl: null,
      },
      {
        id: "gt-102",
        externalTeamId: "102",
        name: "TSV Musterdorf II",
        clubName: "TSV Musterdorf",
        externalUrl:
          "https://hvnb-handball.liga.nu/cgi-bin/WebObjects/nuLigaHBDE.woa/wa/teamPortrait?teamtable=102&championship=HVNB+26%2F27&group=450001",
      },
      {
        id: "gt-103",
        externalTeamId: "103",
        name: "HSG Beispiel",
        clubName: "HSG Beispiel",
        externalUrl: null,
      },
    ],
  };

  storedRows: StoredLeagueGroupStandingRow[] = [];
  teamContext: TeamStandingsContextRecord;
  clubTeams: ClubTeamStandingsRecord[] = [];

  constructor() {
    this.teamContext = {
      teamId: "team-1",
      clubId: "club-1",
      teamName: "2. Herren",
      seasonId: "season-1",
      seasonName: "2026/27",
      ageGroup: "ADULT",
      leagueName: "Regionsoberliga Männer",
      showStandings: true,
      standingsZoneConfig: null,
      leagueGroupTeam: {
        id: "gt-102",
        externalTeamId: "102",
        name: "TSV Musterdorf II",
        clubName: "TSV Musterdorf",
        externalUrl:
          "https://hvnb-handball.liga.nu/cgi-bin/WebObjects/nuLigaHBDE.woa/wa/teamPortrait?teamtable=102&championship=HVNB+26%2F27&group=450001",
        group: {
          id: "group-1",
          name: "Regionsoberliga Männer",
          seasonName: "2026/27",
          federationCode: "HVNB",
          externalProvider: "NULIGA",
          externalGroupId: "450001",
          externalUrl: this.group.externalUrl,
          standingsStatus: "UNAVAILABLE",
          standingsSyncedAt: null,
          standingsError: null,
        },
      },
      teamNameMatchHint: "TSV Musterdorf II",
      primarySourceStatus: "SUCCESS",
      primarySourceError: null,
      rows: [],
      matches: [],
    };
  }

  async findGroupForStandingsSync(
    leagueGroupId: string
  ): Promise<LeagueGroupStandingsTargetRecord | null> {
    return leagueGroupId === this.group.id ? this.group : null;
  }

  async replaceGroupStandings(input: {
    leagueGroupId: string;
    status: LeagueStandingsStatus;
    syncedAt: Date;
    rows: UpsertLeagueGroupStandingRowInput[];
  }): Promise<void> {
    this.group.standingsStatus = input.status;
    this.group.standingsSyncedAt = input.syncedAt;
    this.group.standingsError = null;
    this.storedRows = input.rows.map((r, idx) => ({
      id: `row-${idx + 1}`,
      leagueGroupId: input.leagueGroupId,
      leagueGroupTeamId: r.leagueGroupTeamId ?? null,
      position: r.position,
      rank: r.rank,
      rankLabel: r.rankLabel ?? null,
      status: r.status,
      externalTeamId: r.externalTeamId ?? null,
      teamName: r.teamName,
      externalUrl: r.externalUrl ?? null,
      played: r.played,
      wins: r.wins,
      draws: r.draws,
      losses: r.losses,
      goalsFor: r.goalsFor,
      goalsAgainst: r.goalsAgainst,
      goalDiff: r.goalDiff,
      plusPoints: r.plusPoints,
      minusPoints: r.minusPoints,
      pointAdjustmentNote: r.pointAdjustmentNote ?? null,
      zoneType: r.zoneType ?? null,
      updatedAt: input.syncedAt,
    }));

    if (this.teamContext.leagueGroupTeam?.group.id === input.leagueGroupId) {
      this.teamContext.leagueGroupTeam.group.standingsStatus = input.status;
      this.teamContext.leagueGroupTeam.group.standingsSyncedAt = input.syncedAt;
      this.teamContext.leagueGroupTeam.group.standingsError = null;
      this.teamContext.rows = this.storedRows;
    }
  }

  async recordGroupStandingsError(
    leagueGroupId: string,
    errorMessage: string
  ): Promise<void> {
    if (this.group.id === leagueGroupId) {
      this.group.standingsError = errorMessage;
    }
    if (this.teamContext.leagueGroupTeam?.group.id === leagueGroupId) {
      this.teamContext.leagueGroupTeam.group.standingsError = errorMessage;
    }
  }

  async findTeamStandingsContext(
    teamId: string
  ): Promise<TeamStandingsContextRecord | null> {
    return teamId === this.teamContext.teamId ? this.teamContext : null;
  }

  async updateTeamStandingsSettings(
    teamId: string,
    input: {
      showStandings?: boolean;
      standingsZoneConfig?: StandingsZoneConfig | null;
    }
  ): Promise<void> {
    if (teamId !== this.teamContext.teamId) return;
    if (input.showStandings !== undefined) {
      this.teamContext.showStandings = input.showStandings;
    }
    if (input.standingsZoneConfig !== undefined) {
      this.teamContext.standingsZoneConfig = input.standingsZoneConfig;
    }
  }

  async listClubTeamsWithStandings(): Promise<ClubTeamStandingsRecord[]> {
    return this.clubTeams;
  }
}

describe("nuLiga Tabellen-Parser (nuliga-standings-parser)", () => {
  it("parst offizielle Tabelle inkl. teamtable-IDs, Plus:Minus-Punkten, Punktabzug, a.K. und Rückzug", () => {
    const parsed = parseNuligaStandingsHtml(SAMPLE_NULIGA_GROUP_PAGE_HTML, {
      baseUrl:
        "https://hvnb-handball.liga.nu/cgi-bin/WebObjects/nuLigaHBDE.woa/wa/groupPage?championship=HVNB+26%2F27&group=450001",
    });

    expect(parsed.status).toBe("AVAILABLE");
    expect(parsed.rows).toHaveLength(5);

    expect(parsed.rows[0]).toMatchObject({
      position: 1,
      rank: 1,
      status: "ACTIVE",
      externalTeamId: "101",
      teamName: "TV Oberdorf",
      played: 10,
      wins: 9,
      draws: 0,
      losses: 1,
      goalsFor: 310,
      goalsAgainst: 250,
      goalDiff: 60,
      plusPoints: 18,
      minusPoints: 2,
      zoneType: "PROMOTION",
    });

    // HSG Beispiel hat 6 Siege (12 erwartet), aber offiziell 10:10 -> Punktabzug erkannt
    expect(parsed.rows[2]).toMatchObject({
      rank: 3,
      teamName: "HSG Beispiel",
      plusPoints: 10,
      minusPoints: 10,
      pointAdjustmentNote: "inkl. -2 Pkt. Abzug/Wertung",
    });

    // a.K.-Team ohne regulären Rang, bereinigter Name
    expect(parsed.rows[3]).toMatchObject({
      rank: null,
      rankLabel: "a.K.",
      status: "OUT_OF_COMPETITION",
      teamName: "SG Jugend-Gast",
      zoneType: null,
    });

    // Zurückgezogenes Team
    expect(parsed.rows[4]).toMatchObject({
      rank: null,
      rankLabel: "zg.",
      status: "WITHDRAWN",
      teamName: "VfL Altstadt",
    });
  });

  it("erkennt Kinderhandball-Staffeln ohne Wertungstabelle und Pokalwettbewerbe ohne Fehler", () => {
    const youthHtml =
      "<html><body><p>Für diese Mini-Turnier / Spielfest-Staffel wird keine Tabelle geführt.</p></body></html>";
    const youth = parseNuligaStandingsHtml(youthHtml, {
      groupName: "Minis Spielfest Gruppe A",
      isYouthNoTableGroup: true,
    });
    expect(youth.status).toBe("NOT_APPLICABLE_YOUTH");
    expect(youth.rows).toHaveLength(0);

    const cup = parseNuligaStandingsHtml("<html><body></body></html>", {
      groupName: "Kreispokal Männer 2026/27",
    });
    expect(cup.status).toBe("UNSUPPORTED_COMPETITION");
  });

  it("leitet kanonische groupPage-URL aus einer teamPortrait-URL ab", () => {
    const derived = deriveNuligaGroupStandingsUrl(
      "https://bhv-handball.liga.nu/cgi-bin/WebObjects/nuLigaHBDE.woa/wa/teamPortrait?teamtable=9002&championship=BHV+26%2F27&group=7001"
    );
    expect(derived).toBe(
      "https://bhv-handball.liga.nu/cgi-bin/WebObjects/nuLigaHBDE.woa/wa/groupPage?championship=BHV+26%2F27&group=7001"
    );
    expect(deriveNuligaGroupStandingsUrl("https://evil.example.com/groupPage")).toBeNull();
  });

  it("heilt veraltete HTTP-404-Staffel-URLs automatisch über clubSearch -> clubTeams -> Live-groupPage", async () => {
    const fetchText = vi.fn(async (url: string) => {
      if (url.includes("group=427189")) {
        throw new Error("Abruf der Liga-Quelle fehlgeschlagen (HTTP 404).");
      }
      if (url.includes("clubSearch")) {
        return `<a href="/cgi-bin/WebObjects/nuLigaHBDE.woa/wa/clubInfoDisplay?club=55123">TuS Jahn Hollenstedt</a>`;
      }
      if (url.includes("clubTeams?club=55123")) {
        return `
          <table>
            <tr>
              <td>männliche Jugend D</td>
              <td><a href="/cgi-bin/WebObjects/nuLigaHBDE.woa/wa/groupPage?championship=HRLS+25%2F26&group=999111">Regionsoberliga männliche Jugend D Nord</a></td>
            </tr>
            <tr>
              <td>weibliche Jugend D</td>
              <td><a href="/cgi-bin/WebObjects/nuLigaHBDE.woa/wa/groupPage?championship=HRLS+25%2F26&group=999222">Regionsoberliga weibliche Jugend D</a></td>
            </tr>
          </table>
        `;
      }
      if (url.includes("group=999111")) {
        return SAMPLE_NULIGA_GROUP_PAGE_HTML;
      }
      throw new Error(`Unexpected URL: ${url}`);
    });

    const result = await fetchNuligaGroupStandings(fetchText, {
      groupUrl:
        "https://hvnb-handball.liga.nu/cgi-bin/WebObjects/nuLigaHBDE.woa/wa/groupPage?championship=HRLU+26%2F27&group=427189",
      groupName: "Regionsoberliga männliche Jugend D Nord",
      federationCode: "HVNB",
      ageGroup: "YOUTH_D",
      gender: "MALE",
      clubNames: ["TuS Jahn Hollenstedt"],
    });

    expect(result.status).toBe("AVAILABLE");
    expect(result.rows.length).toBeGreaterThan(0);
    expect(result.sourceUrl).toContain("championship=HRLS+25%2F26&group=999111");
  });
});

describe("StandingsService & Experten-Anforderungen", () => {
  it("synchronisiert Tabelle über NuligaProviderAdapter, matcht eigenes Team, nächsten Gegner, Tor-Schnitt und staleness", async () => {
    const repo = new InMemoryStandingsRepository();
    const fetchText = vi.fn(async () => SAMPLE_NULIGA_GROUP_PAGE_HTML);
    const registry = new LeagueProviderRegistry();
    registry.register(new NuligaProviderAdapter(fetchText));
    const service = new StandingsService(repo, registry);

    const nowMs = new Date("2026-12-07T18:00:00Z").getTime();
    await service.syncGroupStandings("group-1", {
      now: new Date(nowMs - 60_000),
    });
    repo.teamContext.matches = [
      {
        eventId: "ev-past",
        startAt: new Date("2026-11-15T16:00:00Z"),
        isCancelled: false,
        opponentName: "HSG Beispiel",
        isHome: true,
        homeScoreFull: 24,
        awayScoreFull: 27,
        // Ergebnis wurde nach dem Tabellen-Sync lokal aktualisiert -> staleHint erwartet
        scoreUpdatedAt: new Date(nowMs + 60_000),
      },
      {
        eventId: "ev-next",
        startAt: new Date("2026-12-12T17:00:00Z"),
        isCancelled: false,
        opponentName: "HSG Beispiel",
        isHome: false,
        homeScoreFull: null,
        awayScoreFull: null,
        scoreUpdatedAt: null,
      },
    ];

    const overview = await service.getTeamStandings(
      createViewer("PLAYER"),
      "team-1",
      nowMs
    );

    expect(overview.availability).toBe("AVAILABLE");
    expect(overview.activeTeamCount).toBe(3); // ohne a.K. & zg.
    expect(overview.ownStanding?.teamName).toBe("TSV Musterdorf II");
    expect(overview.ownStanding?.rank).toBe(2);
    expect(overview.ownStanding?.avgGoalsFor).toBe(28.5);
    expect(overview.nextOpponentStanding?.teamName).toBe("HSG Beispiel");
    expect(overview.nextOpponentStanding?.directMatches).toHaveLength(2);
    expect(overview.hasOutOfCompetitionTeams).toBe(true);
    expect(overview.hasWithdrawnTeams).toBe(true);
    expect(overview.hasPointAdjustments).toBe(true);
    expect(overview.staleHint?.hasNewerLocalResult).toBe(true);
    expect(overview.staleHint?.latestLocalMatchScore).toBe("24:27");

    // Opponent lookup & Direkter-Vergleich-Hinweis
    const oppRow = findStandingRowForOpponent(overview.rows, "HSG Beispiel");
    expect(oppRow?.rank).toBe(3);
    const h2h = computeHeadToHeadHint(oppRow!.directMatches);
    expect(h2h).toContain("24:27 verloren");
    expect(h2h).toContain("+4 Toren");
  });

  it("blendet Tabelle für Spieler/Eltern bei showStandings=false aus, erlaubt aber Staff weiterhin Konfiguration", async () => {
    const repo = new InMemoryStandingsRepository();
    const registry = new LeagueProviderRegistry();
    registry.register(
      new NuligaProviderAdapter(async () => SAMPLE_NULIGA_GROUP_PAGE_HTML)
    );
    const service = new StandingsService(repo, registry);
    await service.syncGroupStandings("group-1");

    // Spieler darf Settings nicht ändern
    await expect(
      service.updateTeamStandingsSettings(createViewer("PLAYER"), "team-1", {
        showStandings: false,
      })
    ).rejects.toMatchObject({ code: "FORBIDDEN" });

    // Trainer blendet Tabelle aus und setzt Zonen
    const updated = await service.updateTeamStandingsSettings(
      createViewer("COACH"),
      "team-1",
      {
        showStandings: false,
        zoneConfig: {
          promotionRanks: [1],
          relegationPlayoffRanks: [2],
          relegationRanks: [3],
        },
      }
    );
    expect(updated.showStandings).toBe(false);
    expect(updated.rows).toHaveLength(5);
    expect(updated.rows[1].zoneType).toBe("PLAYOFF");
    expect(updated.rows[3].zoneType).toBeNull(); // a.K. erhält niemals eine Zone

    // Eltern sehen bei showStandings=false keine Zeilen (Kinderhandball-Schutz)
    const parentView = await service.getTeamStandings(
      createViewer("PARENT"),
      "team-1"
    );
    expect(parentView.availability).toBe("HIDDEN_BY_TEAM");
    expect(parentView.rows).toHaveLength(0);
  });

  it("schützt manuellen Refresh per Cooldown-Rate-Limit und RBAC", async () => {
    const repo = new InMemoryStandingsRepository();
    const fetchText = vi.fn(async () => SAMPLE_NULIGA_GROUP_PAGE_HTML);
    const registry = new LeagueProviderRegistry();
    registry.register(new NuligaProviderAdapter(fetchText));
    const service = new StandingsService(repo, registry);

    await expect(
      service.refreshTeamStandings(createViewer("PLAYER"), "team-1")
    ).rejects.toMatchObject({ code: "FORBIDDEN" });

    const t0 = new Date("2026-12-07T18:00:00Z").getTime();
    await service.refreshTeamStandings(createViewer("COACH"), "team-1", t0);
    expect(fetchText).toHaveBeenCalledTimes(1);

    // 1 Minute später -> Cooldown greift
    await expect(
      service.refreshTeamStandings(
        createViewer("COACH"),
        "team-1",
        t0 + 60_000
      )
    ).rejects.toMatchObject({ code: "VALIDATION_ERROR" });

    // Nach 6 Minuten -> erlaubt
    await service.refreshTeamStandings(
      createViewer("COACH"),
      "team-1",
      t0 + 6 * 60_000
    );
    expect(fetchText).toHaveBeenCalledTimes(2);
  });

  it("erstellt den vereinsweiten Tabellen-Überblick für CLUB_ADMIN inkl. Klartext-Export", async () => {
    const repo = new InMemoryStandingsRepository();
    const registry = new LeagueProviderRegistry();
    registry.register(
      new NuligaProviderAdapter(async () => SAMPLE_NULIGA_GROUP_PAGE_HTML)
    );
    const service = new StandingsService(repo, registry);
    await service.syncGroupStandings("group-1");

    repo.clubTeams = [
      {
        teamId: "team-1",
        teamName: "2. Herren",
        seasonId: "season-1",
        seasonName: "2026/27",
        ageGroup: "ADULT",
        leagueName: "Regionsoberliga Männer",
        showStandings: true,
        teamNameMatchHint: "TSV Musterdorf II",
        primarySourceStatus: "SUCCESS",
        primarySourceError: null,
        leagueGroupTeam: {
          id: "gt-102",
          externalTeamId: "102",
          name: "TSV Musterdorf II",
          group: {
            id: "group-1",
            name: "Regionsoberliga Männer",
            externalUrl: repo.group.externalUrl,
            standingsStatus: "AVAILABLE",
            standingsSyncedAt: new Date("2026-12-07T17:30:00Z"),
            standingsError: null,
            standings: repo.storedRows,
          },
        },
      },
      {
        teamId: "team-minis",
        teamName: "Minis",
        seasonId: "season-1",
        seasonName: "2026/27",
        ageGroup: "YOUTH_F_MINI",
        leagueName: null,
        showStandings: true,
        teamNameMatchHint: null,
        primarySourceStatus: null,
        primarySourceError: null,
        leagueGroupTeam: null,
      },
      {
        teamId: "team-unlinked",
        teamName: "1. Damen",
        seasonId: "season-1",
        seasonName: "2026/27",
        ageGroup: "ADULT",
        leagueName: null,
        showStandings: true,
        teamNameMatchHint: null,
        primarySourceStatus: null,
        primarySourceError: null,
        leagueGroupTeam: null,
      },
    ];

    // Trainer ohne CLUB_ADMIN wird abgewiesen
    await expect(
      service.getClubStandings(createViewer("COACH"), "club-1")
    ).rejects.toMatchObject({ code: "FORBIDDEN" });

    const overview = await service.getClubStandings(
      createViewer("CLUB_ADMIN"),
      "club-1",
      new Date("2026-12-07T18:00:00Z").getTime()
    );

    expect(overview.withStandingsCount).toBe(1);
    expect(overview.youthWithoutTableCount).toBe(1);
    expect(overview.withoutLeagueLinkCount).toBe(1);

    const summaryText = formatClubStandingsClipboardSummary(
      "TSV Musterdorf",
      overview.teams
    );
    expect(summaryText).toContain("Tabellenstand · TSV Musterdorf");
    expect(summaryText).toContain(
      "2. Herren (Regionsoberliga Männer): Platz 2/3 · 15:5 Pkt. (+25 · 10 Sp.)"
    );
  });

  it("liefert Pokalrunden-Übersicht inkl. K.O.-Baum und entkoppelt showStandings=false vom Pokal", async () => {
    const repo = new InMemoryStandingsRepository();
    repo.teamContext.showStandings = false;
    repo.group.name = "Regionspokal Herren";
    repo.group.standingsStatus = "UNSUPPORTED_COMPETITION";
    repo.group.standingsSyncedAt = new Date("2026-12-07T17:00:00Z");

    const origFind = repo.findTeamStandingsContext.bind(repo);
    repo.findTeamStandingsContext = async (teamId: string) => {
      const ctx = await origFind(teamId);
      if (!ctx) return null;
      return {
        ...ctx,
        activeCompetitionId: "cup-link-1",
        competitions: [
          {
            id: "cup-link-1",
            teamId: "team-1",
            leagueGroupTeamId: "gt-102",
            leagueGroupId: "group-1",
            groupName: "Regionspokal Herren",
            regionName: "Hannover",
            federationCode: "HVNB",
            seasonName: "2026/27",
            officialTeamName: "TSV Musterdorf II",
            role: "PRIMARY",
            status: "ACTIVE",
            phaseType: "CUP",
            competitionKind: "CUP_KO",
            origin: "AUTO_DISCOVERY",
            isManualPrimary: false,
            hasTable: false,
            standingsStatus: "UNSUPPORTED_COMPETITION",
            matchConfidence: 100,
            firstMatchAt: null,
            lastMatchAt: null,
            linkedAt: "2026-10-01T10:00:00.000Z",
            promotedAt: null,
            archivedAt: null,
            acknowledgedByStaffAt: null,
          },
        ],
        groupMatches: [
          {
            id: "gm-1",
            leagueGroupId: "group-1",
            externalMatchId: "nr-1",
            matchNumber: "1",
            roundName: "Halbfinale",
            roundOrder: 90,
            bracketSlot: 1,
            startsAt: new Date("2027-03-01T16:00:00Z"),
            timeTbd: false,
            venueName: "Sporthalle Mitte",
            homeGroupTeamId: "gt-102",
            awayGroupTeamId: null,
            homeTeamName: "TSV Musterdorf II",
            awayTeamName: "SG Nord",
            status: "FINISHED",
            homeScoreHalf: 14,
            awayScoreHalf: 12,
            homeScoreFull: 29,
            awayScoreFull: 27,
            decidedBy: "OVERTIME",
            winnerSide: "HOME",
            updatedAt: new Date("2027-03-01T19:00:00Z"),
          },
          {
            id: "gm-2",
            leagueGroupId: "group-1",
            externalMatchId: "nr-2",
            matchNumber: "2",
            roundName: "Halbfinale",
            roundOrder: 90,
            bracketSlot: 2,
            startsAt: new Date("2027-03-01T18:00:00Z"),
            timeTbd: false,
            venueName: "Sporthalle Mitte",
            homeGroupTeamId: null,
            awayGroupTeamId: null,
            homeTeamName: "TV Süd",
            awayTeamName: "HSG West",
            status: "FINISHED",
            homeScoreHalf: 11,
            awayScoreHalf: 11,
            homeScoreFull: 25,
            awayScoreFull: 24,
            decidedBy: "PENALTIES",
            winnerSide: "HOME",
            updatedAt: new Date("2027-03-01T20:00:00Z"),
          },
          {
            id: "gm-3",
            leagueGroupId: "group-1",
            externalMatchId: "nr-3",
            matchNumber: "3",
            roundName: "Finale",
            roundOrder: 100,
            bracketSlot: 1,
            startsAt: new Date("2027-03-02T17:00:00Z"),
            timeTbd: false,
            venueName: "Sporthalle Mitte",
            homeGroupTeamId: "gt-102",
            awayGroupTeamId: null,
            homeTeamName: "TSV Musterdorf II",
            awayTeamName: "TV Süd",
            status: "SCHEDULED",
            homeScoreHalf: null,
            awayScoreHalf: null,
            homeScoreFull: null,
            awayScoreFull: null,
            decidedBy: "REGULAR",
            winnerSide: null,
            updatedAt: new Date("2027-03-01T20:30:00Z"),
          },
        ],
      };
    };

    const registry = new LeagueProviderRegistry();
    const service = new StandingsService(repo, registry);

    // Auch für PLAYER mit showStandings=false bleiben Pokalrunden & K.O.-Baum sichtbar!
    const playerView = await service.getTeamStandings(
      createViewer("PLAYER"),
      "team-1"
    );
    expect(playerView.availability).toBe("HIDDEN_BY_TEAM");
    expect(playerView.rows).toHaveLength(0);
    expect(playerView.cupOverview).not.toBeNull();
    expect(playerView.cupOverview?.canRenderBracket).toBe(true);
    expect(playerView.cupOverview?.statusSummary).toBe("Im Finale");
    expect(playerView.cupOverview?.rounds).toHaveLength(2);
    expect(playerView.cupOverview?.ownMatches).toHaveLength(2);
    expect(playerView.cupOverview?.isOwnMatchesOnly).toBe(false);
  });

  it("trennt beim Wettbewerbswechsel (Regionsoberliga vs. archivierte Vorrunde) Tabellenzeilen, Spiele und Nächsten Gegner strikt", async () => {
    const repo = new InMemoryStandingsRepository();
    const nowMs = new Date("2026-12-08T11:00:00Z").getTime();

    const competitions = [
      {
        id: "comp-rol",
        teamId: "team-1",
        leagueGroupTeamId: "gt-rol-own",
        leagueGroupId: "group-rol",
        groupName: "Regionsoberliga MJD Nord",
        regionName: "HR Lüneburg-Stade",
        federationCode: "HVNB",
        seasonName: "2026/27",
        officialTeamName: "TuS Jahn Hollenstedt",
        role: "PRIMARY" as const,
        status: "ACTIVE" as const,
        phaseType: "REGULAR" as const,
        competitionKind: "LEAGUE" as const,
        origin: "AUTO_TRANSITION" as const,
        isManualPrimary: false,
        hasTable: true,
        standingsStatus: "AVAILABLE" as const,
        matchConfidence: 100,
        firstMatchAt: "2026-11-01T10:00:00.000Z",
        lastMatchAt: "2027-04-18T10:00:00.000Z",
        linkedAt: "2026-10-25T10:00:00.000Z",
        promotedAt: null,
        archivedAt: null,
        acknowledgedByStaffAt: "2026-10-25T10:00:00.000Z",
      },
      {
        id: "comp-vr",
        teamId: "team-1",
        leagueGroupTeamId: "gt-vr-own",
        leagueGroupId: "group-vr",
        groupName: "Vorrunde MJD Gruppe 7",
        regionName: "HR Lüneburg-Stade",
        federationCode: "HVNB",
        seasonName: "2026/27",
        officialTeamName: "TuS Jahn Hollenstedt",
        role: "ARCHIVED" as const,
        status: "ARCHIVED" as const,
        phaseType: "PRELIMINARY" as const,
        competitionKind: "LEAGUE" as const,
        origin: "ONBOARDING" as const,
        isManualPrimary: false,
        hasTable: true,
        standingsStatus: "AVAILABLE" as const,
        matchConfidence: 100,
        firstMatchAt: "2026-09-06T10:00:00.000Z",
        lastMatchAt: "2026-10-18T10:00:00.000Z",
        linkedAt: "2026-08-20T10:00:00.000Z",
        promotedAt: null,
        archivedAt: "2026-10-25T10:00:00.000Z",
        acknowledgedByStaffAt: "2026-08-20T10:00:00.000Z",
      },
    ];

    const sharedMatches = [
      // 2 strikte ROL-Spiele + 1 unzugeordnete Seed-Dublette am selben Tag + 1 künftiges ROL-Spiel
      {
        eventId: "ev-rol-1",
        leagueGroupId: "group-rol",
        startAt: new Date("2026-11-15T10:00:00Z"),
        isCancelled: false,
        opponentName: "SG Luhdorf/Scharmbeck",
        isHome: true,
        homeScoreFull: 22,
        awayScoreFull: 26,
        scoreUpdatedAt: new Date("2026-11-15T12:00:00Z"),
      },
      {
        eventId: "ev-seed-dup",
        leagueGroupId: null,
        startAt: new Date("2026-11-15T10:00:00Z"),
        isCancelled: false,
        opponentName: "SG Luhdorf/Scharmbeck",
        isHome: true,
        homeScoreFull: 22,
        awayScoreFull: 26,
        scoreUpdatedAt: new Date("2026-11-15T12:00:00Z"),
      },
      {
        eventId: "ev-rol-next",
        leagueGroupId: "group-rol",
        startAt: new Date("2026-12-13T09:00:00Z"),
        isCancelled: false,
        opponentName: "JSG Fredenbeck/Stade/Harsefeld (S)",
        isHome: true,
        homeScoreFull: null,
        awayScoreFull: null,
        scoreUpdatedAt: null,
      },
    ];

    repo.findTeamStandingsContext = async (
      _teamId: string,
      options?: { competitionId?: string | null }
    ): Promise<TeamStandingsContextRecord | null> => {
      const isVr = options?.competitionId === "comp-vr";
      if (isVr) {
        return {
          ...repo.teamContext,
          teamName: "männliche D-Jugend",
          activeCompetitionId: "comp-vr",
          competitions,
          leagueGroupTeam: {
            id: "gt-vr-own",
            externalTeamId: "9001",
            name: "TuS Jahn Hollenstedt",
            clubName: "TuS Jahn Hollenstedt",
            externalUrl: null,
            group: {
              id: "group-vr",
              name: "Vorrunde MJD Gruppe 7",
              seasonName: "2026/27",
              federationCode: "HVNB",
              externalProvider: "HVNB_NULIGA",
              externalGroupId: "468800",
              externalUrl:
                "https://hvnb-handball.liga.nu/cgi-bin/WebObjects/nuLigaHBDE.woa/wa/groupPage?championship=HRLS+26%2F27&group=468800",
              standingsStatus: "AVAILABLE",
              standingsSyncedAt: new Date("2026-10-19T08:00:00Z"),
              standingsError: null,
            },
          },
          rows: [
            {
              id: "vr-r1",
              leagueGroupId: "group-vr",
              leagueGroupTeamId: "gt-vr-opp",
              position: 1,
              rank: 1,
              rankLabel: "1",
              status: "ACTIVE",
              externalTeamId: "9002",
              teamName: "MTV Tostedt",
              externalUrl: null,
              played: 6,
              wins: 6,
              draws: 0,
              losses: 0,
              goalsFor: 150,
              goalsAgainst: 80,
              goalDiff: 70,
              plusPoints: 12,
              minusPoints: 0,
              pointAdjustmentNote: null,
              zoneType: null,
              updatedAt: new Date("2026-10-19T08:00:00Z"),
            },
            {
              id: "vr-r2",
              leagueGroupId: "group-vr",
              leagueGroupTeamId: "gt-vr-own",
              position: 2,
              rank: 2,
              rankLabel: "2",
              status: "ACTIVE",
              externalTeamId: "9001",
              teamName: "TuS Jahn Hollenstedt",
              externalUrl: null,
              played: 6,
              wins: 5,
              draws: 0,
              losses: 1,
              goalsFor: 140,
              goalsAgainst: 90,
              goalDiff: 50,
              plusPoints: 10,
              minusPoints: 2,
              pointAdjustmentNote: null,
              zoneType: null,
              updatedAt: new Date("2026-10-19T08:00:00Z"),
            },
          ],
          matches: sharedMatches,
        };
      }

      return {
        ...repo.teamContext,
        teamName: "männliche D-Jugend",
        activeCompetitionId: "comp-rol",
        competitions,
        leagueGroupTeam: {
          id: "gt-rol-own",
          externalTeamId: "1762852",
          name: "TuS Jahn Hollenstedt",
          clubName: "TuS Jahn Hollenstedt",
          externalUrl: null,
          group: {
            id: "group-rol",
            name: "Regionsoberliga MJD Nord",
            seasonName: "2026/27",
            federationCode: "HVNB",
            externalProvider: "HVNB_NULIGA",
            externalGroupId: "468881",
            externalUrl:
              "https://hvnb-handball.liga.nu/cgi-bin/WebObjects/nuLigaHBDE.woa/wa/groupPage?championship=HRLS+26%2F27&group=468881",
            standingsStatus: "AVAILABLE",
            standingsSyncedAt: new Date("2026-12-08T11:00:00Z"),
            standingsError: null,
          },
        },
        rows: [
          {
            id: "rol-r1",
            leagueGroupId: "group-rol",
            leagueGroupTeamId: "gt-rol-opp1",
            position: 1,
            rank: 1,
            rankLabel: "1",
            status: "ACTIVE",
            externalTeamId: "1762854",
            teamName: "JSG Fredenbeck/Stade/Harsefeld (S)",
            externalUrl: null,
            played: 4,
            wins: 4,
            draws: 0,
            losses: 0,
            goalsFor: 156,
            goalsAgainst: 52,
            goalDiff: 104,
            plusPoints: 8,
            minusPoints: 0,
            pointAdjustmentNote: null,
            zoneType: null,
            updatedAt: new Date("2026-12-08T11:00:00Z"),
          },
          {
            id: "rol-r2",
            leagueGroupId: "group-rol",
            leagueGroupTeamId: "gt-rol-own",
            position: 2,
            rank: 4,
            rankLabel: "4",
            status: "ACTIVE",
            externalTeamId: "1762852",
            teamName: "TuS Jahn Hollenstedt",
            externalUrl: null,
            played: 4,
            wins: 2,
            draws: 0,
            losses: 2,
            goalsFor: 107,
            goalsAgainst: 98,
            goalDiff: 9,
            plusPoints: 4,
            minusPoints: 4,
            pointAdjustmentNote: null,
            zoneType: null,
            updatedAt: new Date("2026-12-08T11:00:00Z"),
          },
        ],
        matches: sharedMatches,
      };
    };

    const service = new StandingsService(repo, new LeagueProviderRegistry());
    const coach = createViewer("COACH");

    const rol = await service.getTeamStandings(coach, "team-1", {
      competitionId: "comp-rol",
      nowMs,
    });
    expect(rol.activeCompetitionId).toBe("comp-rol");
    expect(rol.group?.name).toBe("Regionsoberliga MJD Nord");
    expect(rol.ownStanding?.plusPoints).toBe(4);
    expect(rol.nextOpponentStanding?.teamName).toBe(
      "JSG Fredenbeck/Stade/Harsefeld (S)"
    );
    // Dublette ev-seed-dup darf nicht doppelt gezählt werden (nur 2 Spiele lokal, max(2, 4) = 4)
    expect(rol.ownCompetitionMatches).toHaveLength(2);

    const vr = await service.getTeamStandings(coach, "team-1", {
      competitionId: "comp-vr",
      nowMs,
    });
    expect(vr.activeCompetitionId).toBe("comp-vr");
    expect(vr.activeCompetitionStatus).toBe("ARCHIVED");
    expect(vr.group?.name).toBe("Vorrunde MJD Gruppe 7");
    expect(vr.ownStanding?.rank).toBe(2);
    expect(vr.ownStanding?.plusPoints).toBe(10);
    // Keine Spiele und kein Nächster Gegner aus der Regionsoberliga dürfen in die archivierte Vorrunde leaken!
    expect(vr.ownCompetitionMatches).toHaveLength(0);
    expect(vr.nextOpponentStanding).toBeNull();
    expect(vr.staleHint).toBeNull();
    expect(vr.totalScheduledMatches).toBeNull();
  });

  it("zeigt keinen Fehlalarm-staleHint, wenn 4 lokale Spiele exakt mit den 4 Tabellenspielen übereinstimmen oder nur MatchDetails-Metadaten aktualisiert wurden", async () => {
    const repo = new InMemoryStandingsRepository();
    const syncedAt = new Date("2026-12-08T11:00:00Z");
    const laterMetadataUpdate = new Date("2026-12-08T12:30:00Z");

    repo.teamContext = {
      ...repo.teamContext,
      teamName: "männliche D-Jugend",
      teamNameMatchHint: "TuS Jahn Hollenstedt",
      leagueGroupTeam: {
        id: "gt-own",
        externalTeamId: "1762852",
        name: "TuS Jahn Hollenstedt",
        clubName: "TuS Jahn Hollenstedt",
        externalUrl: null,
        group: {
          id: "group-rol",
          name: "Regionsoberliga MJD Nord",
          seasonName: "2026/27",
          federationCode: "HVNB",
          externalProvider: "HVNB_NULIGA",
          externalGroupId: "468881",
          externalUrl:
            "https://hvnb-handball.liga.nu/cgi-bin/WebObjects/nuLigaHBDE.woa/wa/groupPage?championship=HRLS+26%2F27&group=468881",
          standingsStatus: "AVAILABLE",
          standingsSyncedAt: syncedAt,
          standingsError: null,
        },
      },
      rows: [
        {
          id: "r-own",
          leagueGroupId: "group-rol",
          leagueGroupTeamId: "gt-own",
          position: 4,
          rank: 4,
          rankLabel: "4",
          status: "ACTIVE",
          externalTeamId: "1762852",
          teamName: "TuS Jahn Hollenstedt",
          externalUrl: null,
          played: 4,
          wins: 2,
          draws: 0,
          losses: 2,
          goalsFor: 107,
          goalsAgainst: 98,
          goalDiff: 9,
          plusPoints: 4,
          minusPoints: 4,
          pointAdjustmentNote: null,
          zoneType: null,
          updatedAt: syncedAt,
        },
      ],
      matches: [
        {
          eventId: "m1",
          leagueGroupId: "group-rol",
          startAt: new Date("2026-11-01T10:00:00Z"),
          isCancelled: false,
          opponentName: "SG Luhdorf/Scharmbeck",
          isHome: true,
          homeScoreFull: 22,
          awayScoreFull: 26,
          scoreUpdatedAt: laterMetadataUpdate,
          scoreManuallyEdited: false,
          hasOfficialScore: true,
        },
        {
          eventId: "m2",
          leagueGroupId: "group-rol",
          startAt: new Date("2026-11-08T10:00:00Z"),
          isCancelled: false,
          opponentName: "TSV Bremervörde",
          isHome: false,
          homeScoreFull: 29,
          awayScoreFull: 31,
          scoreUpdatedAt: laterMetadataUpdate,
          scoreManuallyEdited: false,
          hasOfficialScore: true,
        },
        {
          eventId: "m3",
          leagueGroupId: "group-rol",
          startAt: new Date("2026-11-15T10:00:00Z"),
          isCancelled: false,
          opponentName: "mJSG Buxtehude/ Beckdorf (Bux)",
          isHome: false,
          homeScoreFull: 26,
          awayScoreFull: 31,
          scoreUpdatedAt: laterMetadataUpdate,
          scoreManuallyEdited: false,
          hasOfficialScore: true,
        },
        {
          eventId: "m4",
          leagueGroupId: "group-rol",
          startAt: new Date("2026-11-22T10:00:00Z"),
          isCancelled: false,
          opponentName: "HL Buchholz 08 - Rosengarten gem.",
          isHome: false,
          homeScoreFull: 17,
          awayScoreFull: 23,
          // matchDetails.updatedAt nach Tabellen-Sync (z. B. Seed/Deploy/Kader-Änderung)
          scoreUpdatedAt: laterMetadataUpdate,
          scoreManuallyEdited: false,
          hasOfficialScore: true,
        },
      ],
    };

    const service = new StandingsService(repo, new LeagueProviderRegistry());
    const coach = createViewer("COACH");

    // 1. 4 lokale Spiele = 4 Tabellenspiele, 107:98 Tore identisch -> kein Hinweis
    const exactMatch = await service.getTeamStandings(coach, "team-1");
    expect(exactMatch.staleHint).toBeNull();

    // 2. Auch bei unvollständiger lokaler Historie: offizielles, nicht manuell bearbeitetes Spiel -> kein Hinweis
    repo.teamContext.matches = [repo.teamContext.matches[3]];
    const partialOfficial = await service.getTeamStandings(coach, "team-1");
    expect(partialOfficial.staleHint).toBeNull();

    // 3. Echtes 5. Spiel lokal beendet, Tabelle hat erst 4 -> Hinweis erscheint korrekt!
    repo.teamContext.matches = [
      ...Array.from({ length: 4 }, (_, i) => ({
        eventId: `done-${i}`,
        leagueGroupId: "group-rol",
        startAt: new Date(`2026-11-0${i + 1}T10:00:00Z`),
        isCancelled: false,
        opponentName: `Gegner ${i}`,
        isHome: true,
        homeScoreFull: 25,
        awayScoreFull: 20,
        scoreUpdatedAt: syncedAt,
        scoreManuallyEdited: false,
        hasOfficialScore: true,
      })),
      {
        eventId: "done-5",
        leagueGroupId: "group-rol",
        startAt: new Date("2026-12-13T09:00:00Z"),
        isCancelled: false,
        opponentName: "JSG Fredenbeck/Stade/Harsefeld (S)",
        isHome: true,
        homeScoreFull: 28,
        awayScoreFull: 27,
        scoreUpdatedAt: laterMetadataUpdate,
        scoreManuallyEdited: true,
        hasOfficialScore: false,
      },
    ];
    const fifthGame = await service.getTeamStandings(coach, "team-1");
    expect(fifthGame.staleHint?.hasNewerLocalResult).toBe(true);
    expect(fifthGame.staleHint?.latestLocalMatchScore).toBe("28:27");
  });
});
