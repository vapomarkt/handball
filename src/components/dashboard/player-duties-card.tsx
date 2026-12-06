"use client";

import Link from "next/link";
import {
  ArrowLeftRight,
  ChevronRight,
  ClipboardList,
  Clock,
  Shirt,
  Sparkles,
  UtensilsCrossed,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { formatGermanDateTime } from "@/domain/date-time";
import type { PersonalBuffetContributionDTO } from "@/domain/schemas/buffet";
import {
  DUTY_CATEGORY_LABELS,
  type MemberWorkHoursDTO,
} from "@/domain/schemas/duty";
import { formatBuffetQuantity } from "@/domain/services/buffet-presets";
import {
  getDutyUrgencyLabel,
  type PersonalDutyItem,
} from "@/domain/services/player-dashboard";

interface PlayerDutiesCardProps {
  duties: PersonalDutyItem[];
  buffetContributions?: PersonalBuffetContributionDTO[];
  myWorkHours?: MemberWorkHoursDTO | null;
  teamSwapRequestsCount?: number;
  nowMs?: number;
}

function formatDutyDate(iso: string) {
  return formatGermanDateTime(iso, { includeWeekday: true, includeUhr: true });
}

export function PlayerDutiesCard({
  duties,
  buffetContributions = [],
  myWorkHours = null,
  teamSwapRequestsCount = 0,
  nowMs,
}: PlayerDutiesCardProps) {
  const hasPersonalItems = duties.length > 0 || buffetContributions.length > 0;
  const hasSwapRequests = teamSwapRequestsCount > 0;

  if (!hasPersonalItems && !hasSwapRequests) {
    return null;
  }

  const visibleDuties = duties.slice(0, 4);
  const visibleBuffet = buffetContributions.slice(0, 4);

  const showCompactWorkHours = Boolean(
    myWorkHours &&
      (myWorkHours.completedHours > 0 ||
        myWorkHours.plannedHours > 0 ||
        duties.length > 0)
  );

  const cardTitle =
    visibleDuties.length > 0 && visibleBuffet.length > 0
      ? "Deine Dienste & Mitbring-Zusagen"
      : visibleBuffet.length > 0
        ? "Deine Buffet-Zusagen"
        : visibleDuties.length > 0
          ? "Deine anstehenden Dienste"
          : "Dienste im Team";

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2 text-base">
            {visibleDuties.length === 0 && visibleBuffet.length > 0 ? (
              <UtensilsCrossed className="h-4 w-4 text-primary shrink-0" />
            ) : (
              <ClipboardList className="h-4 w-4 text-primary shrink-0" />
            )}
            <span>{cardTitle}</span>
          </CardTitle>
          <Link
            href={
              visibleDuties.length === 0 && visibleBuffet.length > 0
                ? "/dienste?tab=buffet"
                : "/dienste"
            }
            className="text-xs font-semibold text-primary hover:underline inline-flex items-center gap-0.5 shrink-0"
          >
            {visibleDuties.length === 0 && visibleBuffet.length > 0
              ? "Alle Buffets"
              : "Alle Dienste"}
            <ChevronRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </CardHeader>

      <CardContent className="pt-0 space-y-3">
        {hasPersonalItems && (
          <div className="divide-y divide-border">
            {visibleDuties.map(
              ({ duty, assignment, isLaundry, isSwapRequested }) => {
                const urgency = getDutyUrgencyLabel(duty.startAt, nowMs);
                return (
                  <div
                    key={assignment.id}
                    className="py-2.5 first:pt-0 last:pb-0 space-y-1.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-muted text-primary">
                          {isLaundry ? (
                            <Shirt className="h-4 w-4" />
                          ) : (
                            <ClipboardList className="h-4 w-4" />
                          )}
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-foreground truncate">
                            {duty.title}
                            {isLaundry && duty.jerseySet
                              ? ` · ${duty.jerseySet.name} (${duty.jerseySet.colors})`
                              : ""}
                          </p>
                          <p className="text-xs text-muted-foreground flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            {urgency && (
                              <span className="font-bold text-primary">
                                {urgency}
                              </span>
                            )}
                            {duty.startAt && (
                              <span className="inline-flex items-center gap-1 font-medium text-foreground/85">
                                <Clock className="h-3 w-3 shrink-0" />
                                {formatDutyDate(duty.startAt)}
                              </span>
                            )}
                            <span>{DUTY_CATEGORY_LABELS[duty.category]}</span>
                            {duty.hoursCredit > 0 && (
                              <span>· {duty.hoursCredit} h</span>
                            )}
                          </p>
                        </div>
                      </div>

                      {isSwapRequested && (
                        <Badge
                          variant="outline"
                          className="shrink-0 border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300"
                        >
                          Tausch gesucht
                        </Badge>
                      )}
                    </div>

                    {isLaundry && duty.jerseySet?.careInstructions && (
                      <p className="ml-10.5 rounded-lg bg-sky-50/80 dark:bg-sky-950/35 border border-sky-200/80 dark:border-sky-800/80 px-2.5 py-1.5 text-xs text-sky-950 dark:text-sky-100 flex items-start gap-1.5 whitespace-pre-line">
                        <Sparkles className="h-3.5 w-3.5 shrink-0 mt-0.5 text-sky-600 dark:text-sky-300" />
                        <span>{duty.jerseySet.careInstructions}</span>
                      </p>
                    )}
                  </div>
                );
              }
            )}

            {visibleBuffet.map((c) => {
              const urgency = getDutyUrgencyLabel(c.eventStartAt, nowMs);
              return (
                <Link
                  key={c.contributionId}
                  href={`/termine?eventId=${encodeURIComponent(c.eventId)}`}
                  className="group flex items-start justify-between gap-2 py-2.5 first:pt-0 last:pb-0"
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-muted text-primary">
                      <UtensilsCrossed className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-foreground truncate transition-colors group-hover:text-primary">
                        Du bringst mit:{" "}
                        {formatBuffetQuantity(c.quantity, c.unit)} {c.itemTitle}
                        {c.note ? ` (${c.note})` : ""}
                      </p>
                      <p className="text-xs text-muted-foreground flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        {urgency && (
                          <span className="font-bold text-primary">
                            {urgency}
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1 font-medium text-foreground/85">
                          <Clock className="h-3 w-3 shrink-0" />
                          {formatDutyDate(c.eventStartAt)}
                        </span>
                        <span className="truncate">{c.eventTitle}</span>
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="mt-1.5 h-4 w-4 text-muted-foreground shrink-0 transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
                </Link>
              );
            })}
          </div>
        )}

        {hasSwapRequests && (
          <Link
            href="/dienste"
            className="group flex items-center justify-between gap-2 rounded-lg border border-amber-300/70 bg-amber-50/70 px-3 py-2 text-xs transition-colors hover:border-amber-400 dark:border-amber-800/70 dark:bg-amber-950/30"
          >
            <span className="inline-flex items-center gap-2 font-medium text-amber-950 dark:text-amber-100 min-w-0">
              <ArrowLeftRight className="h-3.5 w-3.5 text-amber-700 dark:text-amber-300 shrink-0" />
              <span className="truncate">
                {teamSwapRequestsCount === 1
                  ? "1 Tauschgesuch im Team · Kannst du einspringen?"
                  : `${teamSwapRequestsCount} Tauschgesuche im Team · Kannst du einspringen?`}
              </span>
            </span>
            <ChevronRight className="h-3.5 w-3.5 text-amber-800 dark:text-amber-300 shrink-0 transition-transform group-hover:translate-x-0.5" />
          </Link>
        )}

        {showCompactWorkHours && myWorkHours && (
          <Link
            href="/dienste?tab=hours"
            className="group flex items-center justify-between gap-2 border-t border-border pt-2.5 text-xs text-muted-foreground hover:text-foreground transition-colors"
          >
            <span className="truncate">
              Arbeitsstunden:{" "}
              <strong className="font-semibold text-foreground">
                {myWorkHours.completedHours} h
              </strong>{" "}
              / {myWorkHours.targetHours} h
              {myWorkHours.plannedHours > 0
                ? ` (+${myWorkHours.plannedHours} h geplant)`
                : ""}
            </span>
            <span className="inline-flex items-center gap-0.5 font-semibold text-primary shrink-0">
              Konto
              <ChevronRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
            </span>
          </Link>
        )}
      </CardContent>
    </Card>
  );
}
