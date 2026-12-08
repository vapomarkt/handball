"use client";

import Link from "next/link";
import {
  Calendar,
  Crosshair,
  ExternalLink,
  Info,
  Trophy,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ExternalAnchor } from "@/components/ui/external-link";
import { formatGermanDate, formatGermanTime } from "@/domain/date-time";
import {
  STANDING_ENTRY_STATUS_LABELS,
  STANDING_ZONE_LABELS,
  type LeagueStandingRowDTO,
} from "@/domain/schemas/standings";
import { computeHeadToHeadHint } from "@/domain/services/standings-service";
import { cn } from "@/lib/utils";

interface StandingRowDetailSheetProps {
  row: LeagueStandingRowDTO | null;
  ownStanding: LeagueStandingRowDTO | null;
  activeTeamCount: number;
  groupName: string | null;
  isStaff: boolean;
  onClose: () => void;
  onOpenEvent?: (eventId: string) => void;
}

const OUTCOME_LABEL: Record<"WIN" | "DRAW" | "LOSS", string> = {
  WIN: "Sieg",
  DRAW: "Remis",
  LOSS: "Niederlage",
};

const OUTCOME_CLASS: Record<"WIN" | "DRAW" | "LOSS", string> = {
  WIN: "text-emerald-700 dark:text-emerald-400",
  DRAW: "text-amber-700 dark:text-amber-400",
  LOSS: "text-rose-700 dark:text-rose-400",
};

function formatDecimal(val: number | null): string {
  if (val === null) return "–";
  return val.toFixed(1).replace(".", ",");
}

