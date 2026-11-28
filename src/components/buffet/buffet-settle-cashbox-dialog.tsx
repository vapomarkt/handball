"use client";

import { useState } from "react";
import { Loader2, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { EventBuffetDTO } from "@/domain/schemas/buffet";
import { formatCentsEur } from "@/domain/services/cashbox-service";

interface BuffetSettleCashboxDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  teamId: string;
  eventId: string;
  buffetTitle: string;
  onSettled: (buffet: EventBuffetDTO) => void;
}

function parseEuroCents(raw: string): number {
  const cleaned = raw.trim().replace("€", "").replace(",", ".");
  if (!cleaned) return 0;
  const val = Number(cleaned);
  if (!Number.isFinite(val) || val < 0) return 0;
  return Math.round(val * 100);
}

export function BuffetSettleCashboxDialog({
  open,
  onOpenChange,
  teamId,
  eventId,
  buffetTitle,
  onSettled,
}: BuffetSettleCashboxDialogProps) {
  const [revenueEuro, setRevenueEuro] = useState("");
  const [expensesEuro, setExpensesEuro] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const revenueCents = parseEuroCents(revenueEuro);
  const expensesCents = parseEuroCents(expensesEuro);
  const netCents = revenueCents - expensesCents;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (revenueCents < 50) {
      setError("Bitte gib Einnahmen von mindestens 0,50 € ein.");
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/v1/teams/${encodeURIComponent(teamId)}/events/${encodeURIComponent(eventId)}/buffet/settle-cashbox`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            revenueCents,
            expensesCents,
            notes: notes.trim() || null,
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setError(
          data?.error?.message || "Einnahmen konnten nicht gebucht werden."
        );
        return;
      }
      onSettled(data.buffet);
      onOpenChange(false);
    } catch {
      setError("Netzwerkfehler beim Buchen in die Mannschaftskasse.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Wallet className="h-4 w-4 text-primary" />
            Buffet in Mannschaftskasse buchen
          </DialogTitle>
          <DialogDescription>
            Überträgt die Verkaufserlöse aus „{buffetTitle}“ direkt als
            bezahlte Einzahlung (und optional Auslagen als Ausgabe) in die
            Mannschaftskasse.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="settle-rev">Einnahmen (€) *</Label>
              <Input
                id="settle-rev"
                required
                placeholder="z. B. 142,50"
                value={revenueEuro}
                onChange={(e) => setRevenueEuro(e.target.value)}
                className="font-mono"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="settle-exp">Auslagen / Einkauf (€)</Label>
              <Input
                id="settle-exp"
                placeholder="z. B. 24,00"
                value={expensesEuro}
                onChange={(e) => setExpensesEuro(e.target.value)}
                className="font-mono"
              />
            </div>
          </div>

          {revenueCents > 0 && (
            <div className="rounded-xl border border-border bg-muted/30 px-3.5 py-2.5 flex items-center justify-between text-sm">
              <span className="text-muted-foreground">Reingewinn für Kasse</span>
              <strong className="font-mono text-emerald-700 dark:text-emerald-400">
                {netCents >= 0 ? "+" : ""}
                {formatCentsEur(netCents)}
              </strong>
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="settle-notes">Notiz (optional)</Label>
            <Input
              id="settle-notes"
              placeholder="z. B. Kasse nach Spiel gezählt, Beleg Einkauf Getränke"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>

          {error && (
            <p role="alert" className="text-xs text-destructive">
              {error}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Abbrechen
            </Button>
            <Button type="submit" disabled={saving}>
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              In Kasse buchen
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
