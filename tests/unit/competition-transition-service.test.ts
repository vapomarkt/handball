import { describe, expect, it, vi } from "vitest";
import type {
  AutoSyncEligibleTeamRecord,
  CandidateDirectoryGroupTeamRecord,
  CompetitionNotificationPort,
  CompetitionTransitionNotificationPayload,
  TeamCompetitionLinkRecord,
  TeamCompetitionRepository,
  TeamGroupMatchStats,
  UpdateTeamCompetitionLinkInput,
  UpsertTeamCompetitionLinkInput,
} from "@/domain/adapters/competition-repository";
import type { LeagueSyncRepository } from "@/domain/adapters/league-provider";
import type { TeamRecord, TeamRepository } from "@/domain/adapters/repositories";
import type { ViewerContext } from "@/domain/policies/rbac";
import { classifyCompetitionPhase } from "@/domain/services/competition-phase";
import { CompetitionTransitionService } from "@/domain/services/competition-transition-service";

function createTestHarness() {
  const team: AutoSyncEligibleTeamRecord = {
    teamId: "team-md1",
    clubId: "club-hollenstedt",
    teamName: "mD-Jugend",
    clubName: "TuS Jahn Hollenstedt",
    seasonName: "2026/27",
    ageGroup: "YOUTH_D",
    gender: "MALE",
    autoCompetitionSync: true,
    directoryFederationCode: "HVNB",
    directoryRegionCode: "HRLS",
    directoryExternalClubId: null,
    directoryClubName: "TuS Jahn Hollenstedt",
    directoryTeamOrdinal: 1,
    directoryOutOfCompetition: false,
  };

  let links: TeamCompetitionLinkRecord[] = [];
  let candidates: CandidateDirectoryGroupTeamRecord[] = [];
  let matchStats: TeamGroupMatchStats[] = [];
  let projectedPrimary: {
    leagueGroupTeamId: string | null;
    leagueName?: string | null;
  } = { leagueGroupTeamId: null, leagueName: null };
  const deletedSourceIds: string[] = [];
  let sources: Array<{ id: string; leagueGroupTeamId: string | null }> = [];
  const sentNotifications: CompetitionTransitionNotificationPayload[] = [];
  let nextLinkSeq = 1;

  const repo: TeamCompetitionRepository = {
    async listByTeam() {
      return [...links];
    },
    async findById(linkId) {
      return links.find((l) => l.id === linkId) ?? null;
    },
    async upsertLink(input: UpsertTeamCompetitionLinkInput) {
      const cand = candidates.find(
        (c) => c.leagueGroupTeamId === input.leagueGroupTeamId
      );
      const existingIdx = links.findIndex(
        (l) =>
          l.teamId === input.teamId &&
          l.leagueGroupTeamId === input.leagueGroupTeamId
      );
      const record: TeamCompetitionLinkRecord = {
        id:
          existingIdx >= 0
            ? links[existingIdx].id
            : `link-${nextLinkSeq++}`,
        clubId: input.clubId,
        teamId: input.teamId,
        leagueGroupTeamId: input.leagueGroupTeamId,
        leagueGroupId: input.leagueGroupId,
        role: input.role,
        status: input.status,
        phaseType: input.phaseType,
        origin: input.origin,
        isManualPrimary: input.isManualPrimary ?? false,
        matchConfidence: input.matchConfidence ?? null,
        firstMatchAt: input.firstMatchAt ?? null,
        lastMatchAt: input.lastMatchAt ?? null,
        linkedAt: existingIdx >= 0 ? links[existingIdx].linkedAt : new Date(),
        promotedAt: input.promotedAt ?? null,
        archivedAt: input.archivedAt ?? null,
        acknowledgedByStaffAt: input.acknowledgedByStaffAt ?? null,
        group: {
          id: input.leagueGroupId,
          name: cand?.groupName ?? "Staffel",
          regionCode: cand?.regionCode ?? "HRLS",
          regionName: cand?.regionName ?? "Handballregion Lüneburger Heide",
          federationCode: cand?.federationCode ?? "HVNB",
          seasonName: cand?.seasonName ?? "2026/27",
          leagueId: null,
          standingsStatus: "AVAILABLE",
        },
        groupTeam: {
          id: input.leagueGroupTeamId,
          name: cand?.name ?? "TuS Jahn Hollenstedt",
          clubName: cand?.clubName ?? "TuS Jahn Hollenstedt",
          externalClubId: cand?.externalClubId ?? null,
        },
      };
      if (existingIdx >= 0) {
        links[existingIdx] = record;
      } else {
        links.push(record);
      }
      return record;
    },
    async updateLink(linkId: string, input: UpdateTeamCompetitionLinkInput) {
      const idx = links.findIndex((l) => l.id === linkId);
      if (idx < 0) throw new Error("not found");
      links[idx] = {
        ...links[idx],
        ...(input.role !== undefined ? { role: input.role } : {}),
        ...(input.status !== undefined ? { status: input.status } : {}),
        ...(input.phaseType !== undefined ? { phaseType: input.phaseType } : {}),
        ...(input.isManualPrimary !== undefined
          ? { isManualPrimary: input.isManualPrimary }
          : {}),
        ...(input.firstMatchAt !== undefined
          ? { firstMatchAt: input.firstMatchAt }
          : {}),
        ...(input.lastMatchAt !== undefined
          ? { lastMatchAt: input.lastMatchAt }
          : {}),
        ...(input.promotedAt !== undefined
          ? { promotedAt: input.promotedAt }
          : {}),
        ...(input.archivedAt !== undefined
          ? { archivedAt: input.archivedAt }
          : {}),
        ...(input.acknowledgedByStaffAt !== undefined
          ? { acknowledgedByStaffAt: input.acknowledgedByStaffAt }
          : {}),
      };
      return links[idx];
    },
    async deleteLink(linkId: string) {
      links = links.filter((l) => l.id !== linkId);
    },
    async findAutoSyncTeamById(id) {
      return id === team.teamId ? team : null;
    },
    async listAutoSyncEligibleTeams() {
      return [team];
    },
    async findCandidateGroupTeams() {
      return [...candidates];
    },
    async findOtherClubTeamLinksForGroupTeams() {
      return [];
    },
    async getTeamMatchStatsByLeagueGroup() {
      return [...matchStats];
    },
    async syncTeamPrimaryProjection(_teamId, input) {
      projectedPrimary = {
        leagueGroupTeamId: input.leagueGroupTeamId,
        leagueName: input.leagueName,
      };
    },
    async updateTeamDirectoryIdentity() {},
    async listStaffPushRecipientUserIds() {
      return ["coach-user-1", "admin-user-1"];
    },
  };

  const teamRepo = {
    findById: vi.fn(async (): Promise<TeamRecord | null> => ({
      id: team.teamId,
      clubId: team.clubId,
      seasonId: "season-2627",
      name: team.teamName,
      category: "Jugend",
      ageGroup: "YOUTH_D",
      gender: "MALE",
      leagueName: projectedPrimary.leagueName ?? null,
      leagueGroupTeamId: projectedPrimary.leagueGroupTeamId,
    })),
    findByClubId: vi.fn(async () => []),
    create: vi.fn(),
    update: vi.fn(),
  } as unknown as TeamRepository;

  const leagueSyncRepo = {
    listSourcesByTeam: vi.fn(async () => sources),
    deleteSource: vi.fn(async (id: string) => {
      deletedSourceIds.push(id);
      sources = sources.filter((s) => s.id !== id);
    }),
  } as unknown as LeagueSyncRepository;

  const notifications: CompetitionNotificationPort = {
    async notifyStaffTransition(payload) {
      sentNotifications.push(payload);
    },
  };

  const service = new CompetitionTransitionService(
    repo,
    teamRepo,
    leagueSyncRepo,
    notifications
  );

  // Simuliert LeagueDirectoryService.linkTeamInternal
  service.setDirectoryLinker({
    async linkTeamInternal(clubId, teamId, input) {
      const cand = candidates.find(
        (c) => c.leagueGroupTeamId === input.leagueGroupTeamId
      );
      if (!cand) throw new Error("candidate missing");
      const phaseType = classifyCompetitionPhase(cand.groupName);
      await repo.upsertLink({
        clubId,
        teamId,
        leagueGroupTeamId: cand.leagueGroupTeamId,
        leagueGroupId: cand.leagueGroupId,
        role: phaseType === "CUP" ? "SECONDARY" : "PRIMARY",
        status: "ACTIVE",
        phaseType,
        origin: input.origin ?? "AUTO_TRANSITION",
        matchConfidence: input.matchConfidence ?? 98,
        acknowledgedByStaffAt: null,
      });
      sources.push({
        id: `src-${cand.leagueGroupTeamId}`,
        leagueGroupTeamId: cand.leagueGroupTeamId,
      });
    },
  });

  const coachViewer: ViewerContext = {
    userId: "coach-user-1",
    email: "trainer@hollenstedt.de",
    name: "Trainer Hollenstedt",
    memberships: [
      {
        memberId: "m-coach",
        clubId: team.clubId,
        teamId: team.teamId,
        role: "COACH",
        roles: ["COACH"],
        isClubAdmin: false,
      },
    ],
    linkedChildMemberIds: [],
    linkedChildTeamIds: [],
  };

  return {
    service,
    coachViewer,
    setLinks: (next: TeamCompetitionLinkRecord[]) => {
      links = next;
    },
    setCandidates: (next: CandidateDirectoryGroupTeamRecord[]) => {
      candidates = next;
    },
    setMatchStats: (next: TeamGroupMatchStats[]) => {
      matchStats = next;
    },
    getLinks: () => links,
    getProjectedPrimary: () => projectedPrimary,
    getNotifications: () => sentNotifications,
    getDeletedSourceIds: () => deletedSourceIds,
  };
}

