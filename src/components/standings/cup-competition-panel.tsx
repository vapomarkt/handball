"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ChevronDown,
  ChevronUp,
  Crosshair,
  ExternalLink,
  GitBranch,
  Info,
  List,
  Trophy,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ExternalAnchor } from "@/components/ui/external-link";
import { SelectNative } from "@/components/ui/select-native";
import { formatGermanDate, formatGermanTime } from "@/domain/date-time";
import {
  COMPETITION_STATUS_LABELS,
  type TeamCompetitionSummaryDTO,
} from "@/domain/schemas/competition";
import { LEAGUE_PROVIDER_LABELS } from "@/domain/schemas/league";
import {
  MATCH_DECIDED_BY_LABELS,
  type CompetitionMatchDTO,
  type CupOverviewDTO,
  type CupRoundDTO,
  type TeamStandingsOverviewDTO,
} from "@/domain/schemas/standings";
import { cn } from "@/lib/utils";
import { TeamStandingsPanel } from "./team-standings-panel";

interface CupCompetitionPanelProps {
  standings: TeamStandingsOverviewDTO;
  cupOverview: CupOverviewDTO;
  cupCompetitions: TeamCompetitionSummaryDTO[];
  isStaff: boolean;
  switchingCompetition?: boolean;
  onSelectCompetition?: (competitionId: string) => void;
  onOpenEvent?: (eventId: string) => void;
}

function formatSyncTimestamp(iso: string | null): string {
  if (!iso) return "Noch nicht synchronisiert";
  return `${formatGermanDate(iso, { includeWeekday: true })}, ${formatGermanTime(iso)} Uhr`;
}

function formatMatchDateMeta(match: CompetitionMatchDTO): string {
  const parts: string[] = [];
  if (match.startsAt) {
    parts.push(formatGermanDate(match.startsAt, { includeWeekday: true }));
    if (!match.timeTbd) {
      parts.push(`${formatGermanTime(match.startsAt)} Uhr`);
    }
  } else {
    parts.push("Termin offen");
  }
  if (match.venueName) {
    parts.push(match.venueName);
  }
  return parts.join(" · ");
}

function formatScoreDisplay(match: CompetitionMatchDTO): string | null {
  if (match.status === "BYE") return "Freilos";
  if (match.status === "CANCELLED") return "Abgesagt";
  if (match.status === "POSTPONED") return "Verlegt";
  if (match.homeScoreFull !== null && match.awayScoreFull !== null) {
    return `${match.homeScoreFull}:${match.awayScoreFull}`;
  }
  if (match.status === "FORFEIT") return "Wertung";
  return null;
}

