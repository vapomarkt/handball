import {
  type CompetitionNotificationPort,
  NOOP_COMPETITION_NOTIFICATION_PORT,
  type TeamCompetitionLinkRecord,
  type TeamCompetitionRepository,
} from "../adapters/competition-repository";
import type { LeagueSyncRepository } from "../adapters/league-provider";
import type { TeamRepository } from "../adapters/repositories";
import { DomainError } from "../errors";
import {
  canManageEvents,
  canViewTeam,
  type ViewerContext,
} from "../policies/rbac";
import {
  COMPETITION_PHASE_LABELS,
  type CompetitionKind,
  type CompetitionReconcileSummaryDTO,
  type TeamCompetitionLinkOrigin,
  type TeamCompetitionSummaryDTO,
  UpdateTeamCompetitionActionSchema,
} from "../schemas/competition";
import {
  areSameExternalCompetitionGroup,
  extractTeamOrdinalFromLocalTeamName,
  scoreTeamIdentityMatch,
  type TeamDirectoryIdentityProfile,
} from "./competition-identity";
import {
  classifyCompetitionPhase,
  resolveCompetitionHasTable,
  resolveCompetitionStates,
} from "./competition-phase";

export interface DirectoryLinkForTransitionPort {
  linkTeamInternal(
    clubId: string,
    teamId: string,
    input: {
      leagueGroupTeamId: string;
      autoImportSchedule: boolean;
      seedGroupOpponents: boolean;
      origin?: TeamCompetitionLinkOrigin;
      matchConfidence?: number | null;
      skipReevaluate?: boolean;
    }
  ): Promise<unknown>;
}

export function mapCompetitionLinkRecordToDTO(
  record: TeamCompetitionLinkRecord
): TeamCompetitionSummaryDTO {
  const hasTable = resolveCompetitionHasTable(
    record.phaseType,
    record.group.standingsStatus
  );
  const competitionKind: CompetitionKind =
    record.phaseType === "CUP"
      ? hasTable
        ? "CUP_GROUP"
        : "CUP_KO"
      : "LEAGUE";
  return {
    id: record.id,
    teamId: record.teamId,
    leagueGroupTeamId: record.leagueGroupTeamId,
    leagueGroupId: record.leagueGroupId,
    groupName: record.group.name,
    regionName: record.group.regionName,
    federationCode: record.group.federationCode,
    seasonName: record.group.seasonName,
    officialTeamName: record.groupTeam.name,
    role: record.role,
    status: record.status,
    phaseType: record.phaseType,
    competitionKind,
    origin: record.origin,
    isManualPrimary: record.isManualPrimary,
    hasTable,
    standingsStatus: record.group.standingsStatus,
    matchConfidence: record.matchConfidence,
    firstMatchAt: record.firstMatchAt ? record.firstMatchAt.toISOString() : null,
    lastMatchAt: record.lastMatchAt ? record.lastMatchAt.toISOString() : null,
    linkedAt: record.linkedAt.toISOString(),
    promotedAt: record.promotedAt ? record.promotedAt.toISOString() : null,
    archivedAt: record.archivedAt ? record.archivedAt.toISOString() : null,
    acknowledgedByStaffAt: record.acknowledgedByStaffAt
      ? record.acknowledgedByStaffAt.toISOString()
      : null,
  };
}

export class CompetitionTransitionService {
  private directoryLinker?: DirectoryLinkForTransitionPort;

  constructor(
    private readonly competitions: TeamCompetitionRepository,
    private readonly teams: TeamRepository,
    private readonly leagueSync?: LeagueSyncRepository,
    private readonly notifications: CompetitionNotificationPort = NOOP_COMPETITION_NOTIFICATION_PORT
  ) {}

  /** Verhindert zirkuläre Konstruktor-Abhängigkeit mit LeagueDirectoryService. */
  setDirectoryLinker(linker: DirectoryLinkForTransitionPort): void {
    this.directoryLinker = linker;
  }