describe("CompetitionTransitionService (Lebenszyklus TuS Jahn Hollenstedt mD-Jugend)", () => {
  it("verknüpft nach Sommerpause automatisch Vorrunde, wechselt später automatisch zur Rückrunde + Pokal und benachrichtigt Trainer per Push", async () => {
    const h = createTestHarness();

    // 1. August: Verband veröffentlicht Vorrunde (mD1 + mD2 im selben Verein!)
    h.setCandidates([
      {
        leagueGroupTeamId: "lgt-vorrunde-md1",
        leagueGroupId: "lg-vorrunde",
        name: "TuS Jahn Hollenstedt",
        clubName: "TuS Jahn Hollenstedt",
        externalClubId: null,
        groupName: "mJD Vorrunde Staffel 2",
        federationCode: "HVNB",
        regionCode: "HRLS",
        regionName: "Handballregion Lüneburger Heide",
        seasonName: "2026/27",
        ageGroup: "YOUTH_D",
        gender: "MALE",
      },
      {
        leagueGroupTeamId: "lgt-vorrunde-md2",
        leagueGroupId: "lg-vorrunde-2",
        name: "TuS Jahn Hollenstedt II",
        clubName: "TuS Jahn Hollenstedt",
        externalClubId: null,
        groupName: "mJD Vorrunde Staffel 4",
        federationCode: "HVNB",
        regionCode: "HRLS",
        regionName: "Handballregion Lüneburger Heide",
        seasonName: "2026/27",
        ageGroup: "YOUTH_D",
        gender: "MALE",
      },
    ]);
    h.setMatchStats([
      {
        leagueGroupId: "lg-vorrunde",
        upcomingMatchCount: 8,
        finishedMatchCount: 0,
        firstMatchAt: new Date("2026-09-12T10:00:00Z"),
        lastMatchAt: new Date("2026-12-06T10:00:00Z"),
      },
    ]);

    const augRes = await h.service.reconcileFederationSeason(
      "HVNB",
      "2026/27",
      new Date("2026-08-20T03:00:00Z")
    );
    expect(augRes.autoLinkedCount).toBe(1);
    expect(augRes.notificationsSent).toBe(1);
    // mD1 hat nur Staffel 2, NICHT Staffel 4 von mD2!
    expect(h.getLinks()).toHaveLength(1);
    expect(h.getProjectedPrimary().leagueGroupTeamId).toBe("lgt-vorrunde-md1");
    expect(h.getNotifications()[0].userIds).toEqual([
      "coach-user-1",
      "admin-user-1",
    ]);

    // 2. Dezember (Überlappung): Verband veröffentlicht Rückrunde (Regionsoberliga) + Pokal,
    // während noch 1 letztes Vorrundenspiel offen ist!
    h.setCandidates([
      {
        leagueGroupTeamId: "lgt-vorrunde-md1",
        leagueGroupId: "lg-vorrunde",
        name: "TuS Jahn Hollenstedt",
        clubName: "TuS Jahn Hollenstedt",
        externalClubId: null,
        groupName: "mJD Vorrunde Staffel 2",
        federationCode: "HVNB",
        regionCode: "HRLS",
        regionName: "Handballregion Lüneburger Heide",
        seasonName: "2026/27",
        ageGroup: "YOUTH_D",
        gender: "MALE",
      },
      {
        leagueGroupTeamId: "lgt-rol-md1",
        leagueGroupId: "lg-rol",
        name: "TuS Jahn Hollenstedt",
        clubName: "TuS Jahn Hollenstedt",
        externalClubId: null,
        groupName: "mJD Regionsoberliga",
        federationCode: "HVNB",
        regionCode: "HRLS",
        regionName: "Handballregion Lüneburger Heide",
        seasonName: "2026/27",
        ageGroup: "YOUTH_D",
        gender: "MALE",
      },
      {
        leagueGroupTeamId: "lgt-pokal-md1",
        leagueGroupId: "lg-pokal",
        name: "TuS Jahn Hollenstedt",
        clubName: "TuS Jahn Hollenstedt",
        externalClubId: null,
        groupName: "Regionspokal mJD",
        federationCode: "HVNB",
        regionCode: "HRLS",
        regionName: "Handballregion Lüneburger Heide",
        seasonName: "2026/27",
        ageGroup: "YOUTH_D",
        gender: "MALE",
      },
    ]);
    h.setMatchStats([
      {
        leagueGroupId: "lg-vorrunde",
        upcomingMatchCount: 1,
        finishedMatchCount: 7,
        firstMatchAt: new Date("2026-09-12T10:00:00Z"),
        lastMatchAt: new Date("2026-12-06T10:00:00Z"),
      },
      {
        leagueGroupId: "lg-rol",
        upcomingMatchCount: 10,
        finishedMatchCount: 0,
        firstMatchAt: new Date("2027-01-16T10:00:00Z"),
        lastMatchAt: new Date("2027-04-18T10:00:00Z"),
      },
      {
        leagueGroupId: "lg-pokal",
        upcomingMatchCount: 1,
        finishedMatchCount: 0,
        firstMatchAt: new Date("2027-01-09T10:00:00Z"),
        lastMatchAt: new Date("2027-01-09T10:00:00Z"),
      },
    ]);

    const decRes = await h.service.reconcileTeam(
      "team-md1",
      new Date("2026-12-02T03:00:00Z")
    );
    expect(decRes.autoLinkedCount).toBe(2); // Regionsoberliga + Pokal
    expect(decRes.notificationsSent).toBe(1);
    // Tabelle bleibt vor dem letzten Vorrundenspiel noch auf Vorrunde!
    expect(h.getProjectedPrimary().leagueGroupTeamId).toBe("lgt-vorrunde-md1");
    expect(
      h.getLinks().find((l) => l.leagueGroupId === "lg-rol")?.status
    ).toBe("UPCOMING");
    expect(
      h.getLinks().find((l) => l.leagueGroupId === "lg-pokal")?.phaseType
    ).toBe("CUP");

    // 3. Sonntagabend nach dem letzten Vorrundenspiel: Automatische Promotion!
    h.setMatchStats([
      {
        leagueGroupId: "lg-vorrunde",
        upcomingMatchCount: 0,
        finishedMatchCount: 8,
        firstMatchAt: new Date("2026-09-12T10:00:00Z"),
        lastMatchAt: new Date("2026-12-06T10:00:00Z"),
      },
      {
        leagueGroupId: "lg-rol",
        upcomingMatchCount: 10,
        finishedMatchCount: 0,
        firstMatchAt: new Date("2027-01-16T10:00:00Z"),
        lastMatchAt: new Date("2027-04-18T10:00:00Z"),
      },
      {
        leagueGroupId: "lg-pokal",
        upcomingMatchCount: 1,
        finishedMatchCount: 0,
        firstMatchAt: new Date("2027-01-09T10:00:00Z"),
        lastMatchAt: new Date("2027-01-09T10:00:00Z"),
      },
    ]);

    const reeval = await h.service.reevaluateTeamPrimaryCompetition("team-md1", {
      now: new Date("2026-12-06T18:00:00Z"),
    });
    expect(reeval.promotedLink?.leagueGroupId).toBe("lg-rol");
    expect(h.getProjectedPrimary().leagueGroupTeamId).toBe("lgt-rol-md1");
    expect(
      h.getLinks().find((l) => l.leagueGroupId === "lg-vorrunde")?.status
    ).toBe("ARCHIVED");
    expect(
      h.getLinks().find((l) => l.leagueGroupId === "lg-pokal")?.role
    ).toBe("SECONDARY");

    // 4. Einfache Trainer-Korrektur: "Rückgängig" (DISMISS) stellt Vorrunde wieder her & schlägt Staffel nie wieder vor!
    const rolLink = h.getLinks().find((l) => l.leagueGroupId === "lg-rol")!;
    await h.service.applyStaffAction(h.coachViewer, "team-md1", rolLink.id, {
      action: "DISMISS",
    });
    expect(h.getDeletedSourceIds()).toContain("src-lgt-rol-md1");
    expect(h.getProjectedPrimary().leagueGroupTeamId).toBe("lgt-vorrunde-md1");

    // Erneuter nächtlicher Lauf schlägt die abgelehnte Staffel nicht wieder vor
    const afterDismiss = await h.service.reconcileTeam(
      "team-md1",
      new Date("2026-12-07T03:00:00Z")
    );
    expect(afterDismiss.autoLinkedCount).toBe(0);
    expect(afterDismiss.pendingReviewCount).toBe(0);
  });

  it("Safety-Guard: bei 2 gleichzeitig neuen Liga-Staffeln niemals blind umschalten, sondern PENDING_REVIEW + Push", async () => {
    const h = createTestHarness();
    h.setCandidates([
      {
        leagueGroupTeamId: "lgt-a",
        leagueGroupId: "lg-a",
        name: "TuS Jahn Hollenstedt",
        clubName: "TuS Jahn Hollenstedt",
        externalClubId: null,
        groupName: "mJD Regionsoberliga Nord",
        federationCode: "HVNB",
        regionCode: "HRLS",
        regionName: "HRLS",
        seasonName: "2026/27",
        ageGroup: "YOUTH_D",
        gender: "MALE",
      },
      {
        leagueGroupTeamId: "lgt-b",
        leagueGroupId: "lg-b",
        name: "TuS Jahn Hollenstedt",
        clubName: "TuS Jahn Hollenstedt",
        externalClubId: null,
        groupName: "mJD Regionsliga Süd",
        federationCode: "HVNB",
        regionCode: "HRLS",
        regionName: "HRLS",
        seasonName: "2026/27",
        ageGroup: "YOUTH_D",
        gender: "MALE",
      },
    ]);

    const res = await h.service.reconcileTeam("team-md1");
    expect(res.autoLinkedCount).toBe(0);
    expect(res.pendingReviewCount).toBe(2);
    expect(res.notificationsSent).toBe(1);
    expect(h.getLinks().every((l) => l.status === "PENDING_REVIEW")).toBe(true);
  });

  it("verhindert doppelte Verknüpfung zwischen inaktiver Seed-Staffel und live gecrawlter identischer Staffel", async () => {
    const h = createTestHarness();
    h.setLinks([
      {
        id: "link-seed-rol",
        clubId: "club-hollenstedt",
        teamId: "team-md1",
        leagueGroupTeamId: "lgt-seed-rol",
        leagueGroupId: "lg-seed-hrlu",
        role: "PRIMARY",
        status: "ACTIVE",
        phaseType: "REGULAR",
        origin: "ONBOARDING",
        isManualPrimary: false,
        matchConfidence: 100,
        firstMatchAt: null,
        lastMatchAt: null,
        linkedAt: new Date("2026-09-01T10:00:00Z"),
        promotedAt: null,
        archivedAt: null,
        acknowledgedByStaffAt: new Date("2026-09-01T10:00:00Z"),
        group: {
          id: "lg-seed-hrlu",
          name: "Regionsoberliga männliche Jugend D Nord",
          regionCode: "HRLU",
          regionName: "Handballregion Lüneburg-Stade",
          federationCode: "HVNB",
          seasonName: "2026/27",
          leagueId: null,
          standingsStatus: "AVAILABLE",
          externalGroupId: "468881",
          externalUrl:
            "https://hvnb-handball.liga.nu/cgi-bin/WebObjects/nuLigaHBDE.woa/wa/groupPage?championship=HRLS+26%2F27&group=468881",
          isActive: false,
        },
        groupTeam: {
          id: "lgt-seed-rol",
          name: "TuS Jahn Hollenstedt",
          clubName: "TuS Jahn Hollenstedt",
          externalClubId: null,
        },
      },
    ]);

    h.setCandidates([
      {
        leagueGroupTeamId: "lgt-live-rol",
        leagueGroupId: "lg-live-hrls-rol",
        name: "TuS Jahn Hollenstedt",
        clubName: "TuS Jahn Hollenstedt",
        externalClubId: null,
        groupName: "Regionsoberliga MJD Nord",
        federationCode: "HVNB",
        regionCode: "HRLS",
        regionName: "HR Lüneburg-Stade",
        seasonName: "2026/27",
        ageGroup: "YOUTH_D",
        gender: "MALE",
        externalGroupId: "468881",
        externalUrl:
          "https://hvnb-handball.liga.nu/cgi-bin/WebObjects/nuLigaHBDE.woa/wa/groupPage?championship=HRLS%2026%2F27&group=468881",
        isActive: true,
      },
      {
        leagueGroupTeamId: "lgt-live-vr",
        leagueGroupId: "lg-live-hrls-vr",
        name: "TuS Jahn Hollenstedt",
        clubName: "TuS Jahn Hollenstedt",
        externalClubId: null,
        groupName: "Vorrunde MJD Gruppe 7",
        federationCode: "HVNB",
        regionCode: "HRLS",
        regionName: "HR Lüneburg-Stade",
        seasonName: "2026/27",
        ageGroup: "YOUTH_D",
        gender: "MALE",
        externalGroupId: "468800",
        externalUrl:
          "https://hvnb-handball.liga.nu/cgi-bin/WebObjects/nuLigaHBDE.woa/wa/groupPage?championship=HRLS%2026%2F27&group=468800",
        isActive: true,
      },
    ]);

    const res = await h.service.reconcileTeam("team-md1");
    // Nur Vorrunde ist neu (1 neue Staffel -> autoLinkedCount=1, kein PENDING_REVIEW-Konflikt!)
    expect(res.pendingReviewCount).toBe(0);
    expect(res.autoLinkedCount).toBe(1);
    expect(
      h.getLinks().some((l) => l.leagueGroupId === "lg-live-hrls-vr")
    ).toBe(true);
  });
});
