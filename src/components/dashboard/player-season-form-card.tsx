"use client";

import Link from "next/link";
import { ChevronRight, TrendingUp, Trophy } from "lucide-react";
import {
  CARD_ACTION_LAYER_CLASS,
  CARD_OVERLAY_TRIGGER_CLASS,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { formatGermanDate } from "@/domain/date-time";
import {
  MATCH_OUTCOME_LABELS,
  type MatchOutcome,
} from "@/domain/schemas/event";
import type { TeamStandingsOverviewDTO } from "@/domain/schemas/standings";
import type { PlayerSeasonSummary } from "@/domain/services/player-dashboard";
import { cn } from "@/lib/utils";

interface PlayerSeasonFormCardProps {
  summary: PlayerSeasonSummary | null;
  standings?: TeamStandingsOverviewDTO | null;
}

const OUTCOME_SHORT: Record<MatchOutcome, string> = {
  WIN: "S",
  DRAW: "U",
  LOSS: "N",
};

const OUTCOME_CHIP_CLASS: Record<MatchOutcome, string> = {
  WIN: "bg-emerald-600 text-white dark:bg-emerald-500/90",
  DRAW: "bg-amber-500 text-white dark:bg-amber-500/90",
  LOSS: "bg-rose-600 text-white dark:bg-rose-500/90",
};

const OUTCOME_SCORE_CLASS: Record<MatchOutcome, string> = {
  WIN: "text-emerald-700 dark:text-emerald-400",
  DRAW: "text-amber-700 dark:text-amber-400",
  LOSS: "text-rose-700 dark:text-rose-400",
};

export function PlayerSeasonFormCard({
  summary,
  standings = null,
}: PlayerSeasonFormCardProps) {
  const hasOfficialStandings = Boolean(
    standings &&
      standings.availability === "AVAILABLE" &&
      standings.ownStanding
  );
  const ownStanding = hasOfficialStandings ? standings!.ownStanding! : null;

  if (!summary && !ownStanding) return null;

  const lastMatch = summary?.lastMatch ?? null;
  const plusPoints = ownStanding?.plusPoints ?? summary?.plusPoints ?? 0;
  const minusPoints = ownStanding?.minusPoints ?? summary?.minusPoints ?? 0;
  const wins = ownStanding?.wins ?? summary?.wins ?? 0;
  const draws = ownStanding?.draws ?? summary?.draws ?? 0;
  const losses = ownStanding?.losses ?? summary?.losses ?? 0;
  const goalsFor = ownStanding?.goalsFor ?? summary?.goalsFor ?? 0;
  const goalsAgainst = ownStanding?.goalsAgainst ?? summary?.goalsAgainst ?? 0;
  const goalDiff = ownStanding?.goalDiff ?? summary?.goalDiff ?? 0;
  const goalDiffLabel = goalDiff > 0 ? `+${goalDiff}` : String(goalDiff);

  const primaryHref = lastMatch
    ? `/termine?eventId=${encodeURIComponent(lastMatch.eventId)}`
    : "/termine?tab=table";

  const titleLabel =
    lastMatch && ownStanding
      ? "Letztes Spiel & Tabelle"
      : lastMatch
        ? "Letztes Spiel & Saisonform"
        : "Aktuelle Liga-Tabelle";

  return (
    <Card interactive>
      <CardHeader className="pb-2.5">
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2 text-base min-w-0">
            {ownStanding ? (
              <Trophy className="h-4 w-4 text-primary shrink-0" />
            ) : (
              <TrendingUp className="h-4 w-4 text-primary shrink-0" />
            )}
            <Link
              href={primaryHref}
              className={cn(
                CARD_OVERLAY_TRIGGER_CLASS,
                "truncate transition-colors group-hover:text-primary"
              )}
            >
              {titleLabel}
            </Link>
          </CardTitle>
          <span className="inline-flex items-center gap-1 text-xs font-mono font-bold tabular-nums text-foreground shrink-0">
            {ownStanding && ownStanding.rank !== null
              ? `Platz ${ownStanding.rank} · ${plusPoints}:${minusPoints}`
              : `${plusPoints}:${minusPoints} Pkt.`}
            <ChevronRight
              className="h-4 w-4 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary"
              aria-hidden="true"
            />
          </span>
        </div>
      </CardHeader>

      <CardContent className="pt-0 space-y-3">
        {lastMatch && (
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-foreground truncate">
                {lastMatch.isHome ? "Heim" : "Auswärts"} vs.{" "}
                {lastMatch.opponentName}
              </p>
              <p className="text-xs text-muted-foreground">
                {formatGermanDate(lastMatch.startAt, { includeWeekday: true })}{" "}
                · {MATCH_OUTCOME_LABELS[lastMatch.outcome]}
              </p>
            </div>
            <span
              className={cn(
                "font-mono text-base font-extrabold tabular-nums shrink-0",
                OUTCOME_SCORE_CLASS[lastMatch.outcome]
              )}
            >
              {lastMatch.scoreWithHalfText}
            </span>
          </div>
        )}

        <div
          className={cn(
            "flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground",
            lastMatch && "border-t border-border pt-2.5"
          )}
        >
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <span className="font-semibold text-foreground">
              {wins}S · {draws}U · {losses}N
            </span>
            <span className="tabular-nums">
              Tore {goalsFor}:{goalsAgainst} ({goalDiffLabel})
            </span>
          </div>

          {summary && summary.recentForm.length > 0 && (
            <div
              className="inline-flex items-center gap-1"
              aria-label={`Form der letzten ${summary.recentForm.length} Spiele`}
            >
              {summary.recentForm.map((m) => (
                <span
                  key={m.eventId}
                  title={`${m.isHome ? "Heim" : "Ausw."} vs. ${m.opponentName}: ${m.scoreWithHalfText} (${MATCH_OUTCOME_LABELS[m.outcome]})`}
                  className={cn(
                    "inline-flex h-5 w-5 items-center justify-center rounded-md text-[10px] font-extrabold",
                    OUTCOME_CHIP_CLASS[m.outcome]
                  )}
                >
                  {OUTCOME_SHORT[m.outcome]}
                </span>
              ))}
            </div>
          )}
        </div>

        {hasOfficialStandings && standings && ownStanding && (
          <div
            className={cn(
              CARD_ACTION_LAYER_CLASS,
              "flex items-center justify-between gap-2 border-t border-border pt-2 text-xs"
            )}
          >
            <span className="truncate text-muted-foreground">
              {standings.group?.name ?? "Liga"}
              {ownStanding.rank !== null
                ? ` · ${ownStanding.rank}. von ${standings.activeTeamCount}`
                : ""}
            </span>
            <Link
              href="/termine?tab=table"
              className="inline-flex items-center gap-0.5 font-semibold text-primary hover:underline shrink-0 py-1"
            >
              <span>Tabelle</span>
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