function CupMatchCard({
  match,
  isStaff,
  groupName,
  onOpenEvent,
}: {
  match: CompetitionMatchDTO;
  isStaff: boolean;
  groupName: string;
  onOpenEvent?: (eventId: string) => void;
}) {
  const scoreText = formatScoreDisplay(match);
  const decidedLabel =
    match.decidedBy !== "REGULAR" && match.status !== "BYE"
      ? MATCH_DECIDED_BY_LABELS[match.decidedBy]
      : "";
  const homeWon = match.winnerSide === "HOME";
  const awayWon = match.winnerSide === "AWAY";
  const clickableOwn = Boolean(match.isOwnMatch && match.eventId && onOpenEvent);

  const halfTimeLabel =
    match.homeScoreHalf !== null && match.awayScoreHalf !== null
      ? `(${match.homeScoreHalf}:${match.awayScoreHalf})`
      : null;

  const content = (
    <div
      className={cn(
        "rounded-xl border border-border bg-card px-3.5 py-3 transition-colors",
        match.isOwnMatch
          ? "border-l-[3px] border-l-primary bg-primary/6"
          : "hover:bg-muted/35",
        clickableOwn && "cursor-pointer hover:bg-primary/10"
      )}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex items-center justify-between gap-2">
            <span
              className={cn(
                "truncate text-sm leading-tight",
                homeWon || (match.isOwnMatch && match.isOwnHome)
                  ? "font-bold text-foreground"
                  : "font-medium text-foreground"
              )}
            >
              {match.homeTeamName}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span
              className={cn(
                "truncate text-sm leading-tight",
                awayWon || (match.isOwnMatch && match.isOwnHome === false)
                  ? "font-bold text-foreground"
                  : "font-medium text-foreground"
              )}
            >
              {match.awayTeamName}
            </span>
          </div>
        </div>

        <div className="shrink-0 text-right space-y-0.5">
          {scoreText ? (
            <p
              className={cn(
                "font-mono text-sm font-extrabold tabular-nums",
                match.status === "CANCELLED" || match.status === "POSTPONED"
                  ? "text-xs font-semibold text-muted-foreground"
                  : "text-foreground"
              )}
            >
              {scoreText}
            </p>
          ) : (
            <p className="text-xs font-semibold text-muted-foreground">vs.</p>
          )}
          {halfTimeLabel && (
            <p className="font-mono text-[11px] tabular-nums text-muted-foreground">
              HZ {halfTimeLabel}
            </p>
          )}
          {decidedLabel && (
            <Badge variant="secondary" className="text-[10px] px-1.5 py-0">
              {decidedLabel}
            </Badge>
          )}
        </div>
      </div>

      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-1.5 text-[11px] text-muted-foreground">
        <span className="truncate">{formatMatchDateMeta(match)}</span>
        <div className="flex items-center gap-2 shrink-0">
          {match.isOwnMatch && match.isOwnHome !== null && (
            <span className="font-semibold text-primary">
              {match.isOwnHome ? "Heim" : "Auswärts"}
            </span>
          )}
          {clickableOwn && (
            <span className="font-semibold text-primary">Details →</span>
          )}
          {!match.isOwnMatch && isStaff && match.status !== "BYE" && (
            <Link
              href={`/taktik?tab=scouting&opponentName=${encodeURIComponent(match.homeTeamName)}&leagueName=${encodeURIComponent(groupName)}`}
              className="inline-flex items-center gap-1 font-medium text-muted-foreground hover:text-primary transition-colors"
              onClick={(e) => e.stopPropagation()}
            >
              <Crosshair className="h-3 w-3" />
              <span>Scouting</span>
            </Link>
          )}
        </div>
      </div>
    </div>
  );

  if (clickableOwn) {
    return (
      <button
        type="button"
        onClick={() => onOpenEvent?.(match.eventId!)}
        className="block w-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-xl"
      >
        {content}
      </button>
    );
  }

  return content;
}