export function StandingRowDetailSheet({
  row,
  ownStanding,
  activeTeamCount,
  groupName,
  isStaff,
  onClose,
  onOpenEvent,
}: StandingRowDetailSheetProps) {
  if (!row) return null;

  const diffLabel =
    row.goalDiff > 0 ? `+${row.goalDiff}` : String(row.goalDiff);
  const rankDescription =
    row.status === "ACTIVE" && row.rank !== null
      ? `Platz ${row.rank} von ${activeTeamCount}`
      : STANDING_ENTRY_STATUS_LABELS[row.status];

  const h2hHint =
    isStaff && !row.isOwnTeam
      ? computeHeadToHeadHint(row.directMatches)
      : null;

  const scoutingParams = new URLSearchParams({
    tab: "scouting",
    opponentName: row.teamName,
  });
  if (groupName) scoutingParams.set("leagueName", groupName);
  if (row.externalUrl) scoutingParams.set("externalUrl", row.externalUrl);

  return (
    <Dialog open={Boolean(row)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-md max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 pr-6">
            <Trophy className="h-4 w-4 text-primary shrink-0" />
            <span className="truncate">{row.teamName}</span>
          </DialogTitle>
          <DialogDescription>
            {rankDescription}
            {row.zoneType ? ` · ${STANDING_ZONE_LABELS[row.zoneType]}` : ""}
            {row.isOwnTeam ? " · Unser Team" : ""}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {/* Kompakte Kernbilanz */}
          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-xl border border-border bg-muted/35 p-3">
              <p className="text-[11px] font-medium text-muted-foreground">
                Punkte
              </p>
              <p className="mt-0.5 font-mono text-lg font-extrabold tabular-nums text-foreground">
                {row.plusPoints}:{row.minusPoints}
              </p>
              <p className="text-[11px] text-muted-foreground">
                {row.played} {row.played === 1 ? "Spiel" : "Spiele"}
              </p>
            </div>

            <div className="rounded-xl border border-border bg-muted/35 p-3">
              <p className="text-[11px] font-medium text-muted-foreground">
                Bilanz (S-U-N)
              </p>
              <p className="mt-0.5 font-mono text-lg font-extrabold tabular-nums text-foreground">
                {row.wins}-{row.draws}-{row.losses}
              </p>
              <p className="text-[11px] text-muted-foreground">
                Siege · Remis · Nied.
              </p>
            </div>

            <div className="rounded-xl border border-border bg-muted/35 p-3">
              <p className="text-[11px] font-medium text-muted-foreground">
                Tore
              </p>
              <p className="mt-0.5 font-mono text-lg font-extrabold tabular-nums text-foreground">
                {row.goalsFor}:{row.goalsAgainst}
              </p>
              <p className="text-[11px] font-mono tabular-nums text-muted-foreground">
                Diff {diffLabel}
              </p>
            </div>
          </div>

          {row.pointAdjustmentNote && (
            <div className="flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>Offizieller Hinweis: {row.pointAdjustmentNote}</span>
            </div>
          )}

          {/* Trainer-Tiefe: Ø Tore / Ø Gegentore im Vergleich */}
          {isStaff && row.played > 0 && (
            <div className="rounded-xl border border-border px-3.5 py-3 space-y-2">
              <p className="text-xs font-semibold text-foreground">
                Tor-Schnitt pro Spiel (Trainer-Kontext)
              </p>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <p className="text-muted-foreground">Ø Eigene Tore</p>
                  <p className="font-mono text-sm font-bold tabular-nums text-foreground">
                    {formatDecimal(row.avgGoalsFor)}
                    {!row.isOwnTeam && ownStanding?.avgGoalsFor != null && (
                      <span className="ml-1.5 font-normal text-muted-foreground">
                        (Wir: {formatDecimal(ownStanding.avgGoalsFor)})
                      </span>
                    )}
                  </p>
                </div>
                <div>
                  <p className="text-muted-foreground">Ø Gegentore</p>
                  <p className="font-mono text-sm font-bold tabular-nums text-foreground">
                    {formatDecimal(row.avgGoalsAgainst)}
                    {!row.isOwnTeam && ownStanding?.avgGoalsAgainst != null && (
                      <span className="ml-1.5 font-normal text-muted-foreground">
                        (Wir: {formatDecimal(ownStanding.avgGoalsAgainst)})
                      </span>
                    )}
                  </p>
                </div>
              </div>
              {h2hHint && (
                <p className="border-t border-border pt-2 text-xs text-muted-foreground">
                  {h2hHint}
                </p>
              )}
            </div>
          )}

          {/* Unsere direkten Saison-Duelle gegen dieses Team */}
          {!row.isOwnTeam && row.directMatches.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-semibold text-foreground">
                Unsere Spiele gegen {row.teamName}
              </p>
              <div className="divide-y divide-border rounded-xl border border-border">
                {row.directMatches.map((m) => (
                  <button
                    key={m.eventId}
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenEvent?.(m.eventId);
                    }}
                    className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left text-xs transition-colors hover:bg-muted/60 cursor-pointer"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-foreground">
                        {m.isHome ? "Heimspiel" : "Auswärtsspiel"} ·{" "}
                        {formatGermanDate(m.startAt, { includeWeekday: true })}
                      </p>
                      <p className="text-muted-foreground">
                        {m.isFinished && m.outcome
                          ? OUTCOME_LABEL[m.outcome]
                          : `Anwurf ${formatGermanTime(m.startAt)} Uhr`}
                      </p>
                    </div>
                    {m.isFinished && m.scoreText && m.outcome ? (
                      <span
                        className={cn(
                          "font-mono text-sm font-extrabold tabular-nums shrink-0",
                          OUTCOME_CLASS[m.outcome]
                        )}
                      >
                        {m.scoreText}
                      </span>
                    ) : (
                      <Calendar className="h-4 w-4 text-muted-foreground shrink-0" />
                    )}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Aktionen (ruhig & rollenadaptiv) */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
            {row.externalUrl ? (
              <ExternalAnchor
                href={row.externalUrl}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-primary transition-colors"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span>Beim Verband öffnen</span>
              </ExternalAnchor>
            ) : (
              <span />
            )}

            {isStaff && !row.isOwnTeam && (
              <Button variant="outline" size="sm" asChild>
                <Link
                  href={`/taktik?${scoutingParams.toString()}`}
                  onClick={onClose}
                >
                  <Crosshair className="h-3.5 w-3.5" />
                  <span>Gegner-Dossier</span>
                </Link>
              </Button>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
