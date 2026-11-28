import {
  isDirectoryManagedProvider,
  LEAGUE_PROVIDER_LABELS,
  type LeagueImportSourceDTO,
} from "../schemas/league";

export type LeagueConnectionKind =
  | "DIRECTORY_LINKED"
  | "FEED_LINKED"
  | "UNLINKED";

export type LeagueConnectionHealth =
  | "HEALTHY"
  | "PENDING_FIRST_SYNC"
  | "ERROR"
  | "MANUAL_ONLY";

export interface LeagueSyncStatusContext {
  clubName?: string | null;
  teamName?: string | null;
  leagueName?: string | null;
  hasLeagueLink?: boolean;
}

export interface LeagueSyncStatusOverview {
  kind: LeagueConnectionKind;
  isConnected: boolean;
  health: LeagueConnectionHealth;
  primarySource: LeagueImportSourceDTO | null;
  additionalSources: LeagueImportSourceDTO[];
  canSyncPrimary: boolean;
  providerLabel: string | null;
  datasetTitle: string | null;
  datasetSubtitle: string | null;
  federationCode: string | null;
  syncIntervalLabel: string | null;
}

/**
 * Prüft, ob eine Importquelle aktiv manuell/automatisch synchronisiert werden kann.
 */
export function isSourceSyncable(source: LeagueImportSourceDTO): boolean {
  if (source.provider === "ICAL_URL") {
    return Boolean(source.sourceUrl);
  }
  if (isDirectoryManagedProvider(source.provider)) {
    return Boolean(
      source.sourceUrl || source.leagueGroupTeamId || source.providerConfig
    );
  }
  return false;
}

export function formatSyncIntervalLabel(syncIntervalMinutes: number): string {
  if (!Number.isFinite(syncIntervalMinutes) || syncIntervalMinutes <= 0) {
    return "Automatischer Abgleich";
  }
  if (syncIntervalMinutes === 60) {
    return "Automatischer Abgleich (stündlich)";
  }
  if (syncIntervalMinutes < 60) {
    return `Automatischer Abgleich (alle ${syncIntervalMinutes} Min.)`;
  }
  if (syncIntervalMinutes % 60 === 0) {
    const hours = syncIntervalMinutes / 60;
    return `Automatischer Abgleich (alle ${hours} Std.)`;
  }
  return `Automatischer Abgleich (alle ${syncIntervalMinutes} Min.)`;
}

function readFederationCode(source: LeagueImportSourceDTO): string | null {
  const raw = source.providerConfig?.federationCode;
  if (typeof raw === "string" && raw.trim().length > 0) {
    return raw.trim().toUpperCase();
  }
  return null;
}

function resolveHealthForSource(
  source: LeagueImportSourceDTO,
  canSync: boolean
): LeagueConnectionHealth {
  if (source.lastSyncStatus === "ERROR") {
    return "ERROR";
  }
  if (!canSync && !source.isEnabled) {
    return "MANUAL_ONLY";
  }
  if (source.lastSyncStatus === "SUCCESS") {
    return "HEALTHY";
  }
  return canSync || source.isEnabled ? "PENDING_FIRST_SYNC" : "MANUAL_ONLY";
}

/**
 * Leitet aus den Importquellen und Team-Metadaten einen eindeutigen
 * Verbindungsstatus für die UI ab (Verbands-Datensatz > iCal-Feed > Unverknüpft).
 */
export function resolveLeagueSyncStatus(
  sources: ReadonlyArray<LeagueImportSourceDTO>,
  context: LeagueSyncStatusContext = {}
): LeagueSyncStatusOverview {
  const directorySource =
    sources.find(
      (s) => isDirectoryManagedProvider(s.provider) || Boolean(s.leagueGroupTeamId)
    ) ?? null;

  if (directorySource) {
    const canSyncPrimary = isSourceSyncable(directorySource);
    const datasetTitle =
      directorySource.teamNameMatch?.trim() ||
      context.clubName?.trim() ||
      directorySource.name;
    const trimmedName = directorySource.name.trim();
    const datasetSubtitle =
      trimmedName && trimmedName !== datasetTitle ? trimmedName : null;

    return {
      kind: "DIRECTORY_LINKED",
      isConnected: true,
      health: resolveHealthForSource(directorySource, canSyncPrimary),
      primarySource: directorySource,
      additionalSources: sources.filter((s) => s.id !== directorySource.id),
      canSyncPrimary,
      providerLabel:
        LEAGUE_PROVIDER_LABELS[directorySource.provider] ??
        directorySource.provider,
      datasetTitle,
      datasetSubtitle,
      federationCode: readFederationCode(directorySource),
      syncIntervalLabel:
        directorySource.isEnabled && canSyncPrimary
          ? formatSyncIntervalLabel(directorySource.syncIntervalMinutes)
          : null,
    };
  }

  const icalSource =
    sources.find((s) => s.provider === "ICAL_URL" && s.isEnabled) ??
    sources.find((s) => s.provider === "ICAL_URL") ??
    null;

  if (icalSource) {
    const canSyncPrimary = isSourceSyncable(icalSource);
    const teamMatch = icalSource.teamNameMatch?.trim() || null;

    return {
      kind: "FEED_LINKED",
      isConnected: true,
      health: resolveHealthForSource(icalSource, canSyncPrimary),
      primarySource: icalSource,
      additionalSources: sources.filter((s) => s.id !== icalSource.id),
      canSyncPrimary,
      providerLabel:
        LEAGUE_PROVIDER_LABELS[icalSource.provider] ?? icalSource.provider,
      datasetTitle: icalSource.name,
      datasetSubtitle: teamMatch ? `Mannschaftsfilter: ${teamMatch}` : null,
      federationCode: readFederationCode(icalSource),
      syncIntervalLabel:
        icalSource.isEnabled && canSyncPrimary
          ? formatSyncIntervalLabel(icalSource.syncIntervalMinutes)
          : null,
    };
  }

  if (context.hasLeagueLink) {
    const fallbackTitle =
      context.clubName?.trim() ||
      context.teamName?.trim() ||
      "Verknüpfte Mannschaft";
    const fallbackSubtitle = context.leagueName?.trim() || null;

    return {
      kind: "DIRECTORY_LINKED",
      isConnected: true,
      health: "MANUAL_ONLY",
      primarySource: null,
      additionalSources: [...sources],
      canSyncPrimary: false,
      providerLabel: "Verbandsverzeichnis",
      datasetTitle: fallbackTitle,
      datasetSubtitle:
        fallbackSubtitle && fallbackSubtitle !== fallbackTitle
          ? fallbackSubtitle
          : null,
      federationCode: null,
      syncIntervalLabel: null,
    };
  }

  return {
    kind: "UNLINKED",
    isConnected: false,
    health: "MANUAL_ONLY",
    primarySource: null,
    additionalSources: [...sources],
    canSyncPrimary: false,
    providerLabel: null,
    datasetTitle: null,
    datasetSubtitle: null,
    federationCode: null,
    syncIntervalLabel: null,
  };
}
