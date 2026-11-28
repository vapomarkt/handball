"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  FileSpreadsheet,
  History,
  Link2,
  Loader2,
  MoreHorizontal,
  Pencil,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Unlink,
  X,
} from "lucide-react";
import {
  HvnbTeamPicker,
  SelectedHvnbTeam,
} from "@/components/leagues/hvnb-team-picker";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { CardListSkeleton, EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SelectNative } from "@/components/ui/select-native";
import { formatGermanDateTime } from "@/domain/date-time";
import {
  LEAGUE_PROVIDER_LABELS,
  SYNC_CHANGE_TYPE_LABELS,
  type LeagueImportSourceDTO,
  type LeagueSyncChangeLogDTO,
} from "@/domain/schemas/league";
import {
  isSourceSyncable,
  resolveLeagueSyncStatus,
} from "@/domain/services/league-sync-status";
import { cn } from "@/lib/utils";

interface LeagueSyncPanelProps {
  teamId: string;
  teamName?: string;
  clubName: string;
  leagueName?: string | null;
  hasLeagueLink?: boolean;
  initialSources?: LeagueImportSourceDTO[];
  initialSourcesReady?: boolean;
  isStaff: boolean;
  onImported: () => void;
}

const SAMPLE_CSV = `Datum;Uhrzeit;Heim;Gast;Halle
13.12.2026;10:00;TuS Jahn Hollenstedt;JSG Fredenbeck/Stade/Harsefeld (S);Hollenstedt, Max-Schmeling-Hallen (Halle 1) (603110)
19.12.2026;13:00;mJSG Buxtehude/ Beckdorf (Bux);TuS Jahn Hollenstedt;Buxtehude, Halle Nord - NEU (Halle 4+5) (608165)`;

const INITIAL_VISIBLE_LOGS = 5;

