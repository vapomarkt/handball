"use client";

import Link from "next/link";
import {
  Activity,
  CalendarClock,
  ChevronRight,
  Clock,
  RefreshCw,
  ShieldAlert,
  Users,
} from "lucide-react";
import {
  EventTypeBadge,
  MatchLocationBadge,
} from "@/components/events/match-badges";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { UserAvatar } from "@/components/ui/user-avatar";
import { formatGermanDate, formatGermanDateTime } from "@/domain/date-time";
import type { LeagueSyncChangeLogDTO } from "@/domain/schemas/league";
import { formatMemberAvailabilityDetails } from "@/domain/services/availability-helpers";
import type {
  StaffEventReadinessItem,
  UnavailablePlayerItem,
} from "@/domain/services/role-dashboard";
import { cn } from "@/lib/utils";

interface StaffReadinessCardProps {
  items: StaffEventReadinessItem[];
  totalPlayers: number;
  unavailablePlayers: UnavailablePlayerItem[];
  recentLeagueChanges: LeagueSyncChangeLogDTO[];
}

export function StaffReadinessCard({
  items,
  totalPlayers,
  unavailablePlayers,
  recentLeagueChanges,
}: StaffReadinessCardProps) {
  if (
    items.length === 0 &&
    unavailablePlayers.length === 0 &&
    recentLeagueChanges.length === 0
  ) {
    return null;
  }

  return (
    <div className="space-y-4">
      {items.length > 0 && (
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2 text-base">
                <CalendarClock className="h-4 w-4 text-primary shrink-0" />
                <span>Kader-Vorschau · Nächste Termine</span>
              </CardTitle>
              <Link
                href="/termine"
                className="text-xs font-semibold text-primary hover:underline inline-flex items-center gap-0.5 shrink-0"
              >
                Alle Termine
                <ChevronRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </CardHeader>

          <CardContent className="pt-0 divide-y divide-border">
            {items.map((item) => {
              const { event } = item;
              const heading =
                event.type === "MATCH" && event.matchDetails
                  ? event.matchDetails.opponentName
                  : event.title;
              return (
                <Link
                  key={event.id}
                  href={`/termine?eventId=${encodeURIComponent(event.id)}`}
                  className="group flex flex-col gap-1.5 py-2.5 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-sm font-semibold text-foreground group-hover:text-primary transition-colors truncate">
                        {heading}
                      </span>
                      {event.matchDetails ? (
                        <MatchLocationBadge
                          isHome={event.matchDetails.isHome}
                          labelMode="short"
                        />
                      ) : (
                        <EventTypeBadge type={event.type} />
                      )}
                      {item.needsNomination && (
                        <Badge
                          variant="outline"
                          className="border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300"
                        >
                          Kader offen
                        </Badge>
                      )}
                      {!item.needsNomination && item.nominatedCount > 0 && (
                        <Badge
                          variant="outline"
                          className="border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
                        >
                          {item.nominatedCount} nominiert
                        </Badge>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground flex items-center gap-1.5">
                      <Clock className="h-3 w-3 text-primary shrink-0" />
                      <span>
                        {formatGermanDateTime(event.startAt, {
                          includeWeekday: true,
                          includeUhr: true,
                        })}
                      </span>
                    </p>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                    <div className="text-xs text-right">
                      <span
                        className={cn(
                          "font-semibold",
                          item.isLowAttendance
                            ? "text-amber-700 dark:text-amber-300"
                            : "text-emerald-700 dark:text-emerald-400"
                        )}
                      >
                        <Users className="inline h-3 w-3 mr-1 -mt-0.5" />
                        {item.accepted}/{totalPlayers} zugesagt
                      </span>
                      <span className="text-muted-foreground">
                        {" "}
                        · {item.pending} offen
                      </span>
                    </div>
                    <ChevronRight
                      className="h-4 w-4 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary shrink-0"
                      aria-hidden="true"
                    />
                  </div>
                </Link>
              );
            })}
          </CardContent>
        </Card>
      )}

      {(unavailablePlayers.length > 0 || recentLeagueChanges.length > 0) && (
        <div
          className={cn(
            "grid grid-cols-1 gap-4",
            unavailablePlayers.length > 0 &&
              recentLeagueChanges.length > 0 &&
              "md:grid-cols-2"
          )}
        >
          {unavailablePlayers.length > 0 && (
            <Card>
              <CardHeader className="pb-2.5">
                <div className="flex items-center justify-between gap-2">
                  <CardTitle className="flex items-center gap-2 text-sm">
                    <Activity className="h-4 w-4 text-rose-600 dark:text-rose-400 shrink-0" />
                    <span>Aktuelle Ausfälle ({unavailablePlayers.length})</span>
                  </CardTitle>
                  <Link
                    href="/team"
                    className="text-xs font-semibold text-primary hover:underline inline-flex items-center gap-0.5"
                  >
                    Kader
                    <ChevronRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </CardHeader>
              <CardContent className="pt-0 divide-y divide-border">
                {unavailablePlayers.slice(0, 8).map((p) => {
                  const summary = formatMemberAvailabilityDetails({
                    availabilityStatus: p.status,
                    injuryBodyArea: p.injuryBodyArea,
                    injuryCapability: p.injuryCapability,
                    medicalSportsBan: p.medicalSportsBan,
                    unavailableUntil: p.unavailableUntil,
                    injuryNote: p.injuryNote,
                  });
                  const metaLine =
                    summary.summaryParts.length > 0
                      ? summary.summaryParts.join(" · ")
                      : p.injuryNote?.trim() || null;

                  return (
                    <Link
                      key={p.memberId}
                      href={`/team?memberId=${encodeURIComponent(p.memberId)}`}
                      className="group flex items-center justify-between gap-2.5 py-2 first:pt-0 last:pb-0"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <UserAvatar
                          src={p.avatarUrl}
                          name={p.name}
                          size="xs"
                          decorative
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="text-xs sm:text-sm font-semibold text-foreground group-hover:text-primary transition-colors truncate">
                              {p.jerseyNumber ? `#${p.jerseyNumber} ` : ""}
                              {p.name}
                            </span>
                            {p.medicalSportsBan ? (
                              <Badge
                                variant="injured"
                                className="gap-1 shrink-0"
                              >
                                <ShieldAlert className="h-3 w-3" />
                                Sportverbot
                              </Badge>
                            ) : (
                              <Badge
                                variant={
                                  p.status === "INJURED"
                                    ? "injured"
                                    : "unavailable"
                                }
                                className="shrink-0"
                              >
                                {p.status === "INJURED"
                                  ? "Verletzt"
                                  : "Abwesend"}
                              </Badge>
                            )}
                          </div>
                          {metaLine && (
                            <p
                              className={cn(
                                "text-[11px] truncate mt-0.5",
                                p.isExpired
                                  ? "text-amber-700 dark:text-amber-300 font-medium"
                                  : "text-muted-foreground"
                              )}
                            >
                              {metaLine}
                            </p>
                          )}
                        </div>
                      </div>
                      <ChevronRight
                        className="h-3.5 w-3.5 text-muted-foreground group-hover:text-primary shrink-0"
                        aria-hidden="true"
                      />
                    </Link>
                  );
                })}
                {unavailablePlayers.length > 8 && (
                  <p className="pt-2 text-xs text-muted-foreground">
                    +{unavailablePlayers.length - 8} weitere im Kader
                  </p>
                )}
              </CardContent>
            </Card>
          )}

          {recentLeagueChanges.length > 0 && (
            <Card>
              <CardHeader className="pb-2.5">
                <div className="flex items-center justify-between gap-2">
                  <CardTitle className="flex items-center gap-2 text-sm">
                    <RefreshCw className="h-4 w-4 text-primary shrink-0" />
                    <span>Spielplan-Änderungen (7 Tage)</span>
                  </CardTitle>
                  <Link
                    href="/termine"
                    className="text-xs font-semibold text-primary hover:underline inline-flex items-center gap-0.5"
                  >
                    Termine
                    <ChevronRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </CardHeader>
              <CardContent className="pt-0 space-y-2">
                {recentLeagueChanges.map((log) => (
                  <div key={log.id} className="text-xs space-y-0.5">
                    <p className="font-medium text-foreground line-clamp-2">
                      {log.summary}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      Erkannt am {formatGermanDate(log.detectedAt)}
                    </p>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}
        </div>
      )}
    </div>
  );
}
