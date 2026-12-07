"use client";

import { useState } from "react";
import {
  AlertCircle,
  ExternalLink,
  EyeOff,
  Info,
  Loader2,
  MoreHorizontal,
  RefreshCw,
  SlidersHorizontal,
  Trophy,
} from "lucide-react";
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
import { formatGermanDate, formatGermanTime } from "@/domain/date-time";
import { LEAGUE_PROVIDER_LABELS } from "@/domain/schemas/league";
import {
  STANDING_ZONE_LABELS,
  type LeagueStandingRowDTO,
  type StandingZoneType,
  type TeamStandingsOverviewDTO,
} from "@/domain/schemas/standings";
import { cn } from "@/lib/utils";
import { StandingRowDetailSheet } from "./standing-row-detail-sheet";
import { StandingsSettingsDialog } from "./standings-settings-dialog";

interface TeamStandingsPanelProps {
  standings: TeamStandingsOverviewDTO | null;
  loading?: boolean;
  isStaff: boolean;
  compact?: boolean;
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
  loading = false,
  isStaff,
  compact = false,
  onStandingsUpdated,
  onOpenLeagueSync,
  onOpenEvent,
}: TeamStandingsPanelProps) {
  const [selectedRow, setSelectedRow] = useState<LeagueStandingRowDTO | null>(
    null
  );
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshFeedback, setRefreshFeedback] = useState<{
    type: "info" | "error";
    text: string;
  } | null>(null);

  async function handleRefresh() {
    if (!standings || refreshing) return;
    setRefreshing(true);
    setRefreshFeedback(null);
    try {
      const res = await fetch(
        `/api/v1/teams/${encodeURIComponent(standings.teamId)}/standings/refresh`,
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

  // Leere / nicht anwendbare Zustände sauber & ehrlich abbilden
  if (standings.rows.length === 0) {
    if (standings.availability === "NOT_APPLICABLE_YOUTH") {
      return (
        <EmptyState
          icon={<Trophy className="h-5 w-5" />}
          title="Ohne offizielle Wertungstabelle"
          description="Im Kinderhandball bzw. bei Spielfesten führt der Verband bewusst keine offizielle Tabelle."
        />
      );
    }

    if (standings.availability === "UNSUPPORTED_COMPETITION") {
      return (
        <EmptyState
          icon={<Trophy className="h-5 w-5" />}
          title="Kein Tabellenbetrieb"
          description="Für diesen Wettbewerb (z. B. Pokal oder K.-o.-Runde) gibt es keine Liga-Tabelle."
        />
      );
    }

    if (standings.availability === "NO_LEAGUE_LINK") {
      return (
        <EmptyState
          icon={<Trophy className="h-5 w-5" />}
          title="Noch keine Verbandsstaffel verknüpft"
          description={
            isStaff
              ? "Verknüpfe deine Mannschaft mit dem offiziellen Liga-Verzeichnis (nuLiga / Handball360), damit die aktuelle Tabelle automatisch synchronisiert wird."
              : "Sobald dein Trainer-Team die Mannschaft mit der offiziellen Verbandsstaffel verknüpft hat, erscheint hier die aktuelle Tabelle."
          }
          action={
            isStaff && onOpenLeagueSync ? (
              <Button onClick={onOpenLeagueSync}>Liga verknüpfen</Button>
            ) : undefined
          }
        />
      );
    }

    return (
      <EmptyState
        icon={<Trophy className="h-5 w-5" />}
        title="Noch keine Tabellendaten geladen"
        description={
          standings.syncError
            ? `Letzter Abruf fehlgeschlagen: ${standings.syncError}`
            : "Die offizielle Tabelle wird automatisch beim nächsten Liga-Sync geladen."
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
                <p className="truncate text-sm font-bold text-foreground">
                  {standings.group?.name ?? standings.teamName}
                </p>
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

              {isStaff && !compact && (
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

          {/* Nächster Gegner als ruhige 1-Zeile (wenn bekannt) */}
          {standings.nextOpponentStanding && (
            <p className="mt-2.5 border-t border-border pt-2 text-xs text-muted-foreground">
              Nächstes Spiel:{" "}
              <span className="font-semibold text-foreground">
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
            </p>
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
            <a
              href={standings.group.externalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-semibold text-primary hover:underline"
            >
              <span>Offizielle Tabelle öffnen</span>
              <ExternalLink className="h-3 w-3" />
            </a>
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

      {/* Staff-Einstellungsdialog (Sichtbarkeit & optionale Zonen) */}
      {isStaff && !compact && (
        <StandingsSettingsDialog
          key={`${standings.teamId}-${standings.showStandings}-${JSON.stringify(standings.zoneConfig)}`}
          open={settingsOpen}
          onOpenChange={setSettingsOpen}
          standings={standings}
          onSaved={(updated) => onStandingsUpdated?.(updated)}
        />
      )}
    </div>
  );
}
