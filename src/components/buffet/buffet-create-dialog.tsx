"use client";

import { useState } from "react";
import { Loader2, UtensilsCrossed } from "lucide-react";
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
import { SelectNative } from "@/components/ui/select-native";
import { formatGermanDateTime } from "@/domain/date-time";
import type { BuffetTemplateDTO, EventBuffetDTO } from "@/domain/schemas/buffet";
import type { EventDTO } from "@/domain/schemas/event";

interface BuffetCreateDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  teamId: string;
  eligibleEvents: EventDTO[];
  templates: BuffetTemplateDTO[];
  initialEventId?: string;
  onCreated: (buffet: EventBuffetDTO) => void;
}

export function BuffetCreateDialog({
  open,
  onOpenChange,
  teamId,
  eligibleEvents,
  templates,
  initialEventId,
  onCreated,
}: BuffetCreateDialogProps) {
  const defaultTemplate =
    templates.find((t) => t.isDefault) ?? templates[0] ?? null;

  const [eventId, setEventId] = useState(
    initialEventId ?? eligibleEvents[0]?.id ?? ""
  );
  const [sourceMode, setSourceMode] = useState<string>(
    defaultTemplate ? `tpl:${defaultTemplate.id}` : "starter"
  );
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!eventId) {
      setError("Bitte wähle einen Termin aus.");
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const payload: Record<string, unknown> = {
        notes: notes.trim() || null,
        allowExtraItems: true,
      };
      if (sourceMode.startsWith("tpl:")) {
        payload.templateId = sourceMode.slice(4);
      } else if (sourceMode === "starter") {
        payload.useStarterPreset = true;
      }

      const res = await fetch(
        `/api/v1/teams/${encodeURIComponent(teamId)}/events/${encodeURIComponent(eventId)}/buffet`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error?.message || "Buffet konnte nicht angelegt werden.");
        return;
      }
      onCreated(data.buffet);
      onOpenChange(false);
    } catch {
      setError("Netzwerkfehler beim Anlegen des Buffets.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <UtensilsCrossed className="h-4 w-4 text-primary" />
            Heimspiel-Buffet anlegen
          </DialogTitle>
          <DialogDescription>
            Wähle den Termin und eine Vorlage. Danach können sich Eltern,
            Spieler und Helfer sofort eintragen.
          </DialogDescription>
        </DialogHeader>

        {eligibleEvents.length === 0 ? (
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Alle anstehenden Heimspiele und Turniere haben bereits ein Buffet
              – oder es ist noch kein Heimspiel im Spielplan angelegt.
            </p>
            <div className="flex justify-end">
              <Button variant="outline" onClick={() => onOpenChange(false)}>
                Schließen
              </Button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="bc-event">Termin *</Label>
              <SelectNative
                id="bc-event"
                value={eventId}
                onChange={(e) => setEventId(e.target.value)}
              >
                {eligibleEvents.map((ev) => (
                  <option key={ev.id} value={ev.id}>
                    {formatGermanDateTime(ev.startAt, {
                      includeWeekday: true,
                    })}{" "}
                    · {ev.title}
                  </option>
                ))}
              </SelectNative>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="bc-source">Start-Positionen</Label>
              <SelectNative
                id="bc-source"
                value={sourceMode}
                onChange={(e) => setSourceMode(e.target.value)}
              >
                {templates.map((tpl) => (
                  <option key={tpl.id} value={`tpl:${tpl.id}`}>
                    Vorlage: {tpl.name} ({tpl.items.length} Pos.)
                    {tpl.isDefault ? " · Standard" : ""}
                  </option>
                ))}
                <option value="starter">
                  Handball-Starterset (7 Standard-Positionen)
                </option>
                <option value="empty">Leer starten (Positionen manuell)</option>
              </SelectNative>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="bc-notes">Hinweis fürs Team (optional)</Label>
              <Input
                id="bc-notes"
                placeholder="z. B. Aufbau ab 13:15 Uhr im Foyer"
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
                Buffet anlegen
              </Button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