  async listTeamCompetitions(
    viewer: ViewerContext,
    teamId: string
  ): Promise<TeamCompetitionSummaryDTO[]> {
    const team = await this.teams.findById(teamId);
    if (!team) {
      throw DomainError.notFound("Mannschaft nicht gefunden.");
    }
    if (!canViewTeam(viewer, team.id, team.clubId)) {
      throw DomainError.forbidden("Kein Zugriff auf diese Mannschaft.");
    }

    const isStaff = canManageEvents(viewer, team.id, team.clubId);
    const links = await this.competitions.listByTeam(teamId);

    return links
      .filter((link) => {
        if (link.status === "DISMISSED") return false;
        if (!isStaff && link.status === "PENDING_REVIEW") return false;
        return true;
      })
      .map(mapCompetitionLinkRecordToDTO);
  }

  /**
   * Bewertet alle verknüpften Wettbewerbe einer Mannschaft neu (z. B. nach einem Spielplan-Sync
   * oder nachdem das letzte Vorrundenspiel beendet wurde) und spiegelt den aktiven
   * Hauptwettbewerb atomar auf `Team.leagueGroupTeamId` & `Team.leagueName`.
   */
  async reevaluateTeamPrimaryCompetition(
    teamId: string,
    options: { now?: Date; notifyOnAutoPromotion?: boolean } = {}
  ): Promise<{
    primaryLinkId: string | null;
    promotedLink: TeamCompetitionLinkRecord | null;
  }> {
    const now = options.now ?? new Date();
    const notifyOnAutoPromotion = options.notifyOnAutoPromotion ?? true;

    const allLinks = await this.competitions.listByTeam(teamId);
    const activeLinks = allLinks.filter(
      (l) => l.status !== "PENDING_REVIEW" && l.status !== "DISMISSED"
    );

    if (activeLinks.length === 0) {
      await this.competitions.syncTeamPrimaryProjection(teamId, {
        leagueGroupTeamId: null,
      });
      return { primaryLinkId: null, promotedLink: null };
    }

    const previousPrimary = activeLinks.find((l) => l.role === "PRIMARY") ?? null;
    const statsList = await this.competitions.getTeamMatchStatsByLeagueGroup(
      teamId,
      now
    );
    const statsByGroup = new Map(statsList.map((s) => [s.leagueGroupId, s]));

    const resolved = resolveCompetitionStates(
      activeLinks.map((link) => {
        const stats = statsByGroup.get(link.leagueGroupId);
        return {
          id: link.id,
          phaseType: link.phaseType,
          isManualPrimary: link.isManualPrimary,
          upcomingMatchCount: stats?.upcomingMatchCount ?? 0,
          finishedMatchCount: stats?.finishedMatchCount ?? 0,
          firstMatchAt: stats?.firstMatchAt ?? link.firstMatchAt,
          lastMatchAt: stats?.lastMatchAt ?? link.lastMatchAt,
          linkedAt: link.linkedAt,
        };
      }),
      now
    );

    const resolvedById = new Map(resolved.map((r) => [r.id, r]));
    let newPrimary: TeamCompetitionLinkRecord | null = null;
    let promotedLink: TeamCompetitionLinkRecord | null = null;

    for (const link of activeLinks) {
      const target = resolvedById.get(link.id);
      if (!target) continue;
      const stats = statsByGroup.get(link.leagueGroupId);
      const nextFirst = stats?.firstMatchAt ?? link.firstMatchAt;
      const nextLast = stats?.lastMatchAt ?? link.lastMatchAt;

      const roleChanged = link.role !== target.role;
      const statusChanged = link.status !== target.status;
      const datesChanged =
        (nextFirst?.getTime() ?? null) !== (link.firstMatchAt?.getTime() ?? null) ||
        (nextLast?.getTime() ?? null) !== (link.lastMatchAt?.getTime() ?? null);

      const wasPromotedToPrimary =
        target.role === "PRIMARY" &&
        previousPrimary !== null &&
        previousPrimary.id !== link.id;

      let updated = link;
      if (roleChanged || statusChanged || datesChanged) {
        updated = await this.competitions.updateLink(link.id, {
          role: target.role,
          status: target.status,
          firstMatchAt: nextFirst,
          lastMatchAt: nextLast,
          ...(wasPromotedToPrimary
            ? {
                promotedAt: now,
                // Bei automatischem Wechsel ohne manuelle Pinning-Aktion kurz prüfen lassen
                ...(link.isManualPrimary ? {} : { acknowledgedByStaffAt: null }),
              }
            : {}),
          ...(target.status === "ARCHIVED" && !link.archivedAt
            ? { archivedAt: now }
            : {}),
        });
      }

      if (target.role === "PRIMARY") {
        newPrimary = updated;
        if (wasPromotedToPrimary) {
          promotedLink = updated;
        }
      }
    }

    if (newPrimary) {
      const displayLeagueName = `${newPrimary.group.name} (${newPrimary.group.federationCode})`;
      await this.competitions.syncTeamPrimaryProjection(teamId, {
        leagueGroupTeamId: newPrimary.leagueGroupTeamId,
        leagueName: displayLeagueName,
        leagueId: newPrimary.group.leagueId,
      });

      if (
        promotedLink &&
        !promotedLink.isManualPrimary &&
        notifyOnAutoPromotion
      ) {
        await this.notifyStaff(teamId, promotedLink.clubId, {
          title: "Neue aktive Tabelle",
          body: `Deine Mannschaft spielt jetzt in „${promotedLink.group.name}“. Die bisherige Staffel wurde archiviert – bitte kurz prüfen.`,
          competitionLinkId: promotedLink.id,
        });
      }
    }

    return {
      primaryLinkId: newPrimary?.id ?? null,
      promotedLink,
    };
  }

