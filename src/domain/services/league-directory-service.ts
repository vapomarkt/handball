import type { TeamCompetitionRepository } from "../adapters/competition-repository";
import { LeagueProviderRegistry } from "../adapters/league-data-provider";
import { LeagueDirectoryRepository } from "../adapters/league-directory-repository";
import {
  FetchTextFn,
  LeagueSyncRepository,
} from "../adapters/league-provider";
import { ScoutingRepository } from "../adapters/m4-repositories";
import { TeamRepository } from "../adapters/repositories";
import { getFederationConfig } from "../data/federation-registry";
import { DomainError } from "../errors";
import { canManageEvents, ViewerContext } from "../policies/rbac";
import type { TeamCompetitionLinkOrigin } from "../schemas/competition";
import {
  isDirectoryManagedProvider,
  isNuligaProvider,
  LeagueProviderType,
} from "../schemas/league";
import {
  LeagueDirectoryFederationOptionDTO,
  LeagueDirectoryGroupedCompetitionDTO,
  LeagueDirectoryMatchSuggestionDTO,
  LeagueDirectorySearchQuerySchema,
  LeagueDirectorySearchResponseDTO,
  LeagueGroupDTO,
  LinkTeamToDirectorySchema,
  TeamLeagueLinkResultDTO,
} from "../schemas/league-directory";
import {
  areSameExternalCompetitionGroup,
  buildDirectoryTeamIdentityKey,
  parseOfficialTeamIdentity,
} from "./competition-identity";
import {
  classifyCompetitionPhase,
  getCompetitionPhaseRank,
} from "./competition-phase";
import type { CompetitionTransitionService } from "./competition-transition-service";
import { LeagueSyncService } from "./league-sync-service";
import { resolveNuligaTeamFeed } from "./nuliga-feed-resolver";
import type { StandingsSyncPort } from "./standings-service";

const NOISE_WORDS = new Set([
  "tus",
  "tsv",
  "vfl",
  "sv",
  "tv",
  "sg",
  "hsg",
  "jsg",
  "mjsg",
  "wjsg",
  "hl",
  "hv",
  "atsv",
  "mtv",
  "ev",
  "e.v.",
  "handball",
  "sc",
  "fc",
  "uhc",
  "union",
]);

