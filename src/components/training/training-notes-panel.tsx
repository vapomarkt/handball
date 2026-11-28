"use client";

import { useState } from "react";
import {
  CheckCircle2,
  Circle,
  Loader2,
  Lock,
  MessageSquarePlus,
  Star,
  Trash2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Label } from "@/components/ui/label";
import { SelectNative } from "@/components/ui/select-native";
import { formatGermanDateTime } from "@/domain/date-time";
import {
  TRAINING_NOTE_CATEGORY_LABELS,
  TRAINING_SESSION_STATUS_LABELS,
  type TrainingNoteCategory,
  type TrainingPlanDTO,
  type TrainingSessionNoteDTO,
  type TrainingSessionStatus,
} from "@/domain/schemas/training";

interface TrainingNotesPanelProps {
  teamId: string;
  plan: TrainingPlanDTO;
  onChanged: () => void;
}

const CATEGORIES = Object.keys(
  TRAINING_NOTE_CATEGORY_LABELS
) as TrainingNoteCategory[];

const STATUSES: TrainingSessionStatus[] = ["DRAFT", "PLANNED", "COMPLETED"];

function noteBadgeVariant(category: TrainingNoteCategory) {
  switch (category) {
    case "SITUATION":
    case "HEALTH_LOAD":
      return "unavailable" as const;
    case "NEXT_TIME":
      return "position" as const;
    case "SPORTING":
      return "fit" as const;
    default:
      return "secondary" as const;
  }
}