  /**
   * Prüft eine einzelne Mannschaft auf neu erschienene Saisonphasen (z. B. Rückrunde/Hauptrunde,
   * erstmalige Staffelveröffentlichung nach Sommerpause oder Pokal) und verknüpft eindeutige
   * Treffer vollautomatisch. Mehrdeutige Treffer landen sicher in `PENDING_REVIEW`.
   */
  async reconcileTeam(
    teamId: string,
    now: Date = new Date()
  ): Promise<CompetitionReconcileSummaryDTO> {
    const summary: CompetitionReconcileSummaryDTO = {
      teamsChecked: 1,
      autoLinkedCount: 0,
      pendingReviewCount: 0,
      promotedCount: 0,
      notificationsSent: 0,
    };

    const team = await this.competitions.findAutoSyncTeamById(teamId);
    if (!team || !team.autoCompetitionSync || !team.directoryFederationCode) {
      return summary;
    }

    const existingLinks = await this.competitions.listByTeam(teamId);
    const knownGroupTeamIds = new Set(
      existingLinks.map((l) => l.leagueGroupTeamId)
    );
    const knownGroupIds = new Set(existingLinks.map((l) => l.leagueGroupId));

    const candidates = await this.competitions.findCandidateGroupTeams({
      federationCode: team.directoryFederationCode,
      seasonName: team.seasonName,
      ageGroup: team.ageGroup,
      gender: team.gender,
    });

    const identityProfile: TeamDirectoryIdentityProfile = {
      federationCode: team.directoryFederationCode,
      regionCode: team.directoryRegionCode,
      externalClubId: team.directoryExternalClubId,
      clubName: team.directoryClubName || team.clubName,
      teamOrdinal:
        team.directoryTeamOrdinal ||
        extractTeamOrdinalFromLocalTeamName(team.teamName),
      isOutOfCompetition: team.directoryOutOfCompetition,
    };

    const unlinkedCandidates: typeof candidates = [];
    for (const candidate of candidates) {
      if (
        knownGroupTeamIds.has(candidate.leagueGroupTeamId) ||
        knownGroupIds.has(candidate.leagueGroupId)
      ) {
        continue;
      }

      const matchingExisting = existingLinks.find((l) =>
        areSameExternalCompetitionGroup(
          {
            id: l.leagueGroupId,
            federationCode: l.group.federationCode,
            seasonName: l.group.seasonName,
            name: l.group.name,
            externalGroupId: l.group.externalGroupId,
            externalUrl: l.group.externalUrl,
            isActive: l.group.isActive,
          },
          {
            id: candidate.leagueGroupId,
            federationCode: candidate.federationCode,
            seasonName: candidate.seasonName,
            name: candidate.groupName,
            externalGroupId: candidate.externalGroupId,
            externalUrl: candidate.externalUrl,
            isActive: candidate.isActive,
          }
        )
      );

      if (matchingExisting) {
        // Veralteten/deaktivierten Seed-Link nahtlos auf die aktive Live-Staffel heben (ohne Duplikat!)
        if (
          matchingExisting.status !== "DISMISSED" &&
          matchingExisting.group.isActive === false &&
          candidate.isActive !== false &&
          this.directoryLinker
        ) {
          const upgradeMatch = scoreTeamIdentityMatch(identityProfile, {
            name: candidate.name,
            clubName: candidate.clubName,
            externalClubId: candidate.externalClubId,
            federationCode: candidate.federationCode,
            regionCode: candidate.regionCode,
          });
          if (upgradeMatch.verdict === "AUTO_CONFIDENT") {
            try {
              await this.directoryLinker.linkTeamInternal(
                team.clubId,
                team.teamId,
                {
                  leagueGroupTeamId: candidate.leagueGroupTeamId,
                  autoImportSchedule: true,
                  seedGroupOpponents: false,
                  origin: matchingExisting.origin,
                  matchConfidence: upgradeMatch.score,
                  skipReevaluate: true,
                }
              );
            } catch {
              // Best-effort im Hintergrund-Job
            }
          }
        }
        continue;
      }

      unlinkedCandidates.push(candidate);
    }

    if (unlinkedCandidates.length === 0) {
      const reeval = await this.reevaluateTeamPrimaryCompetition(teamId, {
        now,
        notifyOnAutoPromotion: true,
      });
      if (reeval.promotedLink) summary.promotedCount += 1;
      return summary;
    }

    // Andere Teams desselben Vereins ausschließen (z. B. mD2 hat diese Staffel schon)
    const takenByOtherTeam = new Set(
      await this.competitions.findOtherClubTeamLinksForGroupTeams(
        team.clubId,
        team.teamId,
        unlinkedCandidates.map((c) => c.leagueGroupTeamId)
      )
    );

    const confidentLeague: Array<{
      candidate: (typeof unlinkedCandidates)[number];
      score: number;
      phaseType: ReturnType<typeof classifyCompetitionPhase>;
    }> = [];
    const confidentCup: Array<{
      candidate: (typeof unlinkedCandidates)[number];
      score: number;
    }> = [];
    const needsReview: Array<{
      candidate: (typeof unlinkedCandidates)[number];
      score: number;
      phaseType: ReturnType<typeof classifyCompetitionPhase>;
    }> = [];

    for (const candidate of unlinkedCandidates) {
      if (takenByOtherTeam.has(candidate.leagueGroupTeamId)) continue;

      const match = scoreTeamIdentityMatch(identityProfile, {
        name: candidate.name,
        clubName: candidate.clubName,
        externalClubId: candidate.externalClubId,
        federationCode: candidate.federationCode,
        regionCode: candidate.regionCode,
      });

      if (match.verdict === "NO_MATCH") continue;

      const phaseType = classifyCompetitionPhase(candidate.groupName);

      if (match.verdict === "AUTO_CONFIDENT") {
        if (phaseType === "CUP") {
          confidentCup.push({ candidate, score: match.score });
        } else {
          confidentLeague.push({ candidate, score: match.score, phaseType });
        }
      } else {
        needsReview.push({ candidate, score: match.score, phaseType });
      }
    }

    const origin: TeamCompetitionLinkOrigin =
      existingLinks.filter((l) => l.status !== "DISMISSED").length === 0
        ? "AUTO_DISCOVERY"
        : "AUTO_TRANSITION";

    const autoLinkedNames: string[] = [];
    let lastAutoLinkId: string | undefined;

    // 1. Liga-Phasen verarbeiten:
    // Genau 1 eindeutige neue Liga-Staffel -> sofort vollautomatisch verknüpfen!
    // >= 2 gleichzeitig neue Liga-Staffeln -> Safety-Guard: Staff kurz wählen lassen.
    if (confidentLeague.length === 1 && this.directoryLinker) {
      const target = confidentLeague[0];
      try {
        await this.directoryLinker.linkTeamInternal(team.clubId, team.teamId, {
          leagueGroupTeamId: target.candidate.leagueGroupTeamId,
          autoImportSchedule: true,
          seedGroupOpponents: true,
          origin,
          matchConfidence: target.score,
          skipReevaluate: true,
        });
        summary.autoLinkedCount += 1;
        autoLinkedNames.push(target.candidate.groupName);
      } catch {
        // Best-effort im Hintergrund-Job
      }
    } else if (confidentLeague.length > 1) {
      for (const item of confidentLeague.slice(0, 3)) {
        await this.competitions.upsertLink({
          clubId: team.clubId,
          teamId: team.teamId,
          leagueGroupTeamId: item.candidate.leagueGroupTeamId,
          leagueGroupId: item.candidate.leagueGroupId,
          role: "SECONDARY",
          status: "PENDING_REVIEW",
          phaseType: item.phaseType,
          origin,
          matchConfidence: item.score,
          acknowledgedByStaffAt: null,
        });
        summary.pendingReviewCount += 1;
      }
    }

    // 2. Pokal-Wettbewerbe (CUP): automatisch mitverknüpfen (nur Spielplan, nie Haupttabelle!)
    if (confidentCup.length > 0 && this.directoryLinker) {
      for (const cup of confidentCup.slice(0, 2)) {
        try {
          await this.directoryLinker.linkTeamInternal(team.clubId, team.teamId, {
            leagueGroupTeamId: cup.candidate.leagueGroupTeamId,
            autoImportSchedule: true,
            seedGroupOpponents: false,
            origin,
            matchConfidence: cup.score,
            skipReevaluate: true,
          });
          summary.autoLinkedCount += 1;
          autoLinkedNames.push(cup.candidate.groupName);
        } catch {
          // Best-effort
        }
      }
    }

    // 3. Unsichere Treffer (NEEDS_REVIEW), nur wenn kein sicherer Auto-Treffer vorlag
    const existingPendingCount = existingLinks.filter(
      (l) => l.status === "PENDING_REVIEW"
    ).length;
    if (
      confidentLeague.length === 0 &&
      needsReview.length > 0 &&
      existingPendingCount < 2
    ) {
      needsReview.sort((a, b) => b.score - a.score);
      for (const item of needsReview.slice(0, 2 - existingPendingCount)) {
        await this.competitions.upsertLink({
          clubId: team.clubId,
          teamId: team.teamId,
          leagueGroupTeamId: item.candidate.leagueGroupTeamId,
          leagueGroupId: item.candidate.leagueGroupId,
          role: "SECONDARY",
          status: "PENDING_REVIEW",
          phaseType: item.phaseType,
          origin,
          matchConfidence: item.score,
          acknowledgedByStaffAt: null,
        });
        summary.pendingReviewCount += 1;
      }
    }

    // 4. Primär-Tabelle & Status neu bewerten (ohne doppelten Push, wenn wir gleich gebündelt pushen)
    const reeval = await this.reevaluateTeamPrimaryCompetition(teamId, {
      now,
      notifyOnAutoPromotion: autoLinkedNames.length === 0,
    });
    if (reeval.promotedLink) {
      summary.promotedCount += 1;
      lastAutoLinkId = reeval.promotedLink.id;
    }

    // 5. Klare, nicht-technische Push-Benachrichtigung an Trainer & Vereins-Admins
    if (autoLinkedNames.length > 0) {
      const label = autoLinkedNames.join(", ");
      const sent = await this.notifyStaff(team.teamId, team.clubId, {
        title:
          autoLinkedNames.length === 1
            ? "Neue Staffel automatisch erkannt"
            : "Neue Wettbewerbe automatisch erkannt",
        body:
          autoLinkedNames.length === 1
            ? `${team.teamName}: „${label}“ wurde automatisch verbunden. Tippe kurz drauf, um zu prüfen, ob alles passt.`
            : `${team.teamName}: ${autoLinkedNames.length} neue Wettbewerbe (${label}) wurden automatisch verbunden. Bitte kurz prüfen.`,
        competitionLinkId: lastAutoLinkId,
      });
      if (sent) summary.notificationsSent += 1;
    } else if (summary.pendingReviewCount > 0) {
      const sent = await this.notifyStaff(team.teamId, team.clubId, {
        title: "Neue Staffel bitte kurz prüfen",
        body: `Für ${team.teamName} wurde eine mögliche neue Staffel gefunden. Mit einem Tipp kannst du sie übernehmen oder ablehnen.`,
      });
      if (sent) summary.notificationsSent += 1;
    }

    return summary;
  }

