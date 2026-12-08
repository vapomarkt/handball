import { describe, expect, it } from "vitest";
import {
  classifyCompetitionPhase,
  resolveCompetitionHasTable,
  resolveCompetitionStates,
} from "@/domain/services/competition-phase";

describe("competition-phase", () => {
  it("klassifiziert typische deutsche Jugend- und Aktiven-Wettbewerbe korrekt", () => {
    expect(classifyCompetitionPhase("mJD Vorrunde Staffel 2")).toBe(
      "PRELIMINARY"
    );
    expect(classifyCompetitionPhase("mJD Findungsrunde Nord")).toBe(
      "PRELIMINARY"
    );
    expect(classifyCompetitionPhase("mJD Hauptrunde Staffel 1")).toBe(
      "MAIN_ROUND"
    );
    expect(classifyCompetitionPhase("mJD Rückrunde Gruppe A")).toBe(
      "MAIN_ROUND"
    );
    expect(classifyCompetitionPhase("mJD Platzierungsrunde Süd")).toBe(
      "PLACEMENT"
    );
    expect(classifyCompetitionPhase("mJD Regionsoberliga")).toBe("REGULAR");
    expect(classifyCompetitionPhase("Regionspokal mJD")).toBe("CUP");
    expect(classifyCompetitionPhase("HRLS Kreispokal Herren")).toBe("CUP");
    expect(classifyCompetitionPhase("mJB Qualifikation Oberliga")).toBe(
      "QUALIFICATION"
    );
  });

  it("schützt die Überlappungsphase: Vorrunde bleibt PRIMARY bis zum letzten Vorrundenspiel, Rückrunde ist schon UPCOMING", () => {
    const now = new Date("2026-12-02T12:00:00Z");

    const resolved = resolveCompetitionStates(
      [
        {
          id: "vorrunde",
          phaseType: "PRELIMINARY",
          isManualPrimary: false,
          upcomingMatchCount: 1, // Letztes Vorrundenspiel am 06.12.!
          finishedMatchCount: 7,
          firstMatchAt: new Date("2026-09-12T10:00:00Z"),
          lastMatchAt: new Date("2026-12-06T10:00:00Z"),
          linkedAt: new Date("2026-08-20T10:00:00Z"),
        },
        {
          id: "rueckrunde",
          phaseType: "REGULAR", // z. B. "mJD Regionsoberliga" (ohne das Wort Rückrunde!)
          isManualPrimary: false,
          upcomingMatchCount: 10,
          finishedMatchCount: 0,
          firstMatchAt: new Date("2027-01-16T10:00:00Z"),
          lastMatchAt: new Date("2027-04-18T10:00:00Z"),
          linkedAt: new Date("2026-12-01T03:00:00Z"),
        },
      ],
      now
    );

    expect(resolved.find((r) => r.id === "vorrunde")).toEqual({
      id: "vorrunde",
      role: "PRIMARY",
      status: "ACTIVE",
    });
    expect(resolved.find((r) => r.id === "rueckrunde")).toEqual({
      id: "rueckrunde",
      role: "SECONDARY",
      status: "UPCOMING",
    });
  });

  it("schaltet sofort nach dem letzten Vorrundenspiel automatisch auf die Rückrunde um und archiviert die Vorrunde", () => {
    const now = new Date("2026-12-06T18:00:00Z");

    const resolved = resolveCompetitionStates(
      [
        {
          id: "vorrunde",
          phaseType: "PRELIMINARY",
          isManualPrimary: false,
          upcomingMatchCount: 0, // Alle Vorrundenspiele abgeschlossen!
          finishedMatchCount: 8,
          firstMatchAt: new Date("2026-09-12T10:00:00Z"),
          lastMatchAt: new Date("2026-12-06T10:00:00Z"),
          linkedAt: new Date("2026-08-20T10:00:00Z"),
        },
        {
          id: "rueckrunde",
          phaseType: "REGULAR",
          isManualPrimary: false,
          upcomingMatchCount: 10,
          finishedMatchCount: 0,
          firstMatchAt: new Date("2027-01-16T10:00:00Z"),
          lastMatchAt: new Date("2027-04-18T10:00:00Z"),
          linkedAt: new Date("2026-12-01T03:00:00Z"),
        },
      ],
      now
    );

    expect(resolved.find((r) => r.id === "rueckrunde")).toEqual({
      id: "rueckrunde",
      role: "PRIMARY",
      status: "ACTIVE",
    });
    expect(resolved.find((r) => r.id === "vorrunde")).toEqual({
      id: "vorrunde",
      role: "ARCHIVED",
      status: "ARCHIVED",
    });
  });

  it("setzt Pokal (CUP) niemals als PRIMARY, solange eine Liga-Staffel existiert", () => {
    const resolved = resolveCompetitionStates([
      {
        id: "liga",
        phaseType: "REGULAR",
        isManualPrimary: false,
        upcomingMatchCount: 6,
        finishedMatchCount: 4,
        firstMatchAt: new Date("2026-09-15T10:00:00Z"),
        lastMatchAt: new Date("2027-03-20T10:00:00Z"),
        linkedAt: new Date("2026-08-20T10:00:00Z"),
      },
      {
        id: "pokal",
        phaseType: "CUP",
        isManualPrimary: false,
        upcomingMatchCount: 1,
        finishedMatchCount: 1,
        firstMatchAt: new Date("2026-10-01T10:00:00Z"),
        lastMatchAt: new Date("2027-02-01T10:00:00Z"),
        linkedAt: new Date("2026-10-01T03:00:00Z"),
      },
    ]);

    expect(resolved.find((r) => r.id === "liga")).toEqual({
      id: "liga",
      role: "PRIMARY",
      status: "ACTIVE",
    });
    expect(resolved.find((r) => r.id === "pokal")).toEqual({
      id: "pokal",
      role: "SECONDARY",
      status: "ACTIVE",
    });
  });

  it("respektiert eine bewusste manuelle Staff-Auswahl (isManualPrimary)", () => {
    const resolved = resolveCompetitionStates([
      {
        id: "vorrunde",
        phaseType: "PRELIMINARY",
        isManualPrimary: true,
        upcomingMatchCount: 0,
        finishedMatchCount: 8,
        firstMatchAt: new Date("2026-09-12T10:00:00Z"),
        lastMatchAt: new Date("2026-12-06T10:00:00Z"),
        linkedAt: new Date("2026-08-20T10:00:00Z"),
      },
      {
        id: "rueckrunde",
        phaseType: "MAIN_ROUND",
        isManualPrimary: false,
        upcomingMatchCount: 10,
        finishedMatchCount: 0,
        firstMatchAt: new Date("2027-01-16T10:00:00Z"),
        lastMatchAt: new Date("2027-04-18T10:00:00Z"),
        linkedAt: new Date("2026-12-01T03:00:00Z"),
      },
    ]);

    expect(resolved.find((r) => r.id === "vorrunde")?.role).toBe("PRIMARY");
  });

  it("priorisiert Relegation/Aufstiegsrunde nach abgeschlossener regulärer Saison und erkennt AT-Begriffe", () => {
    expect(classifyCompetitionPhase("Relegation Landesliga")).toBe("PLACEMENT");
    expect(classifyCompetitionPhase("Aufstiegsrunde Herren")).toBe("PLACEMENT");
    expect(classifyCompetitionPhase("HLA Grunddurchgang")).toBe("PRELIMINARY");
    expect(classifyCompetitionPhase("Oberes Playoff")).toBe("PLACEMENT");

    const resolved = resolveCompetitionStates(
      [
        {
          id: "liga",
          phaseType: "REGULAR",
          isManualPrimary: false,
          upcomingMatchCount: 0,
          finishedMatchCount: 18,
          firstMatchAt: new Date("2026-09-10T10:00:00Z"),
          lastMatchAt: new Date("2027-04-10T10:00:00Z"),
          linkedAt: new Date("2026-08-20T10:00:00Z"),
        },
        {
          id: "relegation",
          phaseType: classifyCompetitionPhase("Relegation Landesliga"),
          isManualPrimary: false,
          upcomingMatchCount: 2,
          finishedMatchCount: 0,
          firstMatchAt: new Date("2027-04-24T10:00:00Z"),
          lastMatchAt: new Date("2027-05-02T10:00:00Z"),
          linkedAt: new Date("2027-04-12T10:00:00Z"),
        },
      ],
      new Date("2027-04-14T12:00:00Z")
    );

    expect(resolved.find((r) => r.id === "relegation")?.role).toBe("PRIMARY");
    expect(resolved.find((r) => r.id === "liga")?.role).toBe("ARCHIVED");
  });

  it("bestimmt hasTable datengetrieben inkl. Pokal-Vorrunden mit Tabelle", () => {
    expect(resolveCompetitionHasTable("CUP", "AVAILABLE")).toBe(true);
    expect(resolveCompetitionHasTable("CUP", "UNSUPPORTED_COMPETITION")).toBe(false);
    expect(resolveCompetitionHasTable("CUP", "UNAVAILABLE")).toBe(false);
    expect(resolveCompetitionHasTable("REGULAR", "AVAILABLE")).toBe(true);
    expect(resolveCompetitionHasTable("REGULAR", "NOT_APPLICABLE_YOUTH")).toBe(false);
  });
});
