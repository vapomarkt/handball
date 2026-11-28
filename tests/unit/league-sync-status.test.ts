import { describe, expect, it } from "vitest";
import type { LeagueImportSourceDTO } from "@/domain/schemas/league";
import {
  formatSyncIntervalLabel,
  isSourceSyncable,
  resolveLeagueSyncStatus,
} from "@/domain/services/league-sync-status";

function makeSource(
  overrides: Partial<LeagueImportSourceDTO> = {}
): LeagueImportSourceDTO {
  return {
    id: "src-1",
    clubId: "club-1",
    teamId: "team-1",
    leagueGroupTeamId: null,
    provider: "HVNB_NULIGA",
    name: "Regionsoberliga MJD Nord (HVNB)",
    sourceUrl: "https://hvnb-handball.liga.nu/cgi-bin/WebObjects/nuLigaHBDE.woa/wa/teamCalendar?team=123",
    teamNameMatch: "TuS Jahn Hollenstedt",
    providerConfig: { federationCode: "HVNB" },
    isEnabled: true,
    syncIntervalMinutes: 60,
    lastSyncedAt: "2026-11-28T09:15:00.000Z",
    lastSyncStatus: "SUCCESS",
    lastSyncError: null,
    consecutiveErrors: 0,
    createdAt: "2026-10-01T10:00:00.000Z",
    ...overrides,
  };
}