  /**
   * Läuft automatisch direkt nach jedem nächtlichen Verzeichnis-Crawl eines Verbands.
   */
  async reconcileFederationSeason(
    federationCode: string,
    seasonName: string,
    now: Date = new Date()
  ): Promise<CompetitionReconcileSummaryDTO> {
    const eligibleTeams = await this.competitions.listAutoSyncEligibleTeams({
      federationCode,
      seasonName,
    });

    const total: CompetitionReconcileSummaryDTO = {
      teamsChecked: eligibleTeams.length,
      autoLinkedCount: 0,
      pendingReviewCount: 0,
      promotedCount: 0,
      notificationsSent: 0,
    };

    for (const team of eligibleTeams) {
      try {
        const res = await this.reconcileTeam(team.teamId, now);
        total.autoLinkedCount += res.autoLinkedCount;
        total.pendingReviewCount += res.pendingReviewCount;
        total.promotedCount += res.promotedCount;
        total.notificationsSent += res.notificationsSent;
      } catch {
        // Fehler bei einem einzelnen Team darf andere Teams nicht blockieren
      }
    }

    return total;
  }

  /**
   * Manueller Staff-Trigger („Nach neuen Staffeln suchen“) — z. B. im einfachen Korrektur-Dialog.
   */
  async triggerTeamReconcile(
    viewer: ViewerContext,
    teamId: string
  ): Promise<CompetitionReconcileSummaryDTO> {
    const team = await this.teams.findById(teamId);
    if (!team) {
      throw DomainError.notFound("Mannschaft nicht gefunden.");
    }
    if (!canManageEvents(viewer, team.id, team.clubId)) {
      throw DomainError.forbidden(
        "Nur Trainer, Co-Trainer oder Vereins-Admins dürfen nach neuen Staffeln suchen."
      );
    }
    return this.reconcileTeam(teamId);
  }