export function TrainingNotesPanel({
  teamId,
  plan,
  onChanged,
}: TrainingNotesPanelProps) {
  const [category, setCategory] = useState<TrainingNoteCategory>("SPORTING");
  const [content, setContent] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [updatingMeta, setUpdatingMeta] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] =
    useState<TrainingSessionNoteDTO | null>(null);

  async function handleUpdateMeta(patch: {
    status?: TrainingSessionStatus;
    sessionRating?: number | null;
  }) {
    setUpdatingMeta(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/v1/teams/${encodeURIComponent(teamId)}/training-plans/${encodeURIComponent(plan.id)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(patch),
        }
      );
      if (!res.ok) {
        const data = await res.json();
        setError(data?.error?.message || "Status konnte nicht aktualisiert werden.");
        return;
      }
      onChanged();
    } finally {
      setUpdatingMeta(false);
    }
  }

  async function handleAddNote(e: React.FormEvent) {
    e.preventDefault();
    if (content.trim().length < 2) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/v1/teams/${encodeURIComponent(teamId)}/training-plans/${encodeURIComponent(plan.id)}/notes`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ category, content }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error?.message || "Anmerkung konnte nicht gespeichert werden.");
        return;
      }
      setContent("");
      onChanged();
    } catch {
      setError("Netzwerkfehler beim Speichern der Anmerkung.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleToggleResolved(note: TrainingSessionNoteDTO) {
    const res = await fetch(
      `/api/v1/teams/${encodeURIComponent(teamId)}/training-plans/${encodeURIComponent(plan.id)}/notes/${encodeURIComponent(note.id)}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isResolved: !note.isResolved }),
      }
    );
    if (res.ok) onChanged();
  }

  async function confirmDeleteNote() {
    if (!deleteTarget) return;
    const res = await fetch(
      `/api/v1/teams/${encodeURIComponent(teamId)}/training-plans/${encodeURIComponent(plan.id)}/notes/${encodeURIComponent(deleteTarget.id)}`,
      { method: "DELETE" }
    );
    if (res.ok) {
      setDeleteTarget(null);
      onChanged();
    }
  }

  return (
    <div
      className="rounded-xl border border-border bg-muted/20 p-3.5 space-y-3.5"
      data-testid="training-notes-panel"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Lock className="h-3.5 w-3.5 text-primary shrink-0" />
          <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
            Nachbereitung &amp; Trainer-Anmerkungen (nur Trainer-Team)
          </h4>
        </div>

        {/* Status-Steuerung */}
        <div className="flex items-center gap-1">
          {STATUSES.map((st) => {
            const active = plan.status === st;
            return (
              <button
                key={st}
                type="button"
                disabled={updatingMeta}
                onClick={() => handleUpdateMeta({ status: st })}
                className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                  active
                    ? "border-foreground/20 bg-foreground text-background"
                    : "border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground"
                }`}
              >
                {TRAINING_SESSION_STATUS_LABELS[st]}
              </button>
            );
          })}
        </div>
      </div>

      {/* Schnelle 1-5 Trainings-Bewertung */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-y border-border/70 py-2">
        <span className="text-xs text-muted-foreground">
          Gesamteindruck der Einheit:
        </span>
        <div className="flex items-center gap-1">
          {[1, 2, 3, 4, 5].map((score) => {
            const filled = (plan.sessionRating ?? 0) >= score;
            return (
              <button
                key={score}
                type="button"
                disabled={updatingMeta}
                onClick={() =>
                  handleUpdateMeta({
                    sessionRating: plan.sessionRating === score ? null : score,
                  })
                }
                aria-label={`Training mit ${score} von 5 Sternen bewerten`}
                className="p-1 text-amber-500 hover:scale-110 transition-transform cursor-pointer"
              >
                <Star
                  className={`h-4 w-4 ${
                    filled
                      ? "fill-amber-400 text-amber-500"
                      : "text-muted-foreground/40"
                  }`}
                />
              </button>
            );
          })}
        </div>
      </div>

      {/* Formular für neue Anmerkung (Trainer & Co-Trainer) */}
      <form onSubmit={handleAddNote} className="space-y-2">
        <div className="grid gap-2 sm:grid-cols-3">
          <div className="space-y-1">
            <Label htmlFor={`note-cat-${plan.id}`} className="text-xs">
              Kategorie
            </Label>
            <SelectNative
              id={`note-cat-${plan.id}`}
              value={category}
              onChange={(e) =>
                setCategory(e.target.value as TrainingNoteCategory)
              }
              className="h-9 text-xs"
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {TRAINING_NOTE_CATEGORY_LABELS[c]}
                </option>
              ))}
            </SelectNative>
          </div>
          <div className="space-y-1 sm:col-span-2">
            <Label htmlFor={`note-text-${plan.id}`} className="text-xs">
              Beobachtung / Besondere Situation / Mitnahme
            </Label>
            <textarea
              id={`note-text-${plan.id}`}
              rows={2}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="z. B. Besondere Situation, was gut lief oder was beim nächsten Training aufgegriffen werden soll…"
              className="w-full rounded-lg border border-input bg-background px-3 py-1.5 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </div>
        </div>
        {error && (
          <p role="alert" className="text-xs text-destructive">
            {error}
          </p>
        )}
        <div className="flex justify-end">
          <Button
            type="submit"
            size="sm"
            variant="outline"
            disabled={submitting || content.trim().length < 2}
          >
            {submitting ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <MessageSquarePlus className="h-3.5 w-3.5 text-primary" />
            )}
            Anmerkung festhalten
          </Button>
        </div>
      </form>

      {/* Liste bestehender Anmerkungen */}
      {plan.sessionNotes.length === 0 ? (
        <p className="text-xs text-muted-foreground">
          Noch keine Anmerkungen hinterlegt. Halte hier besondere Situationen,
          Eindrücke oder Punkte fürs nächste Training fest.
        </p>
      ) : (
        <div className="space-y-2">
          {plan.sessionNotes.map((note) => (
            <div
              key={note.id}
              data-testid={`training-note-${note.id}`}
              className={`rounded-lg border border-border bg-card p-2.5 text-xs space-y-1.5 ${
                note.isResolved ? "opacity-65" : ""
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge variant={noteBadgeVariant(note.category)}>
                    {TRAINING_NOTE_CATEGORY_LABELS[note.category]}
                  </Badge>
                  <span className="font-semibold text-foreground">
                    {note.authorName}
                  </span>
                  <span className="text-[11px] text-muted-foreground">
                    · {formatGermanDateTime(note.createdAt, { includeUhr: true })}
                  </span>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleToggleResolved(note)}
                    title={
                      note.isResolved
                        ? "Wieder öffnen"
                        : "Als erledigt markieren"
                    }
                    className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer"
                  >
                    {note.isResolved ? (
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                    ) : (
                      <Circle className="h-3.5 w-3.5" />
                    )}
                    <span>{note.isResolved ? "Erledigt" : "Offen"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(note)}
                    aria-label="Anmerkung löschen"
                    className="p-1 text-muted-foreground hover:text-destructive cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
              <p
                className={`text-foreground whitespace-pre-wrap leading-relaxed ${
                  note.isResolved ? "line-through" : ""
                }`}
              >
                {note.content}
              </p>
            </div>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title="Anmerkung löschen?"
        description="Diese Trainer-Anmerkung wird dauerhaft aus der Nachbereitung entfernt."
        confirmLabel="Anmerkung löschen"
        onConfirm={confirmDeleteNote}
      />
    </div>
  );
}
