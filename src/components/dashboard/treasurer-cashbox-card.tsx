"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, CheckCircle2, ChevronRight, Loader2, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { UserAvatar } from "@/components/ui/user-avatar";
import { formatGermanDate } from "@/domain/date-time";
import type { CashboxOverviewDTO } from "@/domain/schemas/community";
import { formatCentsEur } from "@/domain/services/cashbox-service";
import { getTreasurerOpenFines } from "@/domain/services/role-dashboard";
import { cn } from "@/lib/utils";

interface TreasurerCashboxCardProps {
  teamId: string;
  cashbox: CashboxOverviewDTO;
  onOptimisticPaid: (entryId: string) => void;
  onRollbackPaid: () => void;
}

export function TreasurerCashboxCard({
  teamId,
  cashbox,
  onOptimisticPaid,
  onRollbackPaid,
}: TreasurerCashboxCardProps) {
  const [payingId, setPayingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const openFines = getTreasurerOpenFines(cashbox.entries, 4);
  const { summary } = cashbox;

  async function handleMarkPaid(entryId: string) {
    if (payingId) return;
    setError(null);
    setPayingId(entryId);
    onOptimisticPaid(entryId);
    try {
      const res = await fetch(
        `/api/v1/teams/${encodeURIComponent(teamId)}/cashbox/entries/${encodeURIComponent(entryId)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status: "PAID" }),
        }
      );
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        onRollbackPaid();
        setError(
          data?.error?.message || "Zahlungsstatus konnte nicht gespeichert werden."
        );
      }
    } catch {
      onRollbackPaid();
      setError("Netzwerkfehler beim Speichern.");
    } finally {
      setPayingId(null);
    }
  }

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <Wallet className="h-4 w-4 text-primary shrink-0" />
            <span>Mannschaftskasse</span>
          </CardTitle>
          <Link
            href="/kasse?tab=cashbox"
            className="text-xs font-semibold text-primary hover:underline inline-flex items-center gap-0.5 shrink-0"
          >
            Kasse &amp; Katalog
            <ChevronRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </CardHeader>

      <CardContent className="pt-0 space-y-4">
        <div className="grid grid-cols-3 gap-2.5">
          <div className="rounded-xl border border-border bg-muted/35 p-3">
            <p className="text-[11px] font-medium text-muted-foreground truncate">
              Kassenstand
            </p>
            <p
              className={cn(
                "mt-0.5 text-base sm:text-lg font-extrabold font-mono",
                summary.balanceCents >= 0
                  ? "text-emerald-600 dark:text-emerald-400"
                  : "text-rose-600 dark:text-rose-400"
              )}
            >
              {formatCentsEur(summary.balanceCents)}
            </p>
          </div>

          <div className="rounded-xl border border-border bg-muted/35 p-3">
            <p className="text-[11px] font-medium text-muted-foreground truncate">
              Offene Strafen
            </p>
            <p
              className={cn(
                "mt-0.5 text-base sm:text-lg font-extrabold font-mono",
                summary.openFinesTotalCents > 0
                  ? "text-amber-600 dark:text-amber-400"
                  : "text-foreground"
              )}
            >
              {formatCentsEur(summary.openFinesTotalCents)}
            </p>
            <p className="text-[11px] text-muted-foreground">
              {summary.openFinesCount} offen
            </p>
          </div>

          <div className="rounded-xl border border-border bg-muted/35 p-3">
            <p className="text-[11px] font-medium text-muted-foreground truncate">
              Eingezogen
            </p>
            <p className="mt-0.5 text-base sm:text-lg font-extrabold font-mono text-foreground">
              {formatCentsEur(summary.totalPaidFinesCents)}
            </p>
          </div>
        </div>

        {openFines.length === 0 ? (
          <div className="flex items-center gap-2 rounded-xl border border-dashed border-border px-3.5 py-3 text-xs text-muted-foreground">
            <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>Alle Strafen sind bezahlt.</span>
          </div>
        ) : (
          <div className="divide-y divide-border">
            {openFines.map((entry) => {
              const isBusy = payingId === entry.id;
              return (
                <div
                  key={entry.id}
                  className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {entry.memberName && (
                      <UserAvatar
                        src={entry.memberAvatarUrl}
                        name={entry.memberName}
                        size="sm"
                        decorative
                      />
                    )}
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-foreground truncate">
                        {entry.memberName ?? "Ohne Zuordnung"} ·{" "}
                        <span className="font-mono text-amber-700 dark:text-amber-300">
                          {formatCentsEur(entry.amountCents)}
                        </span>
                      </p>
                      <p className="text-xs text-muted-foreground truncate">
                        {entry.title} · {formatGermanDate(entry.createdAt)}
                      </p>
                    </div>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={payingId !== null}
                    onClick={() => void handleMarkPaid(entry.id)}
                    className="min-h-11 sm:min-h-9 shrink-0 hover:border-emerald-500 hover:bg-emerald-50 hover:text-emerald-800 dark:hover:bg-emerald-950/40 dark:hover:text-emerald-300"
                  >
                    {isBusy ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Check className="h-3.5 w-3.5" />
                    )}
                    <span>Bezahlt</span>
                  </Button>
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
