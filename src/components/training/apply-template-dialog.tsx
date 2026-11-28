"use client";

import { useMemo, useState } from "react";
import { AlertTriangle, Calendar, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { SelectNative } from "@/components/ui/select-native";
import { formatGermanDate, formatGermanTime } from "@/domain/date-time";
import type { EventDTO } from "@/domain/schemas/event";
import type { TrainingPlanDTO } from "@/domain/schemas/training";

interface ApplyTemplateDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  teamId: string;
  sourcePlan: TrainingPlanDTO | null;
  trainingEvents: EventDTO[];
  onApplied: (plan: TrainingPlanDTO) => void;
}

export function ApplyTemplateDialog({
  open,
  onOpenChange,
  teamId,
  sourcePlan,
  trainingEvents,
  onApplied,
}: ApplyTemplateDialogProps) {
  const [openedNowMs] = useState(() => Date.now());
  const candidates = useMemo(() => {
    const nowMs = openedNowMs - 3 * 60 * 60 * 1000;
    const valid = trainingEvents.filter(
      (ev) => ev.type === "TRAINING" && !ev.isCancelled
    );
    const upcoming = valid
      .filter((ev) => new Date(ev.startAt).getTime() >= nowMs)
      .sort((a, b) => a.startAt.localeCompare(b.startAt));
    const past = valid
      .filter((ev) => new Date(ev.startAt).getTime() < nowMs)
      .sort((a, b) => b.startAt.localeCompare(a.startAt));
    return [...upcoming, ...past];
  }, [trainingEvents, openedNowMs]);

  const [selectedEventId, setSelectedEventId] = useState(
    () => candidates[0]?.id ?? ""
  );
  const [replaceExisting, setReplaceExisting] = useState(false);
  const [shareImmediately, setShareImmediately] = useState(false);
  const [applying, setApplying] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!sourcePlan) return null;

  const selectedEvent =
    candidates.find((e) => e.id === selectedEventId) ?? null;
  const hasExistingPlan = Boolean(selectedEvent?.trainingSummary);

  async function handleApply(e: React.FormEvent) {
    e.preventDefault();
    if (!sourcePlan || !selectedEventId) return;
    if (hasExistingPlan && !replaceExisting) {
      setError(
        "Bitte bestätige, dass das bestehende Trainingsprogramm ersetzt werden soll."
      );
      return;
    }

    setApplying(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/v1/teams/${encodeURIComponent(teamId)}/training-plans/${encodeURIComponent(sourcePlan.id)}/apply`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            eventId: selectedEventId,
            replaceExisting: hasExistingPlan ? replaceExisting : false,
            isSharedWithTeam: shareImmediately,
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setError(
          data?.error?.message || "Programm konnte nicht angewendet werden."
        );
        return;
      }
      onApplied(data.plan);
      onOpenChange(false);
    } catch {
      setError("Netzwerkfehler beim Zuweisen des Programms.");
    } finally {
      setApplying(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Calendar className="h-4 w-4 text-primary" />
            Auf Training anwenden
          </DialogTitle>
          <DialogDescription>
            Erstellt eine eigenständige Kopie von „{sourcePlan.title}“ für den
            gewählten Trainingstermin. Spätere Anpassungen verändern die Vorlage
            nicht.
          </DialogDescription>
        </DialogHeader>

        {candidates.length === 0 ? (
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Aktuell sind noch keine Trainingstermine angelegt. Lege zuerst
              unter <strong>Termine</strong> ein Einzel- oder Serientraining an.
            </p>
            <div className="flex justify-end">
              <Button variant="outline" onClick={() => onOpenChange(false)}>
                Schließen
              </Button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleApply} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="apply-event-select">Trainingstermin *</Label>
              <SelectNative
                id="apply-event-select"
                value={selectedEventId}
                onChange={(e) => {
                  setSelectedEventId(e.target.value);
                  setReplaceExisting(false);
                  setError(null);
                }}
              >
                {candidates.map((ev) => (
                  <option key={ev.id} value={ev.id}>
                    {formatGermanDate(ev.startAt, { includeWeekday: true })} ·{" "}
                    {formatGermanTime(ev.startAt)} – {ev.title} (
                    {ev.summary.accepted} zugesagt)
                    {ev.trainingSummary ? " [hat Programm]" : ""}
                  </option>
                ))}
              </SelectNative>
            </div>

            {hasExistingPlan && selectedEvent?.trainingSummary && (
              <div className="rounded-lg border border-amber-300 bg-amber-50/80 dark:border-amber-800 dark:bg-amber-950/40 p-3 text-xs space-y-2">
                <p className="flex items-start gap-1.5 font-semibold text-amber-900 dark:text-amber-200">
                  <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>
                    Für diesen Termin existiert bereits „
                    {selectedEvent.trainingSummary.title}“.
                  </span>
                </p>
                <label className="flex items-center gap-2 cursor-pointer text-amber-950 dark:text-amber-100">
                  <input
                    type="checkbox"
                    checked={replaceExisting}
                    onChange={(e) => setReplaceExisting(e.target.checked)}
                    className="h-4 w-4 accent-primary"
                  />
                  <span>
                    Bestehendes Programm ersetzen (vorhandene Trainer-Notizen
                    bleiben erhalten)
                  </span>
                </label>
              </div>
            )}

            <label className="flex items-center gap-2 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={shareImmediately}
                onChange={(e) => setShareImmediately(e.target.checked)}
                className="h-4 w-4 accent-primary"
              />
              <span>
                Inhalte direkt fürs Team veröffentlichen (sonst zunächst als
                Trainer-Entwurf)
              </span>
            </label>

            {error && (
              <p role="alert" className="text-xs font-medium text-destructive">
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
              <Button type="submit" disabled={applying || !selectedEventId}>
                {applying && <Loader2 className="h-4 w-4 animate-spin" />}
                Auf Termin anwenden
              </Button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
