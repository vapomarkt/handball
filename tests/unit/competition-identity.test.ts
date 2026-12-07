import { describe, expect, it } from "vitest";
import {
  buildDirectoryTeamIdentityKey,
  extractTeamOrdinalFromLocalTeamName,
  parseOfficialTeamIdentity,
  scoreTeamIdentityMatch,
} from "@/domain/services/competition-identity";

describe("competition-identity", () => {
  it("erkennt Team-Ordnungszahlen aus lokalen ThrowOff-Teamnamen", () => {
    expect(extractTeamOrdinalFromLocalTeamName("mD-Jugend")).toBe(1);
    expect(extractTeamOrdinalFromLocalTeamName("mD1-Jugend")).toBe(1);
    expect(extractTeamOrdinalFromLocalTeamName("mD2-Jugend")).toBe(2);
    expect(extractTeamOrdinalFromLocalTeamName("wC3")).toBe(3);
    expect(extractTeamOrdinalFromLocalTeamName("Herren 1")).toBe(1);
    expect(extractTeamOrdinalFromLocalTeamName("Herren 2")).toBe(2);
    expect(extractTeamOrdinalFromLocalTeamName("Damen II")).toBe(2);
    expect(extractTeamOrdinalFromLocalTeamName("Herren III")).toBe(3);
  });

  it("zerlegt offizielle Verbandsnamen sauber in Basis-Verein, Ordinal und a.K.-Flag", () => {
    expect(parseOfficialTeamIdentity("TuS Jahn Hollenstedt")).toEqual({
      baseClubName: "TuS Jahn Hollenstedt",
      normalizedBaseClubName: "tus jahn hollenstedt",
      ordinal: 1,
      isOutOfCompetition: false,
    });

    expect(parseOfficialTeamIdentity("TuS Jahn Hollenstedt II")).toEqual({
      baseClubName: "TuS Jahn Hollenstedt",
      normalizedBaseClubName: "tus jahn hollenstedt",
      ordinal: 2,
      isOutOfCompetition: false,
    });

    expect(parseOfficialTeamIdentity("TuS Jahn Hollenstedt II (a.K.)")).toEqual(
      {
        baseClubName: "TuS Jahn Hollenstedt",
        normalizedBaseClubName: "tus jahn hollenstedt",
        ordinal: 2,
        isOutOfCompetition: true,
      }
    );

    expect(parseOfficialTeamIdentity("HSV 04")).toEqual({
      baseClubName: "HSV 04",
      normalizedBaseClubName: "hsv 04",
      ordinal: 1,
      isOutOfCompetition: false,
    });
  });

  it("verhindert streng Verwechslungen zwischen 1. und 2. Mannschaft desselben Vereins (mD1 vs. mD2)", () => {
    const md1 = {
      federationCode: "HVNB",
      regionCode: "HRLS",
      clubName: "TuS Jahn Hollenstedt",
      teamOrdinal: 1,
      isOutOfCompetition: false,
    };

    const matchOwn = scoreTeamIdentityMatch(md1, {
      name: "TuS Jahn Hollenstedt",
      clubName: "TuS Jahn Hollenstedt",
      federationCode: "HVNB",
      regionCode: "HRLS",
    });
    expect(matchOwn.verdict).toBe("AUTO_CONFIDENT");
    expect(matchOwn.score).toBeGreaterThanOrEqual(95);

    const matchSecondTeam = scoreTeamIdentityMatch(md1, {
      name: "TuS Jahn Hollenstedt II",
      clubName: "TuS Jahn Hollenstedt",
      federationCode: "HVNB",
      regionCode: "HRLS",
    });
    expect(matchSecondTeam.verdict).toBe("NO_MATCH");
    expect(matchSecondTeam.score).toBe(0);
  });

  it("stuft a.K.-Abweichungen sicher als NEEDS_REVIEW statt AUTO_CONFIDENT ein", () => {
    const res = scoreTeamIdentityMatch(
      {
        federationCode: "HVNB",
        clubName: "TuS Jahn Hollenstedt",
        teamOrdinal: 1,
        isOutOfCompetition: false,
      },
      {
        name: "TuS Jahn Hollenstedt aK",
        clubName: "TuS Jahn Hollenstedt",
        federationCode: "HVNB",
      }
    );
    expect(res.verdict).toBe("NEEDS_REVIEW");
  });

  it("erzeugt denselben Identitätsschlüssel über Vorrunde, Rückrunde und Pokal derselben Mannschaft", () => {
    const vorrundeKey = buildDirectoryTeamIdentityKey({
      federationCode: "HVNB",
      seasonName: "2026/27",
      ageGroup: "YOUTH_D",
      gender: "MALE",
      officialTeamName: "TuS Jahn Hollenstedt",
    });
    const rueckrundeKey = buildDirectoryTeamIdentityKey({
      federationCode: "HVNB",
      seasonName: "2026/27",
      ageGroup: "YOUTH_D",
      gender: "MALE",
      officialTeamName: "TuS Jahn Hollenstedt",
    });
    const team2Key = buildDirectoryTeamIdentityKey({
      federationCode: "HVNB",
      seasonName: "2026/27",
      ageGroup: "YOUTH_D",
      gender: "MALE",
      officialTeamName: "TuS Jahn Hollenstedt II",
    });

    expect(vorrundeKey).toBe(rueckrundeKey);
    expect(vorrundeKey).not.toBe(team2Key);
  });
});