export function LeagueSyncPanel({
  teamId,
  teamName,
  clubName,
  leagueName,
  hasLeagueLink,
  initialSources,
  initialSourcesReady = false,
  isStaff,
  onImported,
}: LeagueSyncPanelProps) {
  const [ownSources, setOwnSources] = useState<LeagueImportSourceDTO[] | null>(
    null
  );
  const [logs, setLogs] = useState<LeagueSyncChangeLogDTO[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Verbands-Verknüpfung (nuLiga / Handball360)
  const [selectedHvnb, setSelectedHvnb] = useState<SelectedHvnbTeam | null>(
    null
  );
  const [autoImportSchedule, setAutoImportSchedule] = useState(true);
  const [seedGroupOpponents, setSeedGroupOpponents] = useState(true);
  const [linkingHvnb, setLinkingHvnb] = useState(false);
  const [editingDirectoryLink, setEditingDirectoryLink] = useState(false);
  const [showManualImport, setShowManualImport] = useState(false);
  const [showAllLogs, setShowAllLogs] = useState(false);

  // Bestätigungsdialoge für destruktive Aktionen
  const [confirmUnlinkOpen, setConfirmUnlinkOpen] = useState(false);
  const [deleteSourceTarget, setDeleteSourceTarget] =
    useState<LeagueImportSourceDTO | null>(null);

  // iCal Source Form
  const [sourceName, setSourceName] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [teamNameMatch, setTeamNameMatch] = useState(clubName);
  const [addingSource, setAddingSource] = useState(false);
  const [syncingId, setSyncingId] = useState<string | null>(null);

  // CSV Import Form
  const [csvContent, setCsvContent] = useState("");
  const [delimiter, setDelimiter] = useState<";" | ",">(";");
  const [dateColumn, setDateColumn] = useState("Datum");
  const [timeColumn, setTimeColumn] = useState("Uhrzeit");
  const [homeTeamColumn, setHomeTeamColumn] = useState("Heim");
  const [awayTeamColumn, setAwayTeamColumn] = useState("Gast");
  const [venueColumn, setVenueColumn] = useState("Halle");
  const [csvTeamMatch, setCsvTeamMatch] = useState(clubName);
  const [importingCsv, setImportingCsv] = useState(false);

  const sourcesReady = ownSources !== null || initialSourcesReady;
  const sources = useMemo(
    () => ownSources ?? (initialSourcesReady ? (initialSources ?? []) : []),
    [ownSources, initialSourcesReady, initialSources]
  );

  const syncStatus = useMemo(
    () =>
      resolveLeagueSyncStatus(sources, {
        clubName,
        teamName,
        leagueName,
        hasLeagueLink,
      }),
    [sources, clubName, teamName, leagueName, hasLeagueLink]
  );

  const loadData = useCallback(async () => {
    const [sRes, lRes] = await Promise.all([
      fetch(`/api/v1/teams/${encodeURIComponent(teamId)}/league-sources`, {
        cache: "no-store",
      }),
      fetch(`/api/v1/teams/${encodeURIComponent(teamId)}/league-changelog`, {
        cache: "no-store",
      }),
    ]);
    if (sRes.ok) {
      setOwnSources((await sRes.json()).sources ?? []);
    } else {
      setOwnSources((prev) => prev ?? []);
    }
    if (lRes.ok) setLogs((await lRes.json()).logs ?? []);
  }, [teamId]);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch(`/api/v1/teams/${encodeURIComponent(teamId)}/league-sources`, {
        cache: "no-store",
      }),
      fetch(`/api/v1/teams/${encodeURIComponent(teamId)}/league-changelog`, {
        cache: "no-store",
      }),
    ])
      .then(async ([sRes, lRes]) => {
        if (!active) return;
        if (sRes.ok) {
          setOwnSources((await sRes.json()).sources ?? []);
        } else {
          setOwnSources((prev) => prev ?? []);
        }
        if (lRes.ok) setLogs((await lRes.json()).logs ?? []);
      })
      .catch(() => {
        if (active) setOwnSources((prev) => prev ?? []);
      });
    return () => {
      active = false;
    };
  }, [teamId]);

  async function handleAddSource(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setMessage(null);
    setAddingSource(true);
    try {
      const res = await fetch(
        `/api/v1/teams/${encodeURIComponent(teamId)}/league-sources`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            provider: "ICAL_URL",
            name: sourceName,
            sourceUrl,
            teamNameMatch: teamNameMatch || null,
            isEnabled: true,
            syncIntervalMinutes: 60,
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setError(
          data?.error?.message || "Quelle konnte nicht gespeichert werden."
        );
        return;
      }
      setSourceName("");
      setSourceUrl("");
      setShowManualImport(false);
      setMessage(
        "iCal-Feed verbunden. Der Spielplan wird ab sofort automatisch stündlich abgeglichen."
      );
      await loadData();
      onImported();
    } finally {
      setAddingSource(false);
    }
  }

  async function handleTriggerSync(sourceId: string) {
    setError(null);
    setMessage(null);
    setSyncingId(sourceId);
    try {
      const res = await fetch(
        `/api/v1/teams/${encodeURIComponent(teamId)}/league-sources/${encodeURIComponent(sourceId)}/sync`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({}),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error?.message || "Sync fehlgeschlagen.");
        await loadData();
        onImported();
        return;
      }
      const s = data.summary;
      const resultSuffix =
        s.resultsUpdatedCount && s.resultsUpdatedCount > 0
          ? `, ${s.resultsUpdatedCount} ${s.resultsUpdatedCount === 1 ? "Ergebnis" : "Ergebnisse"} nachgetragen`
          : "";
      setMessage(
        `Abgleich abgeschlossen: ${s.createdCount} neu, ${s.updatedCount} geändert, ${s.unchangedCount} unverändert${resultSuffix}.`
      );
      await loadData();
      onImported();
    } finally {
      setSyncingId(null);
    }
  }

  async function handleConfirmDeleteSource() {
    if (!deleteSourceTarget) return;
    setError(null);
    setMessage(null);
    const res = await fetch(
      `/api/v1/teams/${encodeURIComponent(teamId)}/league-sources/${encodeURIComponent(deleteSourceTarget.id)}`,
      { method: "DELETE" }
    );
    if (!res.ok) {
      const data = await res.json().catch(() => null);
      setError(data?.error?.message || "Quelle konnte nicht entfernt werden.");
      return;
    }
    setMessage(`Quelle „${deleteSourceTarget.name}“ wurde entfernt.`);
    setDeleteSourceTarget(null);
    await loadData();
    onImported();
  }

  async function handleCsvImport(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setMessage(null);
    setImportingCsv(true);
    try {
      const res = await fetch(
        `/api/v1/teams/${encodeURIComponent(teamId)}/league-import/csv`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            sourceName: "CSV Spielplan-Import",
            teamNameMatch: csvTeamMatch,
            csvContent,
            mapping: {
              delimiter,
              dateColumn,
              timeColumn: timeColumn || null,
              homeTeamColumn,
              awayTeamColumn,
              venueColumn: venueColumn || null,
            },
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error?.message || "CSV-Import fehlgeschlagen.");
        return;
      }
      const s = data.summary;
      setMessage(
        `CSV-Import erfolgreich: ${s.createdCount} neue Spiele, ${s.updatedCount} aktualisiert, ${s.unchangedCount} unverändert.`
      );
      setCsvContent("");
      await loadData();
      onImported();
    } finally {
      setImportingCsv(false);
    }
  }

  async function handleLinkHvnb() {
    if (!selectedHvnb) return;
    setError(null);
    setMessage(null);
    setLinkingHvnb(true);
    try {
      const res = await fetch(
        `/api/v1/teams/${encodeURIComponent(teamId)}/league-link`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            leagueGroupTeamId: selectedHvnb.team.id,
            autoImportSchedule,
            seedGroupOpponents,
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setError(
          data?.error?.message ||
            "Verknüpfung konnte nicht gespeichert werden."
        );
        return;
      }

      const parts: string[] = [
        `Erfolgreich verknüpft: ${data.officialTeamName} (${data.groupName}).`,
      ];
      if (data.syncSummary) {
        parts.push(
          `Spielplan importiert: ${data.syncSummary.createdCount} neu, ${data.syncSummary.updatedCount} aktualisiert.`
        );
      } else if (data.syncWarning) {
        parts.push(data.syncWarning);
      }
      if (data.seededOpponentsCount > 0) {
        parts.push(
          `${data.seededOpponentsCount} Staffel-Gegner fürs Scouting angelegt.`
        );
      }

      setMessage(parts.join(" "));
      setSelectedHvnb(null);
      setEditingDirectoryLink(false);
      await loadData();
      onImported();
    } finally {
      setLinkingHvnb(false);
    }
  }

  async function handleConfirmUnlink() {
    setError(null);
    setMessage(null);
    setLinkingHvnb(true);
    try {
      const res = await fetch(
        `/api/v1/teams/${encodeURIComponent(teamId)}/league-link`,
        { method: "DELETE" }
      );
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        setError(
          data?.error?.message || "Verknüpfung konnte nicht gelöst werden."
        );
        return;
      }
      setMessage(
        "Verknüpfung gelöst. Bereits importierte Termine bleiben unverändert erhalten."
      );
      setSelectedHvnb(null);
      setEditingDirectoryLink(false);
      await loadData();
      onImported();
    } finally {
      setLinkingHvnb(false);
    }
  }

  const visibleLogs = showAllLogs
    ? logs
    : logs.slice(0, INITIAL_VISIBLE_LOGS);

  if (!sourcesReady) {
    return <CardListSkeleton count={2} />;
  }

  const isErrorState = syncStatus.isConnected && syncStatus.health === "ERROR";

  const statusHeadline =
    syncStatus.kind === "DIRECTORY_LINKED"
      ? isErrorState
        ? "Mit Verbands-Datensatz verknüpft – Abgleich fehlgeschlagen"
        : "Mit Verbands-Datensatz verknüpft"
      : isErrorState
        ? "Mit Spielplan-Feed verknüpft – Abgleich fehlgeschlagen"
        : "Mit Spielplan-Feed verknüpft";

  const statusBadge =
    syncStatus.health === "ERROR"
      ? { label: "Sync-Fehler", variant: "injured" as const }
      : syncStatus.health === "MANUAL_ONLY"
        ? { label: "Ohne Auto-Feed", variant: "unavailable" as const }
        : syncStatus.health === "PENDING_FIRST_SYNC"
          ? { label: "Auto-Sync bereit", variant: "fit" as const }
          : { label: "Auto-Sync aktiv", variant: "fit" as const };

  return (
    <div className="space-y-5">
      {error && (
        <div
          role="alert"
          className="flex items-start justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-800 dark:border-red-900/60 dark:bg-red-950/60 dark:text-red-200"
        >
          <div className="flex items-start gap-2.5 min-w-0">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => setError(null)}
            className="shrink-0 rounded p-0.5 text-red-700/70 hover:text-red-900 dark:text-red-300/70 dark:hover:text-red-100"
            aria-label="Fehlermeldung schließen"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {message && (
        <div
          role="status"
          className="flex items-start justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/60 dark:text-emerald-200"
        >
          <div className="flex items-start gap-2.5 min-w-0">
            <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-emerald-700 dark:text-emerald-400" />
            <span>{message}</span>
          </div>
          <button
            type="button"
            onClick={() => setMessage(null)}
            className="shrink-0 rounded p-0.5 text-emerald-800/70 hover:text-emerald-950 dark:text-emerald-300/70 dark:hover:text-emerald-100"
            aria-label="Hinweis schließen"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* 1. PRIMÄRER VERBINDUNGSSTATUS (Status-First Hero Card) */}
      {syncStatus.isConnected && !editingDirectoryLink ? (
        <Card
          data-testid="league-sync-status-card"
          data-connection-state={syncStatus.kind}
          className={cn(
            isErrorState
              ? "border-amber-300/80 bg-gradient-to-br from-amber-50/65 via-card to-card dark:border-amber-800/70 dark:from-amber-950/30 dark:via-card dark:to-card"
              : syncStatus.health === "MANUAL_ONLY"
                ? "border-emerald-200/75 bg-gradient-to-br from-emerald-50/40 via-card to-card dark:border-emerald-900/50 dark:from-emerald-950/20 dark:via-card dark:to-card"
                : "border-emerald-200/90 bg-gradient-to-br from-emerald-50/75 via-card to-card dark:border-emerald-900/60 dark:from-emerald-950/35 dark:via-card dark:to-card"
          )}
        >
          <CardContent className="p-5 space-y-4">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div className="flex items-start gap-3.5 min-w-0">
                <div
                  className={cn(
                    "mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl shadow-xs",
                    isErrorState
                      ? "bg-amber-500 text-white"
                      : "bg-emerald-600 text-white dark:bg-emerald-500"
                  )}
                  aria-hidden="true"
                >
                  {isErrorState ? (
                    <AlertTriangle className="h-5 w-5" />
                  ) : (
                    <CheckCircle2 className="h-5 w-5" />
                  )}
                </div>

                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={cn(
                        "text-xs font-semibold",
                        isErrorState
                          ? "text-amber-800 dark:text-amber-300"
                          : "text-emerald-700 dark:text-emerald-400"
                      )}
                    >
                      {statusHeadline}
                    </span>
                    <Badge variant={statusBadge.variant}>
                      {statusBadge.label}
                    </Badge>
                    {syncStatus.providerLabel && (
                      <Badge variant="outline">{syncStatus.providerLabel}</Badge>
                    )}
                  </div>

                  <div>
                    <h2 className="text-base sm:text-lg font-bold tracking-tight text-foreground leading-snug break-words">
                      {syncStatus.datasetTitle}
                    </h2>
                    {syncStatus.datasetSubtitle && (
                      <p className="mt-0.5 text-sm font-medium text-foreground/80 break-words">
                        {syncStatus.datasetSubtitle}
                      </p>
                    )}
                  </div>

                  <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
                    {syncStatus.syncIntervalLabel && (
                      <span>{syncStatus.syncIntervalLabel}</span>
                    )}
                    {syncStatus.primarySource?.lastSyncedAt ? (
                      <>
                        {syncStatus.syncIntervalLabel && (
                          <span aria-hidden="true">·</span>
                        )}
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3.5 w-3.5 shrink-0" />
                          Letzter Abgleich:{" "}
                          {formatGermanDateTime(
                            syncStatus.primarySource.lastSyncedAt,
                            { includeUhr: true }
                          )}
                        </span>
                      </>
                    ) : syncStatus.health === "PENDING_FIRST_SYNC" ? (
                      <>
                        {syncStatus.syncIntervalLabel && (
                          <span aria-hidden="true">·</span>
                        )}
                        <span>Erster Abgleich ausstehend</span>
                      </>
                    ) : syncStatus.health === "MANUAL_ONLY" ? (
                      <span>
                        Für diese Staffel ist aktuell kein automatischer Feed
                        hinterlegt – optional unten per iCal-URL oder CSV
                        ergänzen.
                      </span>
                    ) : null}
                  </p>

                  {isErrorState && syncStatus.primarySource?.lastSyncError && (
                    <p className="mt-1 rounded-lg border border-red-200/80 bg-red-50/75 px-3 py-2 text-xs text-red-800 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-200">
                      {syncStatus.primarySource.lastSyncError}
                    </p>
                  )}
                </div>
              </div>

              {isStaff && (
                <div className="flex items-center gap-2 shrink-0 sm:pt-0.5">
                  {syncStatus.primarySource && syncStatus.canSyncPrimary && (
                    <Button
                      type="button"
                      size="sm"
                      variant={isErrorState ? "default" : "outline"}
                      className="min-h-10 sm:min-h-9"
                      disabled={syncingId === syncStatus.primarySource.id}
                      onClick={() =>
                        handleTriggerSync(syncStatus.primarySource!.id)
                      }
                    >
                      {syncingId === syncStatus.primarySource.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <RefreshCw className="h-3.5 w-3.5" />
                      )}
                      {isErrorState
                        ? "Erneut synchronisieren"
                        : "Jetzt synchronisieren"}
                    </Button>
                  )}

                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        className="h-10 w-10 sm:h-9 sm:w-9"
                        aria-label="Aktionen für Liga-Verknüpfung"
                      >
                        <MoreHorizontal className="h-4 w-4" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      {syncStatus.kind === "DIRECTORY_LINKED" ? (
                        <>
                          <DropdownMenuItem
                            onSelect={() => setEditingDirectoryLink(true)}
                          >
                            <Pencil className="h-4 w-4 text-muted-foreground" />
                            <span>Verknüpfung ändern</span>
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem
                            destructive
                            disabled={linkingHvnb}
                            onSelect={() => setConfirmUnlinkOpen(true)}
                          >
                            <Unlink className="h-4 w-4" />
                            <span>Verknüpfung trennen</span>
                          </DropdownMenuItem>
                        </>
                      ) : (
                        <>
                          <DropdownMenuItem
                            onSelect={() => setEditingDirectoryLink(true)}
                          >
                            <Link2 className="h-4 w-4 text-muted-foreground" />
                            <span>Mit Verbands-Verzeichnis verknüpfen</span>
                          </DropdownMenuItem>
                          {syncStatus.primarySource && (
                            <>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem
                                destructive
                                onSelect={() =>
                                  setDeleteSourceTarget(
                                    syncStatus.primarySource
                                  )
                                }
                              >
                                <Trash2 className="h-4 w-4" />
                                <span>Feed entfernen</span>
                              </DropdownMenuItem>
                            </>
                          )}
                        </>
                      )}
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              )}
            </div>

            <div className="flex items-start gap-2 border-t border-border/60 pt-3 text-xs text-muted-foreground">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
              <span>
                Lokale Team-Daten (Treffpunkt, Kader, Trikots,
                Fahrgemeinschaften, Harz-Regelung &amp; manuelle Ergebnisse)
                werden beim Abgleich niemals überschrieben.
              </span>
            </div>
          </CardContent>
        </Card>
      ) : isStaff ? (
        /* Einrichtung oder Änderung der Verbands-Verknüpfung */
        <Card
          data-testid="league-sync-setup-card"
          className="border-primary/30"
        >
          <CardHeader>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                <div
                  className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"
                  aria-hidden="true"
                >
                  <Link2 className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <CardTitle className="text-base">
                    {editingDirectoryLink
                      ? syncStatus.kind === "DIRECTORY_LINKED"
                        ? "Verknüpfung ändern"
                        : "Mit Verbands-Verzeichnis verknüpfen"
                      : "Mannschaft mit Liga-Datensatz verknüpfen"}
                  </CardTitle>
                  <CardDescription className="mt-1">
                    {editingDirectoryLink && syncStatus.datasetTitle
                      ? `Aktuell verknüpft: ${syncStatus.datasetTitle}${syncStatus.datasetSubtitle ? ` · ${syncStatus.datasetSubtitle}` : ""}`
                      : "Ordne deine Mannschaft einmalig ihrer offiziellen Staffel zu (nuLiga & Handball360) – Spielplan, Hallen und Ergebnisse werden danach automatisch aktuell gehalten."}
                  </CardDescription>
                </div>
              </div>

              {editingDirectoryLink ? (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setEditingDirectoryLink(false);
                    setSelectedHvnb(null);
                  }}
                >
                  Abbrechen
                </Button>
              ) : (
                <Badge variant="secondary">Noch nicht verknüpft</Badge>
              )}
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <HvnbTeamPicker
              clubName={clubName}
              selected={selectedHvnb}
              onSelect={setSelectedHvnb}
              autoImportSchedule={autoImportSchedule}
              onAutoImportScheduleChange={setAutoImportSchedule}
              seedGroupOpponents={seedGroupOpponents}
              onSeedGroupOpponentsChange={setSeedGroupOpponents}
            />
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                size="sm"
                disabled={!selectedHvnb || linkingHvnb}
                onClick={handleLinkHvnb}
              >
                {linkingHvnb ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Link2 className="h-3.5 w-3.5" />
                )}
                {editingDirectoryLink && syncStatus.kind === "DIRECTORY_LINKED"
                  ? "Neue Verknüpfung speichern"
                  : "Mannschaft verknüpfen & Spielplan importieren"}
              </Button>
              {editingDirectoryLink && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setEditingDirectoryLink(false);
                    setSelectedHvnb(null);
                  }}
                >
                  Abbrechen
                </Button>
              )}
            </div>
            <div className="flex items-start gap-2 border-t border-border/60 pt-3 text-xs text-muted-foreground">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
              <span>
                Lokale Team-Daten (Treffpunkt, Kader, Trikots,
                Fahrgemeinschaften, Harz-Regelung &amp; manuelle Ergebnisse)
                werden beim Abgleich niemals überschrieben.
              </span>
            </div>
          </CardContent>
        </Card>
      ) : (
        <EmptyState
          icon={<Link2 className="h-5 w-5" />}
          title="Noch kein Liga-Datensatz verknüpft"
          description="Trainer oder Vereins-Admins können hier die offizielle Staffel für automatische Spielplan-Abgleiche verbinden."
        />
      )}

      {/* 2. WEITERE QUELLEN (nur sichtbar, wenn neben der Hauptverknüpfung weitere Quellen existieren) */}
      {syncStatus.additionalSources.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <RefreshCw className="h-4 w-4 text-muted-foreground" />
              Weitere Spielplan-Quellen ({syncStatus.additionalSources.length})
            </CardTitle>
            <CardDescription>
              {syncStatus.isConnected
                ? "Zusätzliche Feeds oder frühere manuelle Importe dieser Mannschaft."
                : "Frühere manuelle Importe dieser Mannschaft."}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {syncStatus.additionalSources.map((src) => {
              const syncable = isSourceSyncable(src);
              return (
                <div
                  key={src.id}
                  className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between rounded-lg border border-border p-3 text-sm"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-foreground">
                        {src.name}
                      </span>
                      <Badge variant="outline">
                        {LEAGUE_PROVIDER_LABELS[src.provider] ?? src.provider}
                      </Badge>
                      {src.lastSyncStatus === "ERROR" && (
                        <Badge variant="injured">Fehler</Badge>
                      )}
                      {src.lastSyncStatus === "NEVER" && syncable && (
                        <Badge variant="secondary">Ausstehend</Badge>
                      )}
                    </div>
                    {src.lastSyncedAt && (
                      <p className="text-xs text-muted-foreground">
                        Letzter Abgleich:{" "}
                        {formatGermanDateTime(src.lastSyncedAt, {
                          includeUhr: true,
                        })}
                      </p>
                    )}
                    {src.sourceUrl && (
                      <p className="truncate text-xs font-mono text-muted-foreground">
                        {src.sourceUrl}
                      </p>
                    )}
                    {src.lastSyncError && (
                      <p className="text-xs text-red-600 dark:text-red-400">
                        {src.lastSyncError}
                      </p>
                    )}
                  </div>

                  {isStaff && (
                    <div className="flex items-center gap-1.5 shrink-0">
                      {syncable && (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={syncingId === src.id}
                          onClick={() => handleTriggerSync(src.id)}
                        >
                          {syncingId === src.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <RefreshCw className="h-3.5 w-3.5" />
                          )}
                          Jetzt syncen
                        </Button>
                      )}
                      <Button
                        size="icon"
                        variant="ghost"
                        onClick={() => setDeleteSourceTarget(src)}
                        aria-label={`Quelle ${src.name} entfernen`}
                      >
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    </div>
                  )}
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}

      {/* 3. ERWEITERT: Manuelle iCal-URL & CSV-Import (eingeklappt, Progressive Disclosure, nur Staff) */}
      {isStaff && (
        <Card>
          <button
            type="button"
            onClick={() => setShowManualImport((prev) => !prev)}
            className="flex w-full items-center justify-between px-5 py-4 text-left hover:bg-muted/30 transition-colors rounded-xl"
            aria-expanded={showManualImport}
          >
            <div>
              <p className="text-sm font-semibold text-foreground flex items-center gap-2">
                <FileSpreadsheet className="h-4 w-4 text-muted-foreground" />
                Erweitert: Manuelle iCal-URL &amp; CSV-Import
              </p>
              <p className="text-xs text-muted-foreground mt-0.5">
                Optional für eigene iCal-Feeds oder den manuellen CSV-Import,
                falls deine Staffel noch nicht im Verzeichnis gelistet ist.
              </p>
            </div>
            {showManualImport ? (
              <ChevronUp className="h-4 w-4 text-muted-foreground shrink-0" />
            ) : (
              <ChevronDown className="h-4 w-4 text-muted-foreground shrink-0" />
            )}
          </button>

          {showManualImport && (
            <CardContent className="space-y-6 border-t border-border pt-5">
              <form
                onSubmit={handleAddSource}
                className="rounded-xl border border-border bg-muted/30 p-4 space-y-3"
              >
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Neue iCal-URL verbinden
                </p>
                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="space-y-1">
                    <Label htmlFor="ls-name" className="text-xs">
                      Bezeichnung *
                    </Label>
                    <Input
                      id="ls-name"
                      required
                      placeholder="z. B. nuLiga Verbandsliga"
                      value={sourceName}
                      onChange={(e) => setSourceName(e.target.value)}
                      className="h-9 text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="ls-url" className="text-xs">
                      iCal / .ics URL *
                    </Label>
                    <Input
                      id="ls-url"
                      type="url"
                      required
                      placeholder="https://.../spielplan.ics"
                      value={sourceUrl}
                      onChange={(e) => setSourceUrl(e.target.value)}
                      className="h-9 text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="ls-match" className="text-xs">
                      Vereinsname (Heim/Auswärts)
                    </Label>
                    <Input
                      id="ls-match"
                      value={teamNameMatch}
                      onChange={(e) => setTeamNameMatch(e.target.value)}
                      className="h-9 text-xs"
                    />
                  </div>
                </div>
                <Button
                  type="submit"
                  size="sm"
                  variant="secondary"
                  disabled={addingSource}
                >
                  {addingSource ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Plus className="h-3.5 w-3.5" />
                  )}
                  iCal-Feed hinzufügen
                </Button>
              </form>

              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-foreground">
                      CSV Spielplan-Import (mit Spalten-Mapping)
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Importiere exportierte Spielpläne (z. B. aus nuLiga oder
                      Excel) mit flexibler Spaltenzuordnung.
                    </p>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setCsvContent(SAMPLE_CSV)}
                  >
                    Beispiel-CSV einfügen
                  </Button>
                </div>
                <form onSubmit={handleCsvImport} className="space-y-3">
                  <div className="grid gap-3 sm:grid-cols-3">
                    <div className="space-y-1">
                      <Label htmlFor="csv-team" className="text-xs">
                        Eigener Vereins-/Teamname *
                      </Label>
                      <Input
                        id="csv-team"
                        required
                        value={csvTeamMatch}
                        onChange={(e) => setCsvTeamMatch(e.target.value)}
                        className="h-9 text-xs"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="csv-delim" className="text-xs">
                        Trennzeichen
                      </Label>
                      <SelectNative
                        id="csv-delim"
                        value={delimiter}
                        onChange={(e) =>
                          setDelimiter(e.target.value as ";" | ",")
                        }
                        className="h-9 text-xs"
                      >
                        <option value=";">Semikolon (;) – Excel DE</option>
                        <option value=",">Komma (,)</option>
                      </SelectNative>
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="csv-date" className="text-xs">
                        Spalte: Datum *
                      </Label>
                      <Input
                        id="csv-date"
                        required
                        value={dateColumn}
                        onChange={(e) => setDateColumn(e.target.value)}
                        className="h-9 text-xs"
                      />
                    </div>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-4">
                    <div className="space-y-1">
                      <Label htmlFor="csv-time" className="text-xs">
                        Spalte: Uhrzeit
                      </Label>
                      <Input
                        id="csv-time"
                        value={timeColumn}
                        onChange={(e) => setTimeColumn(e.target.value)}
                        className="h-9 text-xs"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="csv-home" className="text-xs">
                        Spalte: Heimteam *
                      </Label>
                      <Input
                        id="csv-home"
                        required
                        value={homeTeamColumn}
                        onChange={(e) => setHomeTeamColumn(e.target.value)}
                        className="h-9 text-xs"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="csv-away" className="text-xs">
                        Spalte: Gastteam *
                      </Label>
                      <Input
                        id="csv-away"
                        required
                        value={awayTeamColumn}
                        onChange={(e) => setAwayTeamColumn(e.target.value)}
                        className="h-9 text-xs"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="csv-venue" className="text-xs">
                        Spalte: Halle
                      </Label>
                      <Input
                        id="csv-venue"
                        value={venueColumn}
                        onChange={(e) => setVenueColumn(e.target.value)}
                        className="h-9 text-xs"
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <Label htmlFor="csv-raw" className="text-xs">
                      CSV-Inhalt *
                    </Label>
                    <textarea
                      id="csv-raw"
                      required
                      rows={4}
                      placeholder="Datum;Uhrzeit;Heim;Gast;Halle&#10;14.12.2026;19:00;TSV Musterstadt;SG Beispiel;Sporthalle Süd"
                      value={csvContent}
                      onChange={(e) => setCsvContent(e.target.value)}
                      className="w-full rounded-lg border border-border bg-background p-3 font-mono text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    />
                  </div>

                  <Button
                    type="submit"
                    size="sm"
                    variant="secondary"
                    disabled={importingCsv}
                  >
                    {importingCsv && (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    )}
                    CSV importieren &amp; abgleichen
                  </Button>
                </form>
              </div>
            </CardContent>
          )}
        </Card>
      )}

      {/* 4. ÄNDERUNGSPROTOKOLL (LeagueSyncChangeLog) */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <History className="h-4 w-4 text-muted-foreground" />
            Liga-Änderungsprotokoll ({logs.length})
          </CardTitle>
          <CardDescription>
            Erkannte neue Spiele, Spielverlegungen und Hallenwechsel aus allen
            Sync-Läufen.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          {logs.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Noch keine protokollierten Änderungen vorhanden.
            </p>
          ) : (
            <>
              {visibleLogs.map((log) => (
                <div
                  key={log.id}
                  className="flex flex-col gap-1 rounded-lg border border-border p-3 text-sm"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Badge
                        variant={
                          log.changeType === "CREATED"
                            ? "fit"
                            : log.changeType === "CANCELLED"
                              ? "injured"
                              : "unavailable"
                        }
                      >
                        {SYNC_CHANGE_TYPE_LABELS[log.changeType]}
                      </Badge>
                      {log.sourceName && (
                        <span className="text-xs text-muted-foreground">
                          {log.sourceName}
                        </span>
                      )}
                    </div>
                    <span className="text-xs text-muted-foreground">
                      {formatGermanDateTime(log.detectedAt, {
                        includeUhr: true,
                      })}
                    </span>
                  </div>
                  <p className="text-xs font-medium text-foreground">
                    {log.summary}
                  </p>
                </div>
              ))}

              {logs.length > INITIAL_VISIBLE_LOGS && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="w-full text-xs text-muted-foreground"
                  onClick={() => setShowAllLogs((prev) => !prev)}
                >
                  {showAllLogs
                    ? "Weniger Einträge anzeigen"
                    : `Alle ${logs.length} Einträge anzeigen`}
                </Button>
              )}
            </>
          )}
        </CardContent>
      </Card>

      {/* Bestätigungsdialoge für destruktive Aktionen */}
      <ConfirmDialog
        open={confirmUnlinkOpen}
        onOpenChange={setConfirmUnlinkOpen}
        title="Verknüpfung wirklich trennen?"
        description={
          syncStatus.datasetTitle
            ? `Die Verknüpfung zu „${syncStatus.datasetTitle}“ wird gelöst und automatische Spielplan-Abgleiche werden gestoppt. Bereits importierte Termine und lokale Team-Daten bleiben erhalten.`
            : "Die Verknüpfung wird gelöst. Bereits importierte Termine bleiben erhalten."
        }
        confirmLabel="Verknüpfung trennen"
        onConfirm={handleConfirmUnlink}
      />

      <ConfirmDialog
        open={deleteSourceTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteSourceTarget(null);
        }}
        title="Spielplan-Quelle entfernen?"
        description={
          deleteSourceTarget
            ? `Die Quelle „${deleteSourceTarget.name}“ wird entfernt. Bereits importierte Termine und lokale Team-Daten bleiben unverändert erhalten.`
            : undefined
        }
        confirmLabel="Quelle entfernen"
        onConfirm={handleConfirmDeleteSource}
      />
    </div>
  );
}