  /**
   * Einfache, nicht-technische Staff-Korrekturaktionen:
   *  - `ACKNOWLEDGE`: „Passt so“ (bestätigt automatischen Wechsel)
   *  - `SET_PRIMARY`: „Als aktuelle Tabelle nutzen“
   *  - `CONFIRM`: „Ja, übernehmen“ (übernimmt geprüften Vorschlag inkl. Spielplan & Tabelle)
   *  - `DISMISS`: „Rückgängig / Ignorieren“ (stellt vorherige Tabelle wieder her & schlägt Staffel nie wieder vor)
   */
  async applyStaffAction(
    viewer: ViewerContext,
    teamId: string,
    linkId: string,
    rawInput: unknown
  ): Promise<{
    competitions: TeamCompetitionSummaryDTO[];
    message: string;
  }> {
    const team = await this.teams.findById(teamId);
    if (!team) {
      throw DomainError.notFound("Mannschaft nicht gefunden.");
    }
    if (!canManageEvents(viewer, team.id, team.clubId)) {
      throw DomainError.forbidden(
        "Nur Trainer, Co-Trainer oder Vereins-Admins dürfen Wettbewerbe verwalten."
      );
    }

    const parsed = UpdateTeamCompetitionActionSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw DomainError.validation(
        "Ungültige Aktion für den Wettbewerb.",
        parsed.error.flatten().fieldErrors
      );
    }