describe("resolveLeagueSyncStatus – Klarer Verbindungsstatus für Termine / Sync", () => {
  it("erkennt erfolgreich verknüpften Verbands-Datensatz (nuLiga/HVNB) ohne Duplikate", () => {
    const dirSource = makeSource();
    const status = resolveLeagueSyncStatus([dirSource], {
      clubName: "TuS Jahn Hollenstedt",
    });

    expect(status.kind).toBe("DIRECTORY_LINKED");
    expect(status.isConnected).toBe(true);
    expect(status.health).toBe("HEALTHY");
    expect(status.primarySource?.id).toBe("src-1");
    expect(status.additionalSources).toEqual([]);
    expect(status.canSyncPrimary).toBe(true);
    expect(status.providerLabel).toBe("nuLiga (HVNB)");
    expect(status.datasetTitle).toBe("TuS Jahn Hollenstedt");
    expect(status.datasetSubtitle).toBe("Regionsoberliga MJD Nord (HVNB)");
    expect(status.federationCode).toBe("HVNB");
    expect(status.syncIntervalLabel).toBe("Automatischer Abgleich (stündlich)");
  });

  it("erkennt Handball360-Direktverknüpfung auch ohne iCal-URL als syncbar", () => {
    const h360Source = makeSource({
      id: "src-h360",
      provider: "HANDBALL360",
      sourceUrl: null,
      leagueGroupTeamId: "lgt-h360-1",
      providerConfig: { federationCode: "BHV", externalTeamId: "t-42" },
      lastSyncedAt: null,
      lastSyncStatus: "NEVER",
    });

    const status = resolveLeagueSyncStatus([h360Source]);
    expect(status.kind).toBe("DIRECTORY_LINKED");
    expect(status.isConnected).toBe(true);
    expect(status.health).toBe("PENDING_FIRST_SYNC");
    expect(status.canSyncPrimary).toBe(true);
    expect(status.providerLabel).toBe("Handball360 / handball.net");
    expect(status.federationCode).toBe("BHV");
  });

  it("meldet ehrlichen Fehlerzustand bei fehlgeschlagenem letztem Abgleich", () => {
    const errored = makeSource({
      lastSyncStatus: "ERROR",
      lastSyncError: "HTTP 503 – nuLiga temporär nicht erreichbar",
    });

    const status = resolveLeagueSyncStatus([errored]);
    expect(status.kind).toBe("DIRECTORY_LINKED");
    expect(status.isConnected).toBe(true);
    expect(status.health).toBe("ERROR");
    expect(status.canSyncPrimary).toBe(true);
  });

  it("markiert Verbands-Verknüpfung ohne Feed/Config als MANUAL_ONLY, aber weiterhin verknüpft", () => {
    const noFeed = makeSource({
      sourceUrl: null,
      leagueGroupTeamId: null,
      providerConfig: null,
      isEnabled: false,
      lastSyncedAt: null,
      lastSyncStatus: "NEVER",
    });

    const status = resolveLeagueSyncStatus([noFeed]);
    expect(status.kind).toBe("DIRECTORY_LINKED");
    expect(status.isConnected).toBe(true);
    expect(status.health).toBe("MANUAL_ONLY");
    expect(status.canSyncPrimary).toBe(false);
    expect(status.syncIntervalLabel).toBeNull();
  });

  it("erkennt aktiven iCal-Feed als verbundenen Spielplan-Feed (FEED_LINKED)", () => {
    const ical = makeSource({
      id: "source-mjd-nuliga-ical",
      provider: "ICAL_URL",
      leagueGroupTeamId: null,
      providerConfig: null,
      name: "nuLiga Regionsoberliga MJD Nord (HVNB iCal)",
      teamNameMatch: "TuS Jahn Hollenstedt",
    });

    const status = resolveLeagueSyncStatus([ical]);
    expect(status.kind).toBe("FEED_LINKED");
    expect(status.isConnected).toBe(true);
    expect(status.health).toBe("HEALTHY");
    expect(status.primarySource?.id).toBe("source-mjd-nuliga-ical");
    expect(status.additionalSources).toEqual([]);
    expect(status.datasetTitle).toBe(
      "nuLiga Regionsoberliga MJD Nord (HVNB iCal)"
    );
    expect(status.datasetSubtitle).toBe(
      "Mannschaftsfilter: TuS Jahn Hollenstedt"
    );
    expect(status.providerLabel).toBe("iCal-Feed");
  });

  it("priorisiert Verbands-Datensatz gegenüber iCal/CSV und trennt weitere Quellen sauber", () => {
    const csvSource = makeSource({
      id: "src-csv",
      provider: "CSV_MANUAL",
      name: "CSV Spielplan-Import",
      sourceUrl: null,
      providerConfig: null,
      isEnabled: false,
    });
    const icalSource = makeSource({
      id: "src-ical",
      provider: "ICAL_URL",
      name: "Pokal-Spielplan (iCal)",
      providerConfig: null,
    });
    const dirSource = makeSource({
      id: "src-dir",
      provider: "NULIGA",
      leagueGroupTeamId: "lgt-1",
    });

    const status = resolveLeagueSyncStatus([csvSource, icalSource, dirSource]);
    expect(status.kind).toBe("DIRECTORY_LINKED");
    expect(status.primarySource?.id).toBe("src-dir");
    expect(status.additionalSources.map((s) => s.id)).toEqual([
      "src-csv",
      "src-ical",
    ]);
  });

  it("behandelt reine CSV-Historie oder leere Quellenliste als UNLINKED", () => {
    const emptyStatus = resolveLeagueSyncStatus([]);
    expect(emptyStatus.kind).toBe("UNLINKED");
    expect(emptyStatus.isConnected).toBe(false);
    expect(emptyStatus.additionalSources).toEqual([]);

    const csvOnly = makeSource({
      id: "src-csv-only",
      provider: "CSV_MANUAL",
      name: "CSV Spielplan-Import",
      sourceUrl: null,
      providerConfig: null,
      isEnabled: false,
    });
    const csvStatus = resolveLeagueSyncStatus([csvOnly]);
    expect(csvStatus.kind).toBe("UNLINKED");
    expect(csvStatus.isConnected).toBe(false);
    expect(csvStatus.additionalSources.map((s) => s.id)).toEqual([
      "src-csv-only",
    ]);
  });

  it("nutzt hasLeagueLink-Fallback, falls Team im Verzeichnis verknüpft ist, aber keine Quelle existiert", () => {
    const status = resolveLeagueSyncStatus([], {
      clubName: "TuS Jahn Hollenstedt",
      teamName: "männliche D-Jugend",
      leagueName: "Regionsoberliga MJD Nord (HVNB)",
      hasLeagueLink: true,
    });

    expect(status.kind).toBe("DIRECTORY_LINKED");
    expect(status.isConnected).toBe(true);
    expect(status.health).toBe("MANUAL_ONLY");
    expect(status.datasetTitle).toBe("TuS Jahn Hollenstedt");
    expect(status.datasetSubtitle).toBe("Regionsoberliga MJD Nord (HVNB)");
  });

  it("prüft Syncbarkeit und formatiert Abgleich-Intervalle verständlich auf Deutsch", () => {
    expect(
      isSourceSyncable(makeSource({ provider: "CSV_MANUAL", sourceUrl: null }))
    ).toBe(false);
    expect(
      isSourceSyncable(makeSource({ provider: "ICAL_URL", sourceUrl: null }))
    ).toBe(false);
    expect(
      isSourceSyncable(
        makeSource({
          provider: "ICAL_URL",
          sourceUrl: "https://example.org/plan.ics",
        })
      )
    ).toBe(true);

    expect(formatSyncIntervalLabel(60)).toBe(
      "Automatischer Abgleich (stündlich)"
    );
    expect(formatSyncIntervalLabel(30)).toBe(
      "Automatischer Abgleich (alle 30 Min.)"
    );
    expect(formatSyncIntervalLabel(120)).toBe(
      "Automatischer Abgleich (alle 2 Std.)"
    );
  });
});
