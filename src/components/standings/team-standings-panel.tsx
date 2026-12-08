"use client";

import { useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  Check,
  ExternalLink,
  EyeOff,
  Info,
  Layers,
  Loader2,
  MoreHorizontal,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
  Trophy,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { EmptyState } from "@/components/ui/empty-state";
import { ExternalAnchor } from "@/components/ui/external-link";
import { SelectNative } from "@/components/ui/select-native";
import { formatGermanDate, formatGermanTime } from "@/domain/date-time";
import { COMPETITION_STATUS_LABELS } from "@/domain/schemas/competition";
import { LEAGUE_PROVIDER_LABELS } from "@/domain/schemas/league";
import {
  STANDING_ZONE_LABELS,
  type LeagueStandingRowDTO,
  type StandingZoneType,
  type TeamStandingsOverviewDTO,
} from "@/domain/schemas/standings";
import { cn } from "@/lib/utils";
import { CompetitionQuickFixDialog } from "./competition-quick-fix-dialog";
import { StandingRowDetailSheet } from "./standing-row-detail-sheet";
import { StandingsSettingsDialog } from "./standings-settings-dialog";

interface TeamStandingsPanelProps {
  standings: TeamStandingsOverviewDTO | null;
  clubName?: string;
  loading?: boolean;
  isStaff: boolean;
  compact?: boolean;
  hideHeaderActions?: boolean;
  onStandingsUpdated?: (updated: TeamStandingsOverviewDTO) => void;
  onOpenLeagueSync?: () => void;
  onOpenEvent?: (eventId: string) => void;
}

const ZONE_BORDER_CLASS: Record<StandingZoneType, string> = {
  PROMOTION: "border-l-[3px] border-l-emerald-500",
  PLAYOFF: "border-l-[3px] border-l-amber-500",
  RELEGATION: "border-l-[3px] border-l-rose-500",
};

function formatSyncTimestamp(iso: string | null): string {
  if (!iso) return "Noch nicht synchronisiert";
  return `${formatGermanDate(iso, { includeWeekday: true })}, ${formatGermanTime(iso)} Uhr`;
}

export function TeamStandingsPanel({
  standings,
  clubName,
  loading = false,
  isStaff,
  compact = false,
  hideHeaderActions = false,
  onStandingsUpdated,
  onOpenLeagueSync,
  onOpenEvent,
}: TeamStandingsPanelProps) {
  const [selectedRow, setSelectedRow] = useState<LeagueStandingRowDTO | null>(
    null
  );
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [competitionsOpen, setCompetitionsOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [switchingCompetition, setSwitchingCompetition] = useState(false);
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);
  const [refreshFeedback, setRefreshFeedback] = useState<{
    type: "info" | "error";
    text: string;
  } | null>(null);

  async function handleRefresh() {
    if (!standings || refreshing) return;
    setRefreshing(true);
    setRefreshFeedback(null);
    try {
      const qs = standings.activeCompetitionId
        ? `?competitionId=${encodeURIComponent(standings.activeCompetitionId)}`
        : "";
      const res = await fetch(
        `/api/v1/teams/${encodeURIComponent(standings.teamId)}/standings/refresh${qs}`,
        { method: "POST" }
      );
      const data = await res.json();
      if (!res.ok) {
        throw new Error(
          data.error?.message ?? "Tabelle konnte nicht aktualisiert werden."
        );
      }
      onStandingsUpdated?.(data.standings);
      setRefreshFeedback({
        type: "info",
        text: "Offizielle Tabelle aktualisiert.",
      });
    } catch (err) {
      setRefreshFeedback({
        type: "error",
        text:
          err instanceof Error
            ? err.message
            : "Tabelle konnte nicht aktualisiert werden.",
      });
    } finally {
      setRefreshing(false);
    }
  }

  async function handleSelectCompetition(competitionId: string) {
    if (!standings || switchingCompetition) return;
    setSwitchingCompetition(true);
    setSelectedRow(null);
    setRefreshFeedback(null);
    try {
      const res = await fetch(
        `/api/v1/teams/${encodeURIComponent(standings.teamId)}/standings?competitionId=${encodeURIComponent(competitionId)}`,
        { cache: "no-store" }
      );
      const data = await res.json();
      if (!res.ok) {
        throw new Error(
          data.error?.message ?? "Tabelle konnte nicht gewechselt werden."
        );
      }
      if (data.standings) {
        onStandingsUpdated?.(data.standings);
      }
    } catch (err) {
      setRefreshFeedback({
        type: "error",
        text:
          err instanceof Error
            ? err.message
            : "Tabelle konnte nicht gewechselt werden.",
      });
    } finally {
      setSwitchingCompetition(false);
    }
  }

  async function handleQuickCompetitionAction(
    linkId: string,
    action: "ACKNOWLEDGE" | "CONFIRM" | "DISMISS"
  ) {
    if (!standings || actionBusyId) return;
    setActionBusyId(linkId);
    setRefreshFeedback(null);
    try {
      const res = await fetch(
        `/api/v1/teams/${encodeURIComponent(standings.teamId)}/competitions/${encodeURIComponent(linkId)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        throw new Error(
          data.error?.message ?? "Aktion konnte nicht gespeichert werden."
        );
      }
      if (data.standings) onStandingsUpdated?.(data.standings);
      if (data.message) {
        setRefreshFeedback({ type: "info", text: data.message });
      }
    } catch (err) {
      setRefreshFeedback({
        type: "error",
        text:
          err instanceof Error
            ? err.message
            : "Aktion konnte nicht gespeichert werden.",
      });
    } finally {
      setActionBusyId(null);
    }
  }

  if (loading) {
    return (
      <Card>
        <CardContent className="p-5 space-y-3">
          <div className="h-5 w-48 rounded bg-muted animate-pulse" />
          <div className="space-y-2">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div
                key={idx}
                className="h-10 w-full rounded-lg bg-muted/60 animate-pulse"
              />
            ))}
          </div>
        </CardContent>
      </Card>
    );
  }

  if (!standings) {
    return null;
  }

  const tableCompetitions = (standings.competitions ?? []).filter(
    (c) =>
      c.phaseType !== "CUP" &&
      c.hasTable &&
      c.status !== "DISMISSED" &&
      c.status !== "PENDING_REVIEW"
  );
  const primaryLeagueCompetition =
    tableCompetitions.find((c) => c.role === "PRIMARY") ??
    tableCompetitions[0] ??
    null;
  const pendingTransitions = isStaff && !compact ? (standings.pendingTransitions ?? []) : [];
  const recentAutoTransition =
    isStaff && !compact ? (standings.recentAutoTransition ?? null) : null;

  const staffTransitionBanners = (
    <>
      {recentAutoTransition && (
        <div className="rounded-xl border border-primary/30 bg-primary/5 p-3.5 space-y-2.5">
          <div className="flex items-start gap-2.5">
            <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
            <div className="min-w-0 space-y-0.5">
              <p className="text-sm font-semibold text-foreground">
                Neue Staffel automatisch erkannt
              </p>
              <p className="text-xs text-muted-foreground">
                „{recentAutoTransition.groupName}“ wurde automatisch für{" "}
                {standings.teamName} eingerichtet. Stimmt das so?
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              className="h-8 text-xs"
              disabled={actionBusyId === recentAutoTransition.id}
              onClick={() =>
                void handleQuickCompetitionAction(
                  recentAutoTransition.id,
                  "ACKNOWLEDGE"
                )
              }
            >
              {actionBusyId === recentAutoTransition.id ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Check className="h-3.5 w-3.5" />
              )}
              <span>Passt so</span>
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-8 text-xs"
              onClick={() => setCompetitionsOpen(true)}
            >
              Andere Staffel wählen
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-8 text-xs text-muted-foreground hover:text-destructive"
              disabled={actionBusyId === recentAutoTransition.id}
              onClick={() =>
                void handleQuickCompetitionAction(
                  recentAutoTransition.id,
                  "DISMISS"
                )
              }
            >
              Rückgängig
            </Button>
          </div>
        </div>
      )}

      {pendingTransitions.map((pending) => (
        <div
          key={pending.id}
          className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-3.5 space-y-2.5"
        >
          <div className="flex items-start gap-2.5">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-300" />
            <div className="min-w-0 space-y-0.5">
              <p className="text-sm font-semibold text-foreground">
                Neue Staffel gefunden – bitte kurz prüfen
              </p>
              <p className="text-xs text-muted-foreground">
                Gehört {standings.teamName} zu „{pending.groupName}“ (
                {pending.regionName})?
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              className="h-8 text-xs"
              disabled={actionBusyId === pending.id}
              onClick={() =>
                void handleQuickCompetitionAction(pending.id, "CONFIRM")
              }
            >
              {actionBusyId === pending.id ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Check className="h-3.5 w-3.5" />
              )}
              <span>Ja, übernehmen</span>
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-8 text-xs"
              disabled={actionBusyId === pending.id}
              onClick={() =>
                void handleQuickCompetitionAction(pending.id, "DISMISS")
              }
            >
              Nein, ignorieren
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-8 text-xs"
              onClick={() => setCompetitionsOpen(true)}
            >
              Andere wählen
            </Button>
          </div>
        </div>
      ))}
    </>
  );

  // Leere / nicht anwendbare Zustände sauber & ehrlich abbilden
  if (standings.rows.length === 0) {
    const emptyContent =
      standings.availability === "HIDDEN_BY_TEAM" ? (
        <EmptyState
          icon={<Trophy className="h-5 w-5" />}
          title="Ohne Liga-Tabelle"
          description="Für diese Mannschaft ist die Liga-Tabelle aktuell bewusst ausgeblendet – im Fokus stehen Spielspaß und Entwicklung."
          action={
            <Button variant="outline" asChild>
              <Link href="/termine">Zu den Terminen</Link>
            </Button>
          }
        />
      ) : standings.availability === "NOT_APPLICABLE_YOUTH" ? (
        <EmptyState
          icon={<Trophy className="h-5 w-5" />}
          title="Ohne offizielle Wertungstabelle"
          description="Im Kinderhandball bzw. bei Spielfesten führt der Verband bewusst keine offizielle Tabelle."
          action={
            !compact ? (
              <Button variant="outline" asChild>
                <Link href="/termine">Zu den Terminen</Link>
              </Button>
            ) : undefined
          }
        />
      ) : standings.availability === "UNSUPPORTED_COMPETITION" ? (
        <EmptyState
          icon={<Trophy className="h-5 w-5" />}
          title="Kein Tabellenbetrieb"
          description="Für diesen Wettbewerb (z. B. Pokal oder K.-o.-Runde) gibt es keine Liga-Tabelle."
        />
      ) : standings.availability === "NO_LEAGUE_LINK" ? (
        <EmptyState
          icon={<Trophy className="h-5 w-5" />}
          title="Noch keine Verbandsstaffel verknüpft"
          description={
            isStaff
              ? "Verbinde deine Mannschaft mit der offiziellen Staffel – danach werden Spielplan, Tabelle und neue Saisonphasen automatisch aktuell gehalten."
              : "Sobald dein Trainer-Team die Mannschaft mit der offiziellen Verbandsstaffel verbunden hat, erscheint hier die aktuelle Tabelle."
          }
          action={
            isStaff ? (
              <Button
                onClick={() =>
                  compact && onOpenLeagueSync
                    ? onOpenLeagueSync()
                    : setCompetitionsOpen(true)
                }
              >
                Staffel verbinden
              </Button>
            ) : undefined
          }
        />
      ) : (
        <EmptyState
          icon={<Trophy className="h-5 w-5" />}
          title="Noch keine Tabellendaten geladen"
          description={
            standings.syncError
              ? `Letzter Abruf fehlgeschlagen: ${standings.syncError}`
              : "Die offizielle Tabelle wird automatisch beim nächsten Abgleich geladen."
          }
          action={
            isStaff ? (
              <Button
                variant="outline"
                onClick={() => void handleRefresh()}
                disabled={refreshing}
              >
                {refreshing ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <RefreshCw className="h-4 w-4" />
                )}
                <span>Tabelle jetzt abrufen</span>
              </Button>
            ) : undefined
          }
        />
      );

    return (
      <div className="space-y-4">
        {staffTransitionBanners}
        {tableCompetitions.length >= 2 && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-card px-3.5 py-2.5">
            <div className="flex items-center gap-2">
              <span className="text-xs text-muted-foreground">
                Saisonphase:
              </span>
              {primaryLeagueCompetition &&
                standings.activeCompetitionId &&
                standings.activeCompetitionId !==
                  primaryLeagueCompetition.id && (
                  <button
                    type="button"
                    disabled={switchingCompetition}
                    onClick={() =>
                      void handleSelectCompetition(primaryLeagueCompetition.id)
                    }
                    className="text-xs font-semibold text-primary hover:underline cursor-pointer"
                  >
                    Zur aktuellen Staffel
                  </button>
                )}
            </div>
            <div className="flex items-center gap-2">
              {switchingCompetition && (
                <Loader2
                  aria-label="Wettbewerb wird geladen"
                  className="h-3.5 w-3.5 shrink-0 animate-spin text-muted-foreground"
                />
              )}
              <SelectNative
                aria-label="Wettbewerb auswählen"
                value={standings.activeCompetitionId ?? ""}
                disabled={switchingCompetition}
                onChange={(e) => void handleSelectCompetition(e.target.value)}
                className="h-8 max-w-[260px] text-xs"
              >
                {tableCompetitions.map((comp) => (
                  <option key={comp.id} value={comp.id}>
                    {comp.groupName} ({COMPETITION_STATUS_LABELS[comp.status]})
                  </option>
                ))}
              </SelectNative>
            </div>
          </div>
        )}
        {emptyContent}
        {isStaff && !compact && (
          <CompetitionQuickFixDialog
            open={competitionsOpen}
            onOpenChange={setCompetitionsOpen}
            standings={standings}
            clubName={clubName}
            defaultShowAddPicker={standings.availability === "NO_LEAGUE_LINK"}
            onUpdated={(updated) => onStandingsUpdated?.(updated)}
          />
        )}
      </div>
    );
  }

  const own = standings.ownStanding;
  const providerLabel = standings.group
    ? LEAGUE_PROVIDER_LABELS[standings.group.provider]
    : "Verband";
  const ownDiffLabel = own
    ? own.goalDiff > 0
      ? `+${own.goalDiff}`
      : String(own.goalDiff)
    : null;

  return (
    <div className="space-y-4">
      {staffTransitionBanners}

      {/* Kompakter Positions-Streifen oben (1 schlichte Card, kein KPI-Grid) */}
      <Card>
        <CardContent className="p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              {own && own.rank !== null ? (
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 font-mono text-xl font-extrabold tabular-nums text-primary">
                  {own.rank}.
                </div>
              ) : (
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-muted text-muted-foreground">
                  <Trophy className="h-5 w-5" />
                </div>
              )}
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <p className="truncate text-sm font-bold text-foreground">
                    {standings.group?.name ?? standings.teamName}
                  </p>
                  {standings.activeCompetitionStatus === "ARCHIVED" && (
                    <Badge variant="secondary" className="text-[10px]">
                      Abgeschlossen
                    </Badge>
                  )}
                  {standings.activeCompetitionStatus === "UPCOMING" && (
                    <Badge variant="outline" className="text-[10px]">
                      Bevorstehend
                    </Badge>
                  )}
                </div>
                <p className="text-xs text-muted-foreground">
                  {own && own.rank !== null
                    ? `Platz ${own.rank} von ${standings.activeTeamCount}`
                    : `${standings.activeTeamCount} Teams`}
                  {standings.totalScheduledMatches !== null &&
                  own !== null &&
                  standings.remainingMatches !== null
                    ? ` · ${own.played} von ${standings.totalScheduledMatches} Spielen${
                        standings.remainingMatches > 0
                          ? ` (noch ${standings.remainingMatches})`
                          : ""
                      }`
                    : ""}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {own && (
                <div className="text-right">
                  <p className="font-mono text-base font-extrabold tabular-nums text-foreground">
                    {own.plusPoints}:{own.minusPoints}
                  </p>
                  <p className="font-mono text-[11px] tabular-nums text-muted-foreground">
                    Diff {ownDiffLabel}
                  </p>
                </div>
              )}

              {isStaff && !compact && !hideHeaderActions && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label="Tabellen-Optionen"
                      className="h-9 w-9"
                    >
                      {refreshing ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <MoreHorizontal className="h-4 w-4" />
                      )}
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem
                      onSelect={() => void handleRefresh()}
                      disabled={refreshing}
                    >
                      <RefreshCw className="h-4 w-4 text-muted-foreground" />
                      <span>Jetzt aktualisieren</span>
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => setCompetitionsOpen(true)}>
                      <Layers className="h-4 w-4 text-muted-foreground" />
                      <span>Wettbewerbe &amp; Staffel ändern</span>
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => setSettingsOpen(true)}>
                      <SlidersHorizontal className="h-4 w-4 text-muted-foreground" />
                      <span>Anzeige &amp; Zonen anpassen</span>
                    </DropdownMenuItem>
                    {onOpenLeagueSync && (
                      <>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem onSelect={onOpenLeagueSync}>
                          <ExternalLink className="h-4 w-4 text-muted-foreground" />
                          <span>Liga-Sync verwalten</span>
                        </DropdownMenuItem>
                      </>
                    )}
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </div>
          </div>

          {/* Ruhiger Wettbewerbs-Umschalter: NUR wenn >= 2 Liga-Tabellen existieren (z. B. Rückrunde + archivierte Vorrunde) */}
          {!compact && tableCompetitions.length >= 2 && (
            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2.5">
              <div className="flex items-center gap-2">
                <span className="text-xs text-muted-foreground">
                  Saisonphase:
                </span>
                {primaryLeagueCompetition &&
                  standings.activeCompetitionId &&
                  standings.activeCompetitionId !==
                    primaryLeagueCompetition.id && (
                    <button
                      type="button"
                      disabled={switchingCompetition}
                      onClick={() =>
                        void handleSelectCompetition(
                          primaryLeagueCompetition.id
                        )
                      }
                      className="text-xs font-semibold text-primary hover:underline cursor-pointer"
                    >
                      Zur aktuellen Staffel
                    </button>
                  )}
              </div>
              <div className="flex items-center gap-2">
                {switchingCompetition && (
                  <Loader2
                    aria-label="Wettbewerb wird geladen"
                    className="h-3.5 w-3.5 shrink-0 animate-spin text-muted-foreground"
                  />
                )}
                <SelectNative
                  aria-label="Wettbewerb auswählen"
                  value={standings.activeCompetitionId ?? ""}
                  disabled={switchingCompetition}
                  onChange={(e) => void handleSelectCompetition(e.target.value)}
                  className="h-8 max-w-[260px] text-xs"
                >
                  {tableCompetitions.map((comp) => (
                    <option key={comp.id} value={comp.id}>
                      {comp.groupName} ({COMPETITION_STATUS_LABELS[comp.status]})
                    </option>
                  ))}
                </SelectNative>
              </div>
            </div>
          )}

          {/* Nächster Gegner als ruhige, klickbare 1-Zeile (öffnet direkt Gegner-Details & Scouting) */}
          {standings.nextOpponentStanding && (
            <button
              type="button"
              onClick={() => setSelectedRow(standings.nextOpponentStanding)}
              className="mt-2.5 block w-full border-t border-border pt-2 text-left text-xs text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
            >
              Nächstes Spiel:{" "}
              <span className="font-semibold text-foreground underline-offset-2 hover:underline">
                {standings.nextOpponentStanding.teamName}
              </span>
              {standings.nextOpponentStanding.rank !== null
                ? ` (Platz ${standings.nextOpponentStanding.rank} · ${standings.nextOpponentStanding.plusPoints}:${standings.nextOpponentStanding.minusPoints})`
                : ""}
              {standings.nextOpponentStanding.nextMatchAt
                ? ` · ${formatGermanDate(
                    standings.nextOpponentStanding.nextMatchAt,
                    { includeWeekday: true }
                  )}, ${formatGermanTime(
                    standings.nextOpponentStanding.nextMatchAt
                  )} Uhr`
                : ""}
            </button>
          )}
        </CardContent>
      </Card>

      {/* Staff-Hinweis falls Tabelle für Spieler & Eltern ausgeblendet ist */}
      {isStaff && !standings.showStandings && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-border bg-muted/40 px-3.5 py-2.5 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-2 min-w-0">
            <EyeOff className="h-3.5 w-3.5 shrink-0" />
            <span>
              Diese Tabelle ist für Spieler &amp; Eltern aktuell ausgeblendet.
            </span>
          </span>
          {!compact && (
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="font-semibold text-primary hover:underline shrink-0 cursor-pointer"
            >
              Ändern
            </button>
          )}
        </div>
      )}

      {/* Sonntagabend-Ehrlichkeit: neueres lokales Ergebnis noch nicht in offizieller Tabelle */}
      {standings.staleHint?.hasNewerLocalResult && (
        <div className="flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-900 dark:text-amber-300">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>
            Euer {standings.staleHint.latestLocalMatchScore} gegen{" "}
            {standings.staleHint.latestLocalMatchOpponent} ist in der offiziellen
            Tabelle evtl. noch nicht verrechnet. Wird aktualisiert, sobald der
            Verband den Spielbericht freigibt.
          </span>
        </div>
      )}

      {/* Feedback nach manuellem Refresh */}
      {refreshFeedback && (
        <div
          className={cn(
            "flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs",
            refreshFeedback.type === "error"
              ? "border-destructive/30 bg-destructive/10 text-destructive"
              : "border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300"
          )}
        >
          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
          <span>{refreshFeedback.text}</span>
        </div>
      )}

      {/* Haupttabelle: 5 Spalten auf 390 px (0 horizontales Scrollen), 7 auf Desktop */}
      <Card className="overflow-hidden">
        <div className="w-full overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-border bg-muted/35 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                <th className="w-9 py-2.5 pl-3 pr-1 text-center">#</th>
                <th className="py-2.5 px-1.5">Mannschaft</th>
                <th className="w-9 py-2.5 px-1 text-right">Sp</th>
                <th className="hidden md:table-cell w-20 py-2.5 px-2 text-right">
                  S-U-N
                </th>
                <th className="hidden sm:table-cell w-20 py-2.5 px-2 text-right">
                  Tore
                </th>
                <th className="w-11 py-2.5 px-1 text-right">Diff</th>
                <th className="w-14 py-2.5 pl-1 pr-3 text-right">Pkt</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {standings.rows.map((row) => {
                const isInactive = row.status !== "ACTIVE";
                const diffLabel =
                  row.goalDiff > 0 ? `+${row.goalDiff}` : String(row.goalDiff);
                const borderClass = row.isOwnTeam
                  ? "border-l-[3px] border-l-primary"
                  : row.zoneType
                    ? ZONE_BORDER_CLASS[row.zoneType]
                    : "border-l-[3px] border-l-transparent";

                return (
                  <tr
                    key={row.id}
                    onClick={() => setSelectedRow(row)}
                    className={cn(
                      "min-h-[48px] transition-colors cursor-pointer hover:bg-muted/50",
                      borderClass,
                      row.isOwnTeam && "bg-primary/8 hover:bg-primary/12",
                      isInactive && "opacity-60"
                    )}
                  >
                    <td className="py-3 pl-2.5 pr-1 text-center font-mono text-xs font-bold tabular-nums text-muted-foreground">
                      {row.status === "ACTIVE" && row.rank !== null
                        ? row.rank
                        : "–"}
                    </td>
                    <td className="py-2.5 px-1.5 max-w-0">
                      <p
                        className={cn(
                          "truncate text-sm leading-tight",
                          row.isOwnTeam
                            ? "font-bold text-foreground"
                            : "font-medium text-foreground"
                        )}
                      >
                        {row.teamName}
                      </p>
                      {row.isNextOpponent && (
                        <p className="mt-0.5 truncate text-[11px] font-medium text-primary">
                          Nächster Gegner
                          {row.nextMatchAt
                            ? ` · ${formatGermanDate(row.nextMatchAt, {
                                includeWeekday: true,
                              })}`
                            : ""}
                        </p>
                      )}
                      {!row.isNextOpponent &&
                        row.status === "OUT_OF_COMPETITION" && (
                          <p className="mt-0.5 text-[11px] text-muted-foreground">
                            Außer Konkurrenz (a.K.)
                          </p>
                        )}
                      {!row.isNextOpponent && row.status === "WITHDRAWN" && (
                        <p className="mt-0.5 text-[11px] text-muted-foreground">
                          Zurückgezogen
                        </p>
                      )}
                    </td>
                    <td className="py-3 px-1 text-right font-mono text-xs tabular-nums text-muted-foreground">
                      {row.played}
                    </td>
                    <td className="hidden md:table-cell py-3 px-2 text-right font-mono text-xs tabular-nums text-muted-foreground">
                      {row.wins}-{row.draws}-{row.losses}
                    </td>
                    <td className="hidden sm:table-cell py-3 px-2 text-right font-mono text-xs tabular-nums text-muted-foreground">
                      {row.goalsFor}:{row.goalsAgainst}
                    </td>
                    <td
                      className={cn(
                        "py-3 px-1 text-right font-mono text-xs tabular-nums",
                        row.goalDiff > 0
                          ? "text-emerald-700 dark:text-emerald-400"
                          : row.goalDiff < 0
                            ? "text-rose-700 dark:text-rose-400"
                            : "text-muted-foreground"
                      )}
                    >
                      {diffLabel}
                    </td>
                    <td className="py-3 pl-1 pr-3 text-right font-mono text-sm font-extrabold tabular-nums text-foreground">
                      {row.plusPoints}:{row.minusPoints}
                      {row.pointAdjustmentNote ? "*" : ""}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Ruhiger Footer + bedarfsgerechte Mini-Legende */}
      <div className="space-y-1.5 px-1 text-xs text-muted-foreground">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span>
            Stand: {formatSyncTimestamp(standings.syncedAt)} · {providerLabel}
          </span>
          {standings.group?.externalUrl && (
            <ExternalAnchor
              href={standings.group.externalUrl}
              className="inline-flex items-center gap-1 font-semibold text-primary hover:underline"
            >
              <span>Offizielle Tabelle öffnen</span>
              <ExternalLink className="h-3 w-3" />
            </ExternalAnchor>
          )}
        </div>

        <p className="text-[11px] leading-relaxed text-muted-foreground/90">
          Sp = Spiele · Pkt = Plus:Minus (Sieg 2:0, Remis 1:1) · Bei Punktgleichheit
          kann der direkte Vergleich entscheiden. Tippe auf eine Mannschaft für
          Details.
          {standings.hasOutOfCompetitionTeams
            ? " · a.K. = außer Konkurrenz"
            : ""}
          {standings.hasWithdrawnTeams ? " · zg. = zurückgezogen" : ""}
          {standings.hasPointAdjustments
            ? " · * = inkl. offizieller Punktwertung/-abzug"
            : ""}
        </p>

        {standings.hasZones && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-0.5 text-[11px]">
            {standings.rows.some((r) => r.zoneType === "PROMOTION") && (
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-1 rounded-full bg-emerald-500" />
                {STANDING_ZONE_LABELS.PROMOTION}
              </span>
            )}
            {standings.rows.some((r) => r.zoneType === "PLAYOFF") && (
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-1 rounded-full bg-amber-500" />
                {STANDING_ZONE_LABELS.PLAYOFF}
              </span>
            )}
            {standings.rows.some((r) => r.zoneType === "RELEGATION") && (
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-1 rounded-full bg-rose-500" />
                {STANDING_ZONE_LABELS.RELEGATION}
              </span>
            )}
          </div>
        )}
      </div>

      {/* Progressive Disclosure: Detail-Sheet pro Zeile */}
      <StandingRowDetailSheet
        row={selectedRow}
        ownStanding={standings.ownStanding}
        activeTeamCount={standings.activeTeamCount}
        groupName={standings.group?.name ?? null}
        isStaff={isStaff}
        onClose={() => setSelectedRow(null)}
        onOpenEvent={onOpenEvent}
      />

      {/* Staff-Dialoge (Sichtbarkeit/Zonen & einfache Wettbewerbs-Korrektur) */}
      {isStaff && !compact && (
        <>
          <StandingsSettingsDialog
            key={`${standings.teamId}-${standings.showStandings}-${standings.autoCompetitionSync}-${JSON.stringify(standings.zoneConfig)}`}
            open={settingsOpen}
            onOpenChange={setSettingsOpen}
            standings={standings}
            onSaved={(updated) => onStandingsUpdated?.(updated)}
          />
          <CompetitionQuickFixDialog
            open={competitionsOpen}
            onOpenChange={setCompetitionsOpen}
            standings={standings}
            clubName={clubName}
            onUpdated={(updated) => onStandingsUpdated?.(updated)}
          />
        </>
      )}
    </div>
  );
}