    const link = await this.competitions.findById(linkId);
    if (!link || link.teamId !== teamId) {
      throw DomainError.notFound("Wettbewerbs-Verknüpfung nicht gefunden.");
    }

    const now = new Date();
    const { action } = parsed.data;
    let message = "Wettbewerb aktualisiert.";

    if (action === "ACKNOWLEDGE") {
      await this.competitions.updateLink(link.id, {
        acknowledgedByStaffAt: now,
      });
      message = "Bestätigt – alles bleibt wie eingerichtet.";
    } else if (action === "SET_PRIMARY") {
      if (link.phaseType === "CUP") {
        throw DomainError.validation(
          "Ein Pokal-Wettbewerb hat keine Liga-Tabelle und kann nicht als Haupttabelle gesetzt werden."
        );
      }
      const siblings = await this.competitions.listByTeam(teamId);
      for (const s of siblings) {
        if (s.id !== link.id && s.isManualPrimary) {
          await this.competitions.updateLink(s.id, { isManualPrimary: false });
        }
      }
      await this.competitions.updateLink(link.id, {
        isManualPrimary: true,
        role: "PRIMARY",
        status: "ACTIVE",
        acknowledgedByStaffAt: now,
      });
      await this.reevaluateTeamPrimaryCompetition(teamId, {
        now,
        notifyOnAutoPromotion: false,
      });
      message = `„${link.group.name}“ wird jetzt als aktuelle Tabelle angezeigt.`;
    } else if (action === "CONFIRM") {
      if (this.directoryLinker) {
        await this.directoryLinker.linkTeamInternal(team.clubId, team.id, {
          leagueGroupTeamId: link.leagueGroupTeamId,
          autoImportSchedule: true,
          seedGroupOpponents: link.phaseType !== "CUP",
          origin: "MANUAL",
          matchConfidence: link.matchConfidence,
          skipReevaluate: true,
        });
      }
      await this.competitions.updateLink(link.id, {
        status: "ACTIVE",
        acknowledgedByStaffAt: now,
      });
      await this.reevaluateTeamPrimaryCompetition(teamId, {
        now,
        notifyOnAutoPromotion: false,
      });
      message = `„${link.group.name}“ (${COMPETITION_PHASE_LABELS[link.phaseType]}) wurde übernommen.`;
    } else if (action === "DISMISS") {
      // Eventuell automatisch angelegte Importquelle sauber entfernen, damit keine falschen Spiele weiter synchronisiert werden
      if (this.leagueSync) {
        const sources = await this.leagueSync.listSourcesByTeam(teamId);
        const matchingSource = sources.find(
          (s) => s.leagueGroupTeamId === link.leagueGroupTeamId
        );
        if (matchingSource) {
          await this.leagueSync.deleteSource(matchingSource.id);
        }
      }
      await this.competitions.updateLink(link.id, {
        status: "DISMISSED",
        role: "ARCHIVED",
        isManualPrimary: false,
        acknowledgedByStaffAt: now,
      });
      await this.reevaluateTeamPrimaryCompetition(teamId, {
        now,
        notifyOnAutoPromotion: false,
      });
      message = `„${link.group.name}“ wurde entfernt und wird nicht erneut vorgeschlagen.`;
    }