function CupBracketView({
  rounds,
  onOpenEvent,
}: {
  rounds: readonly CupRoundDTO[];
  onOpenEvent?: (eventId: string) => void;
}) {
  const mainRounds = rounds
    .filter((r) => r.roundOrder >= 60 && r.roundOrder !== 95)
    .sort((a, b) => a.roundOrder - b.roundOrder);
  const thirdPlaceRound = rounds.find((r) => r.roundOrder === 95) ?? null;

  return (
    <div className="space-y-4">
      <div className="flex gap-4 overflow-x-auto pb-2 snap-x snap-mandatory">
        {mainRounds.map((round) => (
          <div
            key={round.roundKey}
            className="min-w-[240px] flex-1 snap-start space-y-2.5"
          >
            <div className="flex items-center justify-between px-1">
              <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                {round.roundName}
              </p>
              <span className="text-[11px] text-muted-foreground">
                {round.matches.length}{" "}
                {round.matches.length === 1 ? "Spiel" : "Spiele"}
              </span>
            </div>

            <div className="flex flex-col justify-around gap-3">
              {round.matches.map((match) => {
                const scoreText = formatScoreDisplay(match);
                const decidedLabel =
                  match.decidedBy !== "REGULAR" && match.status !== "BYE"
                    ? MATCH_DECIDED_BY_LABELS[match.decidedBy]
                    : "";
                const clickable = Boolean(
                  match.isOwnMatch && match.eventId && onOpenEvent
                );

                const box = (
                  <div
                    className={cn(
                      "rounded-xl border border-border bg-card p-3 space-y-1.5 text-xs transition-colors",
                      match.isOwnMatch &&
                        "border-primary/60 bg-primary/8 ring-1 ring-primary/20",
                      clickable && "cursor-pointer hover:bg-primary/12"
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={cn(
                          "truncate",
                          match.winnerSide === "HOME"
                            ? "font-bold text-foreground"
                            : "text-foreground"
                        )}
                      >
                        {match.homeTeamName}
                      </span>
                      <span className="font-mono font-bold tabular-nums text-foreground shrink-0">
                        {match.homeScoreFull !== null ? match.homeScoreFull : "–"}
                      </span>
                    </div>
                    <div className="h-px bg-border/60" />
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={cn(
                          "truncate",
                          match.winnerSide === "AWAY"
                            ? "font-bold text-foreground"
                            : "text-foreground"
                        )}
                      >
                        {match.awayTeamName}
                      </span>
                      <span className="font-mono font-bold tabular-nums text-foreground shrink-0">
                        {match.awayScoreFull !== null ? match.awayScoreFull : "–"}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-1 text-[10px] text-muted-foreground">
                      <span className="truncate">
                        {match.startsAt
                          ? formatGermanDate(match.startsAt, {
                              includeWeekday: false,
                            })
                          : "Offen"}
                      </span>
                      {(decidedLabel || (scoreText && match.homeScoreFull === null)) && (
                        <span className="font-semibold text-foreground shrink-0">
                          {decidedLabel || scoreText}
                        </span>
                      )}
                    </div>
                  </div>
                );

                return clickable ? (
                  <button
                    key={match.id}
                    type="button"
                    onClick={() => onOpenEvent?.(match.eventId!)}
                    className="block w-full text-left"
                  >
                    {box}
                  </button>
                ) : (
                  <div key={match.id}>{box}</div>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {thirdPlaceRound && thirdPlaceRound.matches.length > 0 && (
        <div className="space-y-2 border-t border-border pt-3">
          <p className="px-1 text-xs font-bold uppercase tracking-wider text-muted-foreground">
            {thirdPlaceRound.roundName}
          </p>
          <div className="grid gap-2.5 sm:grid-cols-2">
            {thirdPlaceRound.matches.map((m) => (
              <CupMatchCard
                key={m.id}
                match={m}
                isStaff={false}
                groupName={thirdPlaceRound.roundName}
                onOpenEvent={onOpenEvent}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export function CupCompetitionPanel({
  standings,
  cupOverview,
  cupCompetitions,
  isStaff,
  switchingCompetition = false,
  onSelectCompetition,
  onOpenEvent,
}: CupCompetitionPanelProps) {
  const defaultRoundKey = useMemo(() => {
    const ownRounds = cupOverview.rounds.filter((r) => r.hasOwnMatch);
    if (ownRounds.length > 0) {
      return ownRounds[ownRounds.length - 1].roundKey;
    }
    return cupOverview.rounds[cupOverview.rounds.length - 1]?.roundKey ?? null;
  }, [cupOverview.rounds]);

  const [selectedRoundKey, setSelectedRoundKey] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<"rounds" | "bracket">("rounds");
  const [expandedForeignRounds, setExpandedForeignRounds] = useState<
    Record<string, boolean>
  >({});

  const effectiveRoundKey =
    selectedRoundKey &&
    cupOverview.rounds.some((r) => r.roundKey === selectedRoundKey)
      ? selectedRoundKey
      : defaultRoundKey;

  const activeRound =
    cupOverview.rounds.find((r) => r.roundKey === effectiveRoundKey) ??
    cupOverview.rounds[0] ??
    null;

  const nextOwnCupMatch = useMemo(() => {
    return (
      cupOverview.ownMatches
        .filter((m) => m.status === "SCHEDULED" || m.status === "POSTPONED")
        .sort((a, b) => (a.startsAt ?? "").localeCompare(b.startsAt ?? ""))[0] ??
      null
    );
  }, [cupOverview.ownMatches]);

  const effectiveViewMode =
    viewMode === "bracket" && cupOverview.canRenderBracket
      ? "bracket"
      : "rounds";

  const providerLabel = LEAGUE_PROVIDER_LABELS[cupOverview.provider] ?? "Verband";

  return (
    <div className="space-y-4">
      {/* Pokal-Status-Card (1 ruhige Card analog zur Liga-Positions-Card) */}
      <Card>
        <CardContent className="p-4 space-y-2.5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <Trophy className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <p className="truncate text-sm font-bold text-foreground">
                    {cupOverview.groupName}
                  </p>
                  {cupOverview.statusSummary && (
                    <Badge variant="secondary" className="text-[11px]">
                      {cupOverview.statusSummary}
                    </Badge>
                  )}
                </div>
                <p className="text-xs text-muted-foreground">
                  {cupOverview.seasonName} · {cupOverview.ownMatches.length}{" "}
                  {cupOverview.ownMatches.length === 1
                    ? "eigenes Pokalspiel"
                    : "eigene Pokalspiele"}
                </p>
              </div>
            </div>

            {cupOverview.canRenderBracket && (
              <div
                className="inline-flex shrink-0 items-center rounded-lg bg-muted p-0.5"
                role="group"
                aria-label="Pokal-Darstellung wechseln"
              >
                <button
                  type="button"
                  onClick={() => setViewMode("rounds")}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer",
                    effectiveViewMode === "rounds"
                      ? "bg-card text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  <List className="h-3.5 w-3.5" />
                  <span>Runden</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("bracket")}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer",
                    effectiveViewMode === "bracket"
                      ? "bg-card text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  <GitBranch className="h-3.5 w-3.5" />
                  <span>Baum</span>
                </button>
              </div>
            )}
          </div>

          {cupCompetitions.length >= 2 && onSelectCompetition && (
            <div className="flex items-center justify-between gap-2 border-t border-border pt-2.5">
              <span className="text-xs text-muted-foreground">
                Pokal-Wettbewerb:
              </span>
              <SelectNative
                aria-label="Pokal-Wettbewerb auswählen"
                value={standings.activeCompetitionId ?? ""}
                disabled={switchingCompetition}
                onChange={(e) => onSelectCompetition(e.target.value)}
                className="h-8 max-w-[260px] text-xs"
              >
                {cupCompetitions.map((comp) => (
                  <option key={comp.id} value={comp.id}>
                    {comp.groupName} ({COMPETITION_STATUS_LABELS[comp.status]})
                  </option>
                ))}
              </SelectNative>
            </div>
          )}

          {nextOwnCupMatch && (
            <div className="flex items-center justify-between gap-2 border-t border-border pt-2 text-xs">
              <p className="min-w-0 truncate text-muted-foreground">
                Nächstes Pokalspiel:{" "}
                <span className="font-semibold text-foreground">
                  {nextOwnCupMatch.isOwnHome
                    ? nextOwnCupMatch.awayTeamName
                    : nextOwnCupMatch.homeTeamName}
                </span>
                {nextOwnCupMatch.startsAt
                  ? ` · ${formatGermanDate(nextOwnCupMatch.startsAt, { includeWeekday: true })}`
                  : ""}
              </p>
              {nextOwnCupMatch.eventId && onOpenEvent && (
                <button
                  type="button"
                  onClick={() => onOpenEvent(nextOwnCupMatch.eventId!)}
                  className="shrink-0 font-semibold text-primary hover:underline cursor-pointer"
                >
                  Zum Spiel →
                </button>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Pokal-Vorrunde mit echter Gruppentabelle (z. B. 3er/4er-Gruppe) */}
      {cupOverview.hasGroupTable && standings.rows.length > 0 && (
        <TeamStandingsPanel
          standings={standings}
          isStaff={isStaff}
          compact={true}
          hideHeaderActions={true}
          onOpenEvent={onOpenEvent}
        />
      )}

      {/* Leerer Zustand falls noch keine Pokalspiele vorliegen */}
      {cupOverview.rounds.length === 0 ? (
        <EmptyState
          icon={<Trophy className="h-5 w-5" />}
          title="Noch keine Pokal-Paarungen veröffentlicht"
          description={
            cupOverview.matchesError
              ? `Letzter Abruf fehlgeschlagen: ${cupOverview.matchesError}`
              : "Sobald der Verband die Pokal-Auslosung bzw. Paarungen veröffentlicht, erscheinen sie automatisch hier."
          }
        />
      ) : effectiveViewMode === "bracket" ? (
        <CupBracketView
          rounds={cupOverview.rounds}
          onOpenEvent={onOpenEvent}
        />
      ) : (
        <div className="space-y-3">
          {/* Horizontal scrollbare Runden-Chips (nur ab >= 2 Runden) */}
          {cupOverview.rounds.length >= 2 && (
            <div
              className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar"
              role="tablist"
              aria-label="Pokalrunden"
            >
              {cupOverview.rounds.map((round) => {
                const active = round.roundKey === activeRound?.roundKey;
                return (
                  <button
                    key={round.roundKey}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setSelectedRoundKey(round.roundKey)}
                    className={cn(
                      "inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold transition-colors cursor-pointer",
                      active
                        ? "border-primary/40 bg-primary/10 text-primary"
                        : "border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground"
                    )}
                  >
                    <span>{round.roundName}</span>
                    {round.hasOwnMatch && (
                      <span
                        className="h-1.5 w-1.5 rounded-full bg-primary"
                        aria-hidden="true"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {/* Paarungen der ausgewählten Runde (eigene oben, fremde bei großer Runde einklappbar) */}
          {activeRound && (() => {
            const ownInRound = activeRound.matches.filter((m) => m.isOwnMatch);
            const otherInRound = activeRound.matches.filter(
              (m) => !m.isOwnMatch
            );
            const shouldCollapseOthers =
              ownInRound.length > 0 && otherInRound.length > 4;
            const othersExpanded = Boolean(
              expandedForeignRounds[activeRound.roundKey]
            );
            const visibleOthers =
              shouldCollapseOthers && !othersExpanded ? [] : otherInRound;

            return (
              <div className="space-y-2.5">
                {ownInRound.map((m) => (
                  <CupMatchCard
                    key={m.id}
                    match={m}
                    isStaff={isStaff}
                    groupName={cupOverview.groupName}
                    onOpenEvent={onOpenEvent}
                  />
                ))}

                {visibleOthers.map((m) => (
                  <CupMatchCard
                    key={m.id}
                    match={m}
                    isStaff={isStaff}
                    groupName={cupOverview.groupName}
                    onOpenEvent={onOpenEvent}
                  />
                ))}

                {shouldCollapseOthers && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="w-full text-xs"
                    onClick={() =>
                      setExpandedForeignRounds((prev) => ({
                        ...prev,
                        [activeRound.roundKey]: !othersExpanded,
                      }))
                    }
                  >
                    {othersExpanded ? (
                      <>
                        <ChevronUp className="h-3.5 w-3.5" />
                        <span>Weitere Spiele dieser Runde ausblenden</span>
                      </>
                    ) : (
                      <>
                        <ChevronDown className="h-3.5 w-3.5" />
                        <span>
                          Weitere {otherInRound.length} Spiele dieser Runde
                          anzeigen
                        </span>
                      </>
                    )}
                  </Button>
                )}
              </div>
            );
          })()}
        </div>
      )}

      {/* Ehrlicher Hinweis falls nur eigene Pokalspiele statt gesamter Runde vorliegen */}
      {cupOverview.isOwnMatchesOnly && cupOverview.ownMatches.length > 0 && (
        <div className="flex items-start gap-2 rounded-xl border border-border bg-muted/35 px-3.5 py-2.5 text-xs text-muted-foreground">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>
            Aktuell sind nur eure eigenen Pokalspiele geladen. Alle weiteren
            Paarungen dieser Pokalrunde erscheinen nach dem nächsten
            Verbandsabgleich oder direkt beim Verband.
          </span>
        </div>
      )}

      {/* Ruhiger Footer */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-muted-foreground">
        <span>
          Stand: {formatSyncTimestamp(cupOverview.matchesSyncedAt)} ·{" "}
          {providerLabel}
        </span>
        {cupOverview.externalUrl && (
          <ExternalAnchor
            href={cupOverview.externalUrl}
            className="inline-flex items-center gap-1 font-semibold text-primary hover:underline"
          >
            <span>Offizielle Pokalseite öffnen</span>
            <ExternalLink className="h-3 w-3" />
          </ExternalAnchor>
        )}
      </div>
    </div>
  );
}