export function normalizeClubText(value: string): string {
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

export function computeClubMatchScore(
  queryClubName: string,
  candidateTeamName: string,
  candidateClubName: string
): { score: number; reason: string } {
  const qNorm = normalizeClubText(queryClubName);
  if (qNorm.length < 2) return { score: 0, reason: "" };

  const teamNorm = normalizeClubText(candidateTeamName);
  const clubNorm = normalizeClubText(candidateClubName);

  if (qNorm === teamNorm || qNorm === clubNorm) {
    return { score: 100, reason: "Exakter Vereinsname" };
  }
  if (
    teamNorm.includes(qNorm) ||
    clubNorm.includes(qNorm) ||
    qNorm.includes(clubNorm)
  ) {
    return { score: 85, reason: "Vereinsname stimmt überein" };
  }

  const qTokens = qNorm
    .split(" ")
    .filter((t) => t.length >= 3 && !NOISE_WORDS.has(t));
  const cTokens = new Set(
    `${teamNorm} ${clubNorm}`
      .split(" ")
      .filter((t) => t.length >= 3 && !NOISE_WORDS.has(t))
  );

  if (qTokens.length === 0 || cTokens.size === 0) {
    return { score: 0, reason: "" };
  }

  let matched = 0;
  for (const token of qTokens) {
    for (const cToken of cTokens) {
      if (
        cToken === token ||
        cToken.startsWith(token) ||
        token.startsWith(cToken)
      ) {
        matched += 1;
        break;
      }
    }
  }

  if (matched === 0) return { score: 0, reason: "" };
  const ratio = matched / qTokens.length;
  const score = Math.round(45 + ratio * 35);
  return {
    score,
    reason:
      matched === qTokens.length
        ? "Alle Stichwörter stimmen überein"
        : "Ähnlicher Vereinsname",
  };
}

export type ClubLogoAutoImporter = (
  clubId: string,
  hints: {
    clubName: string;
    sourceUrl?: string | null;
    federationCode?: string;
  }
) => Promise<unknown>;

export class LeagueDirectoryService {
  constructor(
    private readonly directory: LeagueDirectoryRepository,
    private readonly teams: TeamRepository,
    private readonly leagueSyncRepo: LeagueSyncRepository,
    private readonly leagueSyncService: LeagueSyncService,
    private readonly scouting?: ScoutingRepository,
    private readonly fetchText?: FetchTextFn,
    private readonly clubLogoAutoImporter?: ClubLogoAutoImporter,
    private readonly providerRegistry?: LeagueProviderRegistry,
    private readonly standingsSync?: StandingsSyncPort,
    private readonly competitionRepo?: TeamCompetitionRepository,
    private readonly competitionTransition?: CompetitionTransitionService
  ) {}

  async search(rawQuery: unknown): Promise<LeagueDirectorySearchResponseDTO> {
    const parsed = LeagueDirectorySearchQuerySchema.safeParse(rawQuery);
    if (!parsed.success) {
      throw DomainError.validation(
        "Ungültige Suchparameter für das Liga-Verzeichnis.",
        parsed.error.flatten().fieldErrors
      );
    }

    const query = parsed.data;
    const allGroups = await this.directory.findGroupsWithTeams({
      countryCode: query.countryCode,
      federationCode: query.federationCode,
      seasonName: query.seasonName,
      ageGroup: query.ageGroup,
      gender: query.gender,
      leagueId: query.leagueId,
    });

    // Verbände im Suchergebnis aggregieren (ermöglicht bundesweite / europaweite Filterung)
    const fedMap = new Map<
      string,
      { count: number; provider: LeagueProviderType | null; countryCode: string }
    >();
    for (const g of allGroups) {
      const existing = fedMap.get(g.federationCode);
      if (existing) {
        existing.count += 1;
      } else {
        fedMap.set(g.federationCode, {
          count: 1,
          provider: g.externalProvider ?? null,
          countryCode: g.countryCode || query.countryCode,
        });
      }
    }

    const federations: LeagueDirectoryFederationOptionDTO[] = Array.from(
      fedMap.entries()
    )
      .map(([code, info]) => {
        const cfg = getFederationConfig(code);
        return {
          code,
          name: cfg?.name ?? code,
          countryCode: info.countryCode,
          provider: info.provider,
          groupCount: info.count,
        };
      })
      .sort((a, b) => a.name.localeCompare(b.name, "de"));

    // Regionen aggregieren (vor regionCode- und q-Filter, damit alle Regionen wählbar bleiben)
    const regionMap = new Map<string, { name: string; count: number }>();
    for (const g of allGroups) {
      const existing = regionMap.get(g.regionCode);
      if (existing) {
        existing.count += 1;
      } else {
        regionMap.set(g.regionCode, { name: g.regionName, count: 1 });
      }
    }
    const regions = Array.from(regionMap.entries())
      .map(([code, info]) => ({
        code,
        name: info.name,
        groupCount: info.count,
      }))
      .sort((a, b) => {
        if (query.federationCode) {
          if (a.code === query.federationCode) return -1;
          if (b.code === query.federationCode) return 1;
        }
        return a.name.localeCompare(b.name, "de");
      });

    // Auto-Suggest anhand des Vereinsnamens über alle passenden Gruppen,
    // gebündelt nach realer Mannschafts-Identität (z. B. Vorrunde + Rückrunde + Pokal gemeinsam)
    const rawMatches: Array<{
      identityKey: string;
      team: LeagueGroupDTO["teams"][number];
      group: Omit<LeagueGroupDTO, "teams">;
      opponentCount: number;
      score: number;
      matchReason: string;
      phaseType: ReturnType<typeof classifyCompetitionPhase>;
    }> = [];

    if (query.clubName && query.clubName.trim().length >= 2) {
      for (const group of allGroups) {
        const { teams: groupTeams, ...groupMeta } = group;
        const phaseType = classifyCompetitionPhase(group.name);
        for (const team of groupTeams) {
          const { score, reason } = computeClubMatchScore(
            query.clubName,
            team.name,
            team.clubName
          );
          if (score >= 55) {
            rawMatches.push({
              identityKey: buildDirectoryTeamIdentityKey({
                federationCode: group.federationCode,
                seasonName: group.seasonName,
                ageGroup: group.ageGroup,
                gender: group.gender,
                officialTeamName: team.name,
                clubName: team.clubName,
                externalClubId: team.externalClubId,
              }),
              team,
              group: groupMeta,
              opponentCount: Math.max(0, groupTeams.length - 1),
              score: score + (team.hasIcalFeed ? 5 : 0),
              matchReason: reason,
              phaseType,
            });
          }
        }
      }
    }

    const groupedByIdentity = new Map<string, typeof rawMatches>();
    for (const item of rawMatches) {
      const list = groupedByIdentity.get(item.identityKey);
      if (list) {
        list.push(item);
      } else {
        groupedByIdentity.set(item.identityKey, [item]);
      }
    }

    const suggestions: LeagueDirectoryMatchSuggestionDTO[] = [];
    for (const items of groupedByIdentity.values()) {
      // Höchste Liga-Phase als empfohlene Hauptstaffel zuerst (keine Pokale als Primary, wenn Liga da ist)
      items.sort((a, b) => {
        const aIsCup = a.phaseType === "CUP" ? 1 : 0;
        const bIsCup = b.phaseType === "CUP" ? 1 : 0;
        if (aIsCup !== bIsCup) return aIsCup - bIsCup;
        const phaseDiff =
          getCompetitionPhaseRank(b.phaseType) -
          getCompetitionPhaseRank(a.phaseType);
        if (phaseDiff !== 0) return phaseDiff;
        return b.score - a.score;
      });

      const primary = items[0];
      const bestScore = Math.max(...items.map((i) => i.score));
      const groupedCompetitions: LeagueDirectoryGroupedCompetitionDTO[] =
        items.map((item, idx) => ({
          team: item.team,
          group: item.group,
          opponentCount: item.opponentCount,
          phaseType: item.phaseType,
          isRecommendedPrimary: idx === 0,
        }));

      suggestions.push({
        team: primary.team,
        group: primary.group,
        opponentCount: primary.opponentCount,
        score: bestScore,
        matchReason: primary.matchReason,
        phaseType: primary.phaseType,
        ...(groupedCompetitions.length > 1 ? { groupedCompetitions } : {}),
      });
    }
    suggestions.sort((a, b) => b.score - a.score);

    // Eindeutiger, hochkonfidenter Treffer -> direkt im Onboarding vorauswählbar!
    const topSuggestion = suggestions[0] ?? null;
    const secondSuggestion = suggestions[1] ?? null;
    const autoPreselectSuggestionId =
      topSuggestion &&
      topSuggestion.score >= 90 &&
      (!secondSuggestion || topSuggestion.score - secondSuggestion.score >= 15)
        ? topSuggestion.team.id
        : null;

    // Gruppen nach Region & Suchbegriff filtern
    const normalizedQ = normalizeClubText(query.q ?? "");
    const groups: LeagueGroupDTO[] = allGroups
      .filter((group) => {
        if (query.regionCode && group.regionCode !== query.regionCode) {
          return false;
        }
        if (!normalizedQ) return true;

        const groupHaystack = normalizeClubText(
          `${group.name} ${group.shortName ?? ""} ${group.regionName} ${group.regionCode} ${group.federationCode}`
        );
        if (groupHaystack.includes(normalizedQ)) return true;

        return group.teams.some((t) =>
          normalizeClubText(`${t.name} ${t.clubName} ${t.shortName ?? ""}`).includes(
            normalizedQ
          )
        );
      })
      .sort((a, b) => a.name.localeCompare(b.name, "de"));

    return {
      countryCode: query.countryCode,
      federationCode: query.federationCode ?? null,
      federations,
      regions,
      suggestions: suggestions.slice(0, 6),
      autoPreselectSuggestionId,
      groups,
    };
  }

  async linkTeamToDirectoryTeam(
    viewer: ViewerContext,
    teamId: string,
    rawInput: unknown
  ): Promise<TeamLeagueLinkResultDTO> {
    const team = await this.teams.findById(teamId);
    if (!team) {
      throw DomainError.notFound("Mannschaft nicht gefunden.");
    }
    if (!canManageEvents(viewer, team.id, team.clubId)) {
      throw DomainError.forbidden(
        "Nur Trainer, Co-Trainer oder Vereins-Admins dürfen Mannschaften mit einer Liga-Staffel verknüpfen."
      );
    }

    const parsed = LinkTeamToDirectorySchema.safeParse(rawInput);
    if (!parsed.success) {
      throw DomainError.validation(
        "Ungültige Verknüpfungsdaten.",
        parsed.error.flatten().fieldErrors
      );
    }

    return this.linkTeamInternal(team.clubId, team.id, {
      ...parsed.data,
      origin: "MANUAL",
    });
  }

  /**
   * Interne Verknüpfung für Onboarding, ClubService & Auto-Transition.
   * Unterstützt 1:N-Mehrwettbewerbe (z. B. Vorrunde + Rückrunde + Pokal) ohne
   * alte Importquellen oder historische Spiele anderer Saisonphasen zu löschen.
   */
  async linkTeamInternal(
    clubId: string,
    teamId: string,
    input: {
      leagueGroupTeamId: string;
      additionalLeagueGroupTeamIds?: string[];
      autoImportSchedule: boolean;
      seedGroupOpponents: boolean;
      origin?: TeamCompetitionLinkOrigin;
      matchConfidence?: number | null;
      skipReevaluate?: boolean;
    }
  ): Promise<TeamLeagueLinkResultDTO> {
    const groupTeam = await this.directory.findGroupTeamById(
      input.leagueGroupTeamId
    );
    if (!groupTeam) {
      throw DomainError.notFound(
        "Die ausgewählte Mannschaft wurde im Liga-Verzeichnis nicht gefunden."
      );
    }

    const resolvedProvider: LeagueProviderType = groupTeam.group.externalProvider;
    const providerAdapter = this.providerRegistry?.get(resolvedProvider) ?? null;
    const displayLeagueName = `${groupTeam.group.name} (${groupTeam.group.federationCode})`;
    const phaseType = classifyCompetitionPhase(groupTeam.group.name);
    const parsedIdentity = parseOfficialTeamIdentity(
      groupTeam.name,
      groupTeam.clubName
    );
    const origin: TeamCompetitionLinkOrigin = input.origin ?? "MANUAL";

    // Feed-URL best-effort live auflösen (z. B. nuLiga Webcal)
    let feedUrl = groupTeam.icalUrl;
    if (!feedUrl) {
      try {
        if (providerAdapter?.resolveTeamFeedUrl) {
          feedUrl = await providerAdapter.resolveTeamFeedUrl(groupTeam);
        } else if (isNuligaProvider(resolvedProvider) && this.fetchText) {
          feedUrl = await resolveNuligaTeamFeed(this.fetchText, {
            clubName: groupTeam.clubName,
            teamName: groupTeam.name,
            groupName: groupTeam.group.name,
            federationCode: groupTeam.group.federationCode,
            groupUrl: groupTeam.group.externalUrl,
            teamUrl: groupTeam.externalUrl,
          });
        }
        if (feedUrl) {
          await this.directory.updateGroupTeamIcalUrl(groupTeam.id, feedUrl);
        }
      } catch {
        // Auflösung ist best effort – die Verknüpfung soll trotzdem bestehen.
      }
    }

    // Bestätigte Verbands-Identität für künftige automatische Phasenübergänge speichern
    const identityUpdate = {
      directoryFederationCode: groupTeam.group.federationCode,
      directoryRegionCode: groupTeam.group.regionCode,
      directoryExternalClubId: groupTeam.externalClubId ?? undefined,
      directoryClubName: parsedIdentity.baseClubName,
      directoryTeamOrdinal: parsedIdentity.ordinal,
      directoryOutOfCompetition: parsedIdentity.isOutOfCompetition,
    };

    const replacedGroupTeamIds = new Set<string>();
    if (this.competitionRepo) {
      await this.competitionRepo.updateTeamDirectoryIdentity(
        teamId,
        identityUpdate
      );

      // Veraltete / doppelte Verknüpfungen auf dieselbe reale Verbandsstaffel bereinigen
      // (z. B. Seed-Eintrag HVNB-2627-HRLU-... vs. live gecrawlte Staffel HVNB-2627-HRLS-...)
      const existingLinks = await this.competitionRepo.listByTeam(teamId);
      const duplicateLinks = existingLinks.filter(
        (existing) =>
          existing.leagueGroupTeamId !== groupTeam.id &&
          areSameExternalCompetitionGroup(
            {
              id: existing.leagueGroupId,
              federationCode: existing.group.federationCode,
              seasonName: existing.group.seasonName,
              name: existing.group.name,
              externalGroupId: existing.group.externalGroupId,
              externalUrl: existing.group.externalUrl,
              isActive: existing.group.isActive,
            },
            {
              id: groupTeam.group.id,
              federationCode: groupTeam.group.federationCode,
              seasonName: groupTeam.group.seasonName,
              name: groupTeam.group.name,
              externalGroupId: groupTeam.group.externalGroupId,
              externalUrl: groupTeam.group.externalUrl,
              isActive: true,
            }
          )
      );
      const preserveManualPrimary = duplicateLinks.some(
        (d) => d.isManualPrimary
      );
      for (const dup of duplicateLinks) {
        replacedGroupTeamIds.add(dup.leagueGroupTeamId);
        await this.competitionRepo.deleteLink(dup.id);
      }

      // 1:N TeamCompetitionLink anlegen/aktualisieren
      const isAutoOrigin =
        origin === "AUTO_DISCOVERY" || origin === "AUTO_TRANSITION";
      await this.competitionRepo.upsertLink({
        clubId,
        teamId,
        leagueGroupTeamId: groupTeam.id,
        leagueGroupId: groupTeam.group.id,
        role: phaseType === "CUP" ? "SECONDARY" : "PRIMARY",
        status: "ACTIVE",
        phaseType,
        origin,
        ...(preserveManualPrimary ? { isManualPrimary: true } : {}),
        matchConfidence: input.matchConfidence ?? 100,
        acknowledgedByStaffAt: isAutoOrigin ? null : new Date(),
      });
    } else {
      await this.teams.update(teamId, {
        leagueId: groupTeam.group.leagueId ?? undefined,
        leagueName: displayLeagueName,
        leagueGroupTeamId: groupTeam.id,
        ...identityUpdate,
      });
    }

    // Legacy-Projektion sofort setzen, falls noch kein Primary-Link gesetzt war oder keine Transition-Engine aktiv
    if (!this.competitionTransition) {
      await this.teams.update(teamId, {
        leagueId: groupTeam.group.leagueId ?? undefined,
        leagueName: displayLeagueName,
        leagueGroupTeamId: groupTeam.id,
        ...identityUpdate,
      });
    }

    // Nur die Importquelle DIESER spezifischen Staffel (inkl. ersetzter Duplikat-Staffel) aktualisieren – Quellen anderer Phasen (Vorrunde/Pokal) bleiben erhalten!
    const existingSources = await this.leagueSyncRepo.listSourcesByTeam(teamId);
    for (const src of existingSources) {
      if (
        src.leagueGroupTeamId === groupTeam.id ||
        (src.leagueGroupTeamId && replacedGroupTeamIds.has(src.leagueGroupTeamId))
      ) {
        await this.leagueSyncRepo.deleteSource(src.id);
      }
    }

    const canSyncDirectlyWithoutIcal =
      Boolean(providerAdapter?.capabilities.directScheduleSync) ||
      resolvedProvider === "HANDBALL360" ||
      (isNuligaProvider(resolvedProvider) &&
        Boolean(this.fetchText) &&
        Boolean(groupTeam.externalUrl || groupTeam.group.externalUrl));

    const providerConfig: Record<string, unknown> = {
      countryCode: groupTeam.group.countryCode,
      federationCode: groupTeam.group.federationCode,
      externalGroupId: groupTeam.group.externalGroupId,
      externalTeamId: groupTeam.externalTeamId,
      externalClubId: groupTeam.externalClubId ?? null,
      ...(groupTeam.providerMeta ?? {}),
    };

    const createdSource = await this.leagueSyncRepo.createSource(clubId, teamId, {
      provider: resolvedProvider,
      leagueGroupTeamId: groupTeam.id,
      name: `${groupTeam.group.name} (${groupTeam.group.federationCode})`,
      sourceUrl: feedUrl ?? null,
      teamNameMatch: groupTeam.name,
      providerConfig,
      isEnabled: Boolean(feedUrl) || canSyncDirectlyWithoutIcal,
      syncIntervalMinutes: 60,
    });
    const sourceId = createdSource.id;

    let syncSummary = null;
    let syncWarning: string | null = null;

    if (input.autoImportSchedule) {
      if (!feedUrl && !canSyncDirectlyWithoutIcal) {
        syncWarning =
          "Die Mannschaft ist verknüpft, aber für diese Staffel ist noch kein automatischer Spielplan-Feed hinterlegt. Du kannst unter Termine → Liga-Sync jederzeit eine Feed-URL oder CSV ergänzen.";
      } else {
        try {
          syncSummary = await this.leagueSyncService.syncSourceById(sourceId);
        } catch (err) {
          syncWarning =
            err instanceof Error
              ? `Verknüpfung gespeichert, aber der erste Spielplan-Abruf ist fehlgeschlagen (${err.message}). Der automatische Sync versucht es stündlich erneut.`
              : "Verknüpfung gespeichert, aber der erste Spielplan-Abruf ist fehlgeschlagen.";
        }
      }
    }

    let seededOpponentsCount = 0;
    if (input.seedGroupOpponents && this.scouting && phaseType !== "CUP") {
      const existingOpponents = await this.scouting.listOpponentsByTeam(
        teamId,
        false
      );
      const existingNames = new Set(
        existingOpponents.map((o) => normalizeClubText(o.name))
      );

      for (const sibling of groupTeam.siblingTeams) {
        if (sibling.id === groupTeam.id) continue;
        if (existingNames.has(normalizeClubText(sibling.name))) continue;
        try {
          await this.scouting.createOpponent(clubId, teamId, {
            name: sibling.name,
            leagueName: groupTeam.group.name,
            externalUrl: sibling.externalUrl ?? null,
            defenseSystems: [],
            attackSystems: [],
            transitionNotes: null,
            strengths: null,
            weaknesses: null,
            generalNotes: `Automatisch aus ${groupTeam.group.federationCode}-Staffel „${groupTeam.group.name}“ übernommen.`,
          });
          existingNames.add(normalizeClubText(sibling.name));
          seededOpponentsCount += 1;
        } catch {
          // Idempotenz-Schutz bei Parallelität (Unique Constraint [teamId, name])
        }
      }
    }

    if (this.standingsSync && !syncSummary) {
      try {
        await this.standingsSync.syncGroupStandings(groupTeam.group.id, {
          bestEffort: true,
        });
        if (phaseType === "CUP" && this.standingsSync.syncGroupMatches) {
          await this.standingsSync.syncGroupMatches(groupTeam.group.id, {
            bestEffort: true,
          });
        }
      } catch {
        // Best effort: Verknüpfung bleibt auch ohne sofortigen Tabellen-/Pokalabruf bestehen.
      }
    }

    if (this.clubLogoAutoImporter) {
      try {
        await this.clubLogoAutoImporter(clubId, {
          clubName: groupTeam.clubName,
          sourceUrl: groupTeam.group.externalUrl,
          federationCode: groupTeam.group.federationCode,
        });
      } catch {
        // Best effort: Verknüpfung bleibt auch ohne Logo bestehen.
      }
    }

    // Weitere gebündelte Saison-Wettbewerbe (z. B. abgeschlossene Vorrunde + Pokal im Onboarding) mitverknüpfen
    let additionalLinkedCount = 0;
    const extras = (input.additionalLeagueGroupTeamIds ?? []).filter(
      (id) => id !== input.leagueGroupTeamId
    );
    for (const extraId of extras) {
      try {
        await this.linkTeamInternal(clubId, teamId, {
          leagueGroupTeamId: extraId,
          autoImportSchedule: input.autoImportSchedule,
          seedGroupOpponents: input.seedGroupOpponents,
          origin,
          skipReevaluate: true,
        });
        additionalLinkedCount += 1;
      } catch {
        // Best effort für Zusatzwettbewerbe
      }
    }

    // Rollen (PRIMARY / UPCOMING / ARCHIVED / CUP) und Team-Projektion sauber neu berechnen
    if (this.competitionTransition && !input.skipReevaluate) {
      await this.competitionTransition.reevaluateTeamPrimaryCompetition(teamId, {
        notifyOnAutoPromotion: false,
      });
    }

    return {
      teamId,
      leagueId: groupTeam.group.leagueId,
      leagueName: displayLeagueName,
      leagueGroupTeamId: groupTeam.id,
      officialTeamName: groupTeam.name,
      groupName: groupTeam.group.name,
      regionName: groupTeam.group.regionName,
      federationCode: groupTeam.group.federationCode,
      countryCode: groupTeam.group.countryCode,
      provider: resolvedProvider,
      sourceId,
      hasIcalFeed: Boolean(feedUrl),
      syncSummary,
      syncWarning,
      seededOpponentsCount,
      ...(additionalLinkedCount > 0 ? { additionalLinkedCount } : {}),
    };
  }

  async unlinkTeamFromDirectory(
    viewer: ViewerContext,
    teamId: string
  ): Promise<void> {
    const team = await this.teams.findById(teamId);
    if (!team) {
      throw DomainError.notFound("Mannschaft nicht gefunden.");
    }
    if (!canManageEvents(viewer, team.id, team.clubId)) {
      throw DomainError.forbidden(
        "Nur Trainer, Co-Trainer oder Vereins-Admins dürfen die Liga-Verknüpfung lösen."
      );
    }

    await this.teams.update(teamId, { leagueGroupTeamId: null });

    if (this.competitionRepo) {
      const links = await this.competitionRepo.listByTeam(teamId);
      for (const link of links) {
        await this.competitionRepo.deleteLink(link.id);
      }
    }

    const sources = await this.leagueSyncRepo.listSourcesByTeam(teamId);
    for (const src of sources) {
      if (isDirectoryManagedProvider(src.provider) || src.leagueGroupTeamId) {
        await this.leagueSyncRepo.deleteSource(src.id);
      }
    }
  }
}