    const updatedList = await this.listTeamCompetitions(viewer, teamId);
    return { competitions: updatedList, message };
  }

  async removeCompetition(
    viewer: ViewerContext,
    teamId: string,
    linkId: string
  ): Promise<TeamCompetitionSummaryDTO[]> {
    const team = await this.teams.findById(teamId);
    if (!team) {
      throw DomainError.notFound("Mannschaft nicht gefunden.");
    }
    if (!canManageEvents(viewer, team.id, team.clubId)) {
      throw DomainError.forbidden(
        "Nur Trainer, Co-Trainer oder Vereins-Admins dürfen Wettbewerbe entfernen."
      );
    }

    const link = await this.competitions.findById(linkId);
    if (!link || link.teamId !== teamId) {
      throw DomainError.notFound("Wettbewerbs-Verknüpfung nicht gefunden.");
    }

    if (this.leagueSync) {
      const sources = await this.leagueSync.listSourcesByTeam(teamId);
      const matchingSource = sources.find(
        (s) => s.leagueGroupTeamId === link.leagueGroupTeamId
      );
      if (matchingSource) {
        await this.leagueSync.deleteSource(matchingSource.id);
      }
    }

    await this.competitions.deleteLink(link.id);
    await this.reevaluateTeamPrimaryCompetition(teamId, {
      notifyOnAutoPromotion: false,
    });

    return this.listTeamCompetitions(viewer, teamId);
  }

  private async notifyStaff(
    teamId: string,
    clubId: string,
    input: { title: string; body: string; competitionLinkId?: string }
  ): Promise<boolean> {
    try {
      const userIds = await this.competitions.listStaffPushRecipientUserIds(
        teamId,
        clubId
      );
      if (userIds.length === 0) return false;

      const team = await this.teams.findById(teamId);
      await this.notifications.notifyStaffTransition({
        userIds,
        teamId,
        teamName: team?.name ?? "Mannschaft",
        title: input.title,
        body: input.body,
        url: `throwoff://tabelle?teamId=${encodeURIComponent(teamId)}`,
        competitionLinkId: input.competitionLinkId,
      });
      return true;
    } catch {
      return false;
    }
  }
}
