"use client";

import { useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  ChevronRight,
  Clock,
  HandHelping,
  Loader2,
  Plus,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { formatGermanDateTime } from "@/domain/date-time";
import {
  DUTY_CATEGORY_LABELS,
  type MemberWorkHoursDTO,
  type WorkDutyDTO,
} from "@/domain/schemas/duty";

interface HelperDutiesHubCardProps {
  clubId: string;
  memberId: string | null;
  openDuties: WorkDutyDTO[];
  myWorkHours: MemberWorkHoursDTO | null;
  onClaimed: () => Promise<void> | void;
}

export function HelperDutiesHubCard({
  clubId,
  memberId,
  openDuties,
  myWorkHours,
  onClaimed,
}: HelperDutiesHubCardProps) {
  const [claimingId, setClaimingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (openDuties.length === 0 && !myWorkHours) {
    return null;
  }

  async function handleClaim(dutyId: string) {
    if (!memberId || claimingId) return;
    setError(null);
    setClaimingId(dutyId);
    try {
      const res = await fetch(
        `/api/v1/clubs/${encodeURIComponent(clubId)}/duties/${encodeURIComponent(dutyId)}/claim`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ memberId }),
        }
      );
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        setError(
          data?.error?.message || "Dienst konnte nicht übernommen werden."
        );
        return;
      }
      await onClaimed();
    } catch {
      setError("Netzwerkfehler beim Übernehmen des Dienstes.");
    } finally {
      setClaimingId(null);
    }
  }

  const totalHoursWithPlanned = myWorkHours
    ? myWorkHours.completedHours + myWorkHours.plannedHours
    : 0;
  const progressPct =
    myWorkHours && myWorkHours.targetHours > 0
      ? Math.min(
          100,
          Math.round((totalHoursWithPlanned / myWorkHours.targetHours) * 100)
        )
      : 0;

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <HandHelping className="h-4 w-4 text-primary shrink-0" />
            <span>Offene Vereinsdienste &amp; Stundenkonto</span>
          </CardTitle>
          <Link
            href="/dienste"
            className="text-xs font-semibold text-primary hover:underline inline-flex items-center gap-0.5 shrink-0"
          >
            Alle Dienste
            <ChevronRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </CardHeader>

      <CardContent className="pt-0 space-y-4">
        {myWorkHours && (
          <div className="rounded-xl border border-border bg-muted/35 p-3 space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-foreground">
                Mein Arbeitsstunden-Konto
              </span>
              <span className="font-mono text-muted-foreground">
                <strong className="text-foreground">
                  {myWorkHours.completedHours} h
                </strong>{" "}
                geleistet
                {myWorkHours.plannedHours > 0
                  ? ` (+${myWorkHours.plannedHours} h geplant)`
                  : ""}{" "}
                / {myWorkHours.targetHours} h
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-emerald-600 transition-all"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <p className="text-[11px] text-muted-foreground">
              {myWorkHours.remainingHours > 0
                ? `Noch ${myWorkHours.remainingHours} h bis zum Saisonziel`
                : "Saisonziel erreicht – danke für deinen Einsatz!"}
            </p>
          </div>
        )}

        {openDuties.length === 0 ? (
          <div className="flex items-center gap-2 rounded-xl border border-dashed border-border px-3.5 py-3 text-xs text-muted-foreground">
            <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>Aktuell sind alle anstehenden Vereinsdienste besetzt.</span>
          </div>
        ) : (
          <div className="divide-y divide-border">
            {openDuties.map((duty) => {
              const isBusy = claimingId === duty.id;
              return (
                <div
                  key={duty.id}
                  className="py-2.5 first:pt-0 last:pb-0 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="text-sm font-semibold text-foreground truncate">
                        {duty.title}
                      </p>
                      <Badge variant="outline">
                        {duty.openSlots}{" "}
                        {duty.openSlots === 1 ? "Platz frei" : "Plätze frei"}
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      {duty.startAt && (
                        <span className="inline-flex items-center gap-1 font-medium text-foreground/85">
                          <Clock className="h-3 w-3 shrink-0" />
                          {formatGermanDateTime(duty.startAt, {
                            includeWeekday: true,
                            includeUhr: true,
                          })}
                        </span>
                      )}
                      <span>{DUTY_CATEGORY_LABELS[duty.category]}</span>
                      {duty.hoursCredit > 0 && <span>· {duty.hoursCredit} h</span>}
                    </p>
                  </div>

                  {memberId && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={claimingId !== null}
                      onClick={() => void handleClaim(duty.id)}
                      className="min-h-11 sm:min-h-9 shrink-0"
                    >
                      {isBusy ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Plus className="h-3.5 w-3.5" />
                      )}
                      <span>Übernehmen</span>
                    </Button>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {error && (
          <p role="alert" className="text-xs text-red-600 dark:text-red-400">
            {error}
          </p>
        )}
      </CardContent>
    </Card>
  );
}
