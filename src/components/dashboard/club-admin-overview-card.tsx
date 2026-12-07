"use client";

import Link from "next/link";
import {
  AlertTriangle,
  Building2,
  Calendar,
  ChevronRight,
  ClipboardList,
  Image as ImageIcon,
  Trophy,
} from "lucide-react";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { formatGermanDate } from "@/domain/date-time";
import type { ClubStandingsOverviewDTO } from "@/domain/schemas/standings";
import type { ClubAdminSummary } from "@/domain/services/role-dashboard";
import { cn } from "@/lib/utils";

interface ClubAdminOverviewCardProps {
  clubName: string;
  summary: ClubAdminSummary;
  clubStandings?: ClubStandingsOverviewDTO | null;
}

export function ClubAdminOverviewCard({
  clubName,
  summary,
  clubStandings = null,
}: ClubAdminOverviewCardProps) {
  const standingsAttentionText = clubStandings
    ? clubStandings.syncErrorCount > 0
      ? `Liga-Sync bei ${clubStandings.syncErrorCount} ${
          clubStandings.syncErrorCount === 1 ? "Mannschaft" : "Mannschaften"
        } prüfen`
      : clubStandings.withoutLeagueLinkCount > 0
        ? `${clubStandings.withoutLeagueLinkCount} ${
            clubStandings.withoutLeagueLinkCount === 1
              ? "Mannschaft"
              : "Mannschaften"
          } ohne Liga-Verknüpfung`
        : null
    : null;

  const hasActionHints =
    summary.missingClubLogo ||
    (summary.nextMatchday != null && summary.nextMatchday.openSlots > 0) ||
    Boolean(standingsAttentionText);

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2 text-base min-w-0">
            <Building2 className="h-4 w-4 text-primary shrink-0" />
            <span className="truncate">Vereins-Überblick · {clubName}</span>
          </CardTitle>
          <Link
            href="/verwaltung"
            className="text-xs font-semibold text-primary hover:underline inline-flex items-center gap-0.5 shrink-0"
          >
            Verwaltung
            <ChevronRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </CardHeader>

      <CardContent className="pt-0 space-y-3">
        <div className="grid grid-cols-3 gap-2.5">
          <Link
            href="/verwaltung?tab=teams"
            className="rounded-xl border border-border bg-muted/35 p-3 transition-colors hover:border-primary/40"
          >
            <p className="text-[11px] font-medium text-muted-foreground truncate">
              Mannschaften
            </p>
            <p className="mt-0.5 text-lg sm:text-xl font-extrabold text-foreground">
              {summary.clubTeamsCount}
            </p>
            <p className="text-[11px] text-muted-foreground truncate">
              {clubStandings && clubStandings.withStandingsCount > 0
                ? `${clubStandings.withStandingsCount} mit Tabelle`
                : "im Verein aktiv"}
            </p>
          </Link>

          <Link
            href="/dienste"
            className="rounded-xl border border-border bg-muted/35 p-3 transition-colors hover:border-primary/40"
          >
            <p className="text-[11px] font-medium text-muted-foreground truncate">
              Offene Dienste
            </p>
            <p
              className={cn(
                "mt-0.5 text-lg sm:text-xl font-extrabold",
                summary.openClubDutySlots > 0
                  ? "text-amber-600 dark:text-amber-400"
                  : "text-emerald-600 dark:text-emerald-400"
              )}
            >
              {summary.openClubDutySlots}
            </p>
            <p className="text-[11px] text-muted-foreground truncate">
              {summary.swapRequestCount > 0
                ? `${summary.swapRequestCount} Tausch`
                : "vereinsweit"}
            </p>
          </Link>

          <Link
            href="/dienste"
            className="rounded-xl border border-border bg-muted/35 p-3 transition-colors hover:border-primary/40"
          >
            <p className="text-[11px] font-medium text-muted-foreground truncate">
              Heimspieltag
            </p>
            <p className="mt-0.5 text-sm sm:text-base font-extrabold text-foreground truncate">
              {summary.nextMatchday
                ? formatGermanDate(summary.nextMatchday.matchday.date)
                : "–"}
            </p>
            <p className="text-[11px] text-muted-foreground truncate">
              {summary.nextMatchday
                ? summary.nextMatchday.totalSlots > 0
                  ? `${summary.nextMatchday.assignedSlots}/${summary.nextMatchday.totalSlots} besetzt`
                  : summary.nextMatchday.matchday.title
                : "Noch keiner"}
            </p>
          </Link>
        </div>

        {hasActionHints && (
          <div className="divide-y divide-border rounded-xl border border-border px-3">
            {summary.nextMatchday && summary.nextMatchday.openSlots > 0 && (
              <Link
                href="/dienste"
                className="group flex items-center justify-between gap-2 py-2.5 text-xs"
              >
                <span className="inline-flex items-center gap-2 min-w-0 font-medium text-foreground group-hover:text-primary transition-colors">
                  <ClipboardList className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                  <span className="truncate">
                    {summary.nextMatchday.matchday.title}: noch{" "}
                    {summary.nextMatchday.openSlots}{" "}
                    {summary.nextMatchday.openSlots === 1
                      ? "Dienstplatz offen"
                      : "Dienstplätze offen"}
                  </span>
                </span>
                <ChevronRight className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
              </Link>
            )}

            {standingsAttentionText && (
              <Link
                href="/verwaltung?tab=teams"
                className="group flex items-center justify-between gap-2 py-2.5 text-xs"
              >
                <span className="inline-flex items-center gap-2 min-w-0 font-medium text-foreground group-hover:text-primary transition-colors">
                  <AlertTriangle className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                  <span className="truncate">{standingsAttentionText}</span>
                </span>
                <ChevronRight className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
              </Link>
            )}

            {summary.missingClubLogo && (
              <Link
                href="/verwaltung"
                className="group flex items-center justify-between gap-2 py-2.5 text-xs"
              >
                <span className="inline-flex items-center gap-2 min-w-0 font-medium text-foreground group-hover:text-primary transition-colors">
                  <ImageIcon className="h-3.5 w-3.5 text-primary shrink-0" />
                  <span className="truncate">
                    Vereinslogo hinterlegen (erscheint in Header &amp; Einladungen)
                  </span>
                </span>
                <ChevronRight className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
              </Link>
            )}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
          {!hasActionHints && summary.nextMatchday ? (
            <p className="flex items-center gap-1.5 min-w-0">
              <Calendar className="h-3.5 w-3.5 text-primary shrink-0" />
              <span className="truncate">
                Nächster Heimspieltag:{" "}
                <strong className="font-semibold text-foreground">
                  {summary.nextMatchday.matchday.title}
                </strong>{" "}
                ({formatGermanDate(summary.nextMatchday.matchday.date)})
              </span>
            </p>
          ) : (
            <span />
          )}

          {clubStandings && clubStandings.withStandingsCount > 0 && (
            <Link
              href="/verwaltung?tab=teams"
              className="inline-flex items-center gap-1 font-semibold text-primary hover:underline shrink-0"
            >
              <Trophy className="h-3.5 w-3.5" />
              <span>Tabellenstand aller Mannschaften</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </Link>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
