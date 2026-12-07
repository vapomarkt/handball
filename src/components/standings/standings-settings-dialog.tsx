"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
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
import { Switch } from "@/components/ui/switch";
import type {
  StandingsZoneConfig,
  TeamStandingsOverviewDTO,
} from "@/domain/schemas/standings";

interface StandingsSettingsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  standings: TeamStandingsOverviewDTO;
  onSaved: (updated: TeamStandingsOverviewDTO) => void;
}

function parseRankList(raw: string): number[] {
  const nums = raw
    .split(/[,\s;]+/)
    .map((part) => Number.parseInt(part.trim(), 10))
    .filter((n) => Number.isFinite(n) && n >= 1 && n <= 30);
  return Array.from(new Set(nums)).sort((a, b) => a - b);
}

function formatRankList(ranks: readonly number[] | undefined): string {
  return ranks && ranks.length > 0 ? ranks.join(", ") : "";
}

export function StandingsSettingsDialog({
  open,
  onOpenChange,
  standings,
  onSaved,
}: StandingsSettingsDialogProps) {
  const [showStandings, setShowStandings] = useState(standings.showStandings);
  const [autoCompetitionSync, setAutoCompetitionSync] = useState(
    standings.autoCompetitionSync ?? true
  );
  const [promotionText, setPromotionText] = useState(() =>
    formatRankList(standings.zoneConfig?.promotionRanks)
  );
  const [playoffText, setPlayoffText] = useState(() =>
    formatRankList(standings.zoneConfig?.relegationPlayoffRanks)
  );
  const [relegationText, setRelegationText] = useState(() =>
    formatRankList(standings.zoneConfig?.relegationRanks)
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSave() {
    setSaving(true);
    setError(null);
    try {
      const promotionRanks = parseRankList(promotionText);
      const relegationPlayoffRanks = parseRankList(playoffText);
      const relegationRanks = parseRankList(relegationText);

      const hasAnyZone =
        promotionRanks.length > 0 ||
        relegationPlayoffRanks.length > 0 ||
        relegationRanks.length > 0;

      const zoneConfig: StandingsZoneConfig | null = hasAnyZone
        ? { promotionRanks, relegationPlayoffRanks, relegationRanks }
        : null;

      const res = await fetch(
        `/api/v1/teams/${encodeURIComponent(standings.teamId)}/standings/settings`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            showStandings,
            autoCompetitionSync,
            zoneConfig,
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        throw new Error(
          data.error?.message ?? "Einstellungen konnten nicht gespeichert werden."
        );
      }
      onSaved(data.standings);
      onOpenChange(false);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Einstellungen konnten nicht gespeichert werden."
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Tabellen-Einstellungen</DialogTitle>
          <DialogDescription>
            Steuere die Sichtbarkeit für Spieler &amp; Eltern sowie optionale
            Auf- und Abstiegszonen.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-1">
          <div className="flex items-start justify-between gap-3 rounded-xl border border-border p-3">
            <div className="space-y-0.5">
              <Label htmlFor="show-standings-switch" className="text-sm font-semibold">
                Tabelle für Spieler &amp; Eltern anzeigen
              </Label>
              <p className="text-xs text-muted-foreground">
                Bei jüngeren Jahrgängen (z. B. E-Jugend / Kinderhandball) kannst
                du die Tabelle hier bewusst ausblenden.
              </p>
            </div>
            <Switch
              id="show-standings-switch"
              checked={showStandings}
              onCheckedChange={setShowStandings}
            />
          </div>

          <div className="flex items-start justify-between gap-3 rounded-xl border border-border p-3">
            <div className="space-y-0.5">
              <Label htmlFor="auto-phase-switch" className="text-sm font-semibold">
                Neue Saisonphasen &amp; Pokal automatisch erkennen
              </Label>
              <p className="text-xs text-muted-foreground">
                Erkennt z. B. den Übergang von Vorrunde zu Rückrunde sowie
                Pokalrunden automatisch und informiert Trainer per Push.
              </p>
            </div>
            <Switch
              id="auto-phase-switch"
              checked={autoCompetitionSync}
              onCheckedChange={setAutoCompetitionSync}
            />
          </div>

          <div className="space-y-3 rounded-xl border border-border p-3">
            <div>
              <p className="text-sm font-semibold text-foreground">
                Optionale Zonen-Markierungen
              </p>
              <p className="text-xs text-muted-foreground">
                Da viele Verbände mit gleitenden Abstiegsregeln arbeiten, werden
                Zonen nur angezeigt, wenn du hier Plätze hinterlegst (z. B.
                &bdquo;1&ldquo; oder &bdquo;11, 12&ldquo;). Leer lassen für neutrale
                Darstellung.
              </p>
            </div>

            <div className="grid gap-2.5">
              <div className="space-y-1">
                <Label htmlFor="zone-promotion" className="text-xs">
                  Aufstiegsplätze (Grün)
                </Label>
                <Input
                  id="zone-promotion"
                  value={promotionText}
                  onChange={(e) => setPromotionText(e.target.value)}
                  placeholder="z. B. 1"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="zone-playoff" className="text-xs">
                  Relegationsplätze (Gelb)
                </Label>
                <Input
                  id="zone-playoff"
                  value={playoffText}
                  onChange={(e) => setPlayoffText(e.target.value)}
                  placeholder="z. B. 2, 10"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="zone-relegation" className="text-xs">
                  Abstiegsplätze (Rot)
                </Label>
                <Input
                  id="zone-relegation"
                  value={relegationText}
                  onChange={(e) => setRelegationText(e.target.value)}
                  placeholder="z. B. 11, 12"
                />
              </div>
            </div>
          </div>

          {error && (
            <p className="text-xs font-medium text-destructive">{error}</p>
          )}
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={saving}
          >
            Abbrechen
          </Button>
          <Button type="button" onClick={() => void handleSave()} disabled={saving}>
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>Speichern</span>
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
