"use client";

import { useState } from "react";
import { Loader2, Lock, Trash2 } from "lucide-react";
import { DrillDiagramViewer } from "@/components/training/drill-diagram-viewer";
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
import type {
  CourtMode,
  TacticBoardData,
  TacticPlayDTO,
} from "@/domain/schemas/tactic";
import {
  HALL_SPACE_LABELS,
  HANDBALL_DRILL_TAGS,
  TRAINING_INTENSITY_LABELS,
  TRAINING_PHASE_LABELS,
  TRAINING_PHASE_ORDER,
  TRAINING_SCOPE_LABELS,
  type DrillDTO,
  type HallSpace,
  type TrainingIntensity,
  type TrainingPhaseType,
  type TrainingScope,
} from "@/domain/schemas/training";

interface DrillFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  teamId: string;
  drill?: DrillDTO | null;
  plays?: TacticPlayDTO[];
  onSaved: (drill: DrillDTO) => void;
}

const HALL_SPACES = Object.keys(HALL_SPACE_LABELS) as HallSpace[];
const INTENSITIES = Object.keys(
  TRAINING_INTENSITY_LABELS
) as TrainingIntensity[];

export function DrillFormDialog({
  open,
  onOpenChange,
  teamId,
  drill,
  plays = [],
  onSaved,
}: DrillFormDialogProps) {
  const isEditing = Boolean(drill);

  const [title, setTitle] = useState(drill?.title ?? "");
  const [phase, setPhase] = useState<TrainingPhaseType>(
    drill?.phase ?? "TECHNIQUE"
  );
  const [duration, setDuration] = useState(
    String(drill?.durationMinutes ?? 15)
  );
  const [scope, setScope] = useState<TrainingScope>(drill?.scope ?? "CLUB");
  const [intensity, setIntensity] = useState<TrainingIntensity>(
    drill?.intensity ?? "MEDIUM"
  );
  const [hallSpace, setHallSpace] = useState<HallSpace | "">(
    drill?.hallSpace ?? ""
  );
  const [minPlayers, setMinPlayers] = useState(
    drill?.minPlayers != null ? String(drill.minPlayers) : ""
  );
  const [maxPlayers, setMaxPlayers] = useState(
    drill?.maxPlayers != null ? String(drill.maxPlayers) : ""
  );
  const [equipment, setEquipment] = useState(drill?.equipment ?? "");
  const [description, setDescription] = useState(drill?.description ?? "");
  const [coachingPoints, setCoachingPoints] = useState(
    drill?.coachingPoints ?? ""
  );
  const [variations, setVariations] = useState(drill?.variations ?? "");
  const [referenceUrl, setReferenceUrl] = useState(drill?.referenceUrl ?? "");
  const [tacticPlayId, setTacticPlayId] = useState(drill?.tacticPlayId ?? "");
  const [tags, setTags] = useState<string[]>(drill?.tags ?? []);
  const [courtMode, setCourtMode] = useState<CourtMode | null>(
    drill?.courtMode ?? null
  );
  const [diagramData, setDiagramData] = useState<TacticBoardData | null>(
    drill?.diagramData ?? null
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function toggleTag(tag: string) {
    setTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const payload = {
        title,
        phase,
        durationMinutes: Number(duration) || 15,
        scope,
        teamScope: scope,
        intensity,
        hallSpace: hallSpace || null,
        minPlayers: minPlayers === "" ? null : Number(minPlayers),
        maxPlayers: maxPlayers === "" ? null : Number(maxPlayers),
        equipment: equipment || null,
        description: description || null,
        coachingPoints: coachingPoints || null,
        variations: variations || null,
        referenceUrl: referenceUrl || null,
        courtMode,
        diagramData,
        tacticPlayId: tacticPlayId || null,
        tags,
      };

      const url = drill
        ? `/api/v1/teams/${encodeURIComponent(teamId)}/drills/${encodeURIComponent(drill.id)}`
        : `/api/v1/teams/${encodeURIComponent(teamId)}/drills`;

      const res = await fetch(url, {
        method: drill ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error?.message || "Übung konnte nicht gespeichert werden.");
        return;
      }
      onSaved(data.drill);
      onOpenChange(false);
    } catch {
      setError("Netzwerkfehler beim Speichern der Übung.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {isEditing ? "Übung bearbeiten" : "Neue Handball-Übung"}
          </DialogTitle>
          <DialogDescription>
            Einzelne Übung für deine Team- oder Vereins-Bibliothek speichern und
            in beliebigen Blöcken &amp; Trainings verwenden.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          {diagramData && courtMode && (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <Label className="text-xs font-semibold">
                  Handballfeld-Aufbauskizze
                </Label>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="h-7 text-xs text-muted-foreground hover:text-destructive"
                  onClick={() => {
                    setCourtMode(null);
                    setDiagramData(null);
                  }}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Skizze entfernen
                </Button>
              </div>
              <DrillDiagramViewer
                courtMode={courtMode}
                diagramData={diagramData}
                variant="interactive"
                title={title}
              />
            </div>
          )}
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1 sm:col-span-2">
              <Label htmlFor="drill-title">Titel *</Label>
              <Input
                id="drill-title"
                required
                placeholder="z. B. Stoßen & Weitergeben im 4-gegen-3"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="drill-dur">Dauer (Min.) *</Label>
              <Input
                id="drill-dur"
                type="number"
                min={1}
                max={120}
                required
                value={duration}
                onChange={(e) => setDuration(e.target.value)}
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1">
              <Label htmlFor="drill-phase">Phase</Label>
              <SelectNative
                id="drill-phase"
                value={phase}
                onChange={(e) => setPhase(e.target.value as TrainingPhaseType)}
              >
                {TRAINING_PHASE_ORDER.map((p) => (
                  <option key={p} value={p}>
                    {TRAINING_PHASE_LABELS[p]}
                  </option>
                ))}
              </SelectNative>
            </div>
            <div className="space-y-1">
              <Label htmlFor="drill-scope">Sichtbarkeit</Label>
              <SelectNative
                id="drill-scope"
                value={scope}
                onChange={(e) => setScope(e.target.value as TrainingScope)}
              >
                <option value="CLUB">{TRAINING_SCOPE_LABELS.CLUB}</option>
                <option value="TEAM">{TRAINING_SCOPE_LABELS.TEAM}</option>
              </SelectNative>
            </div>
            <div className="space-y-1">
              <Label htmlFor="drill-intensity">Intensität</Label>
              <SelectNative
                id="drill-intensity"
                value={intensity}
                onChange={(e) =>
                  setIntensity(e.target.value as TrainingIntensity)
                }
              >
                {INTENSITIES.map((i) => (
                  <option key={i} value={i}>
                    {TRAINING_INTENSITY_LABELS[i]}
                  </option>
                ))}
              </SelectNative>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1">
              <Label htmlFor="drill-hall">Hallenfläche</Label>
              <SelectNative
                id="drill-hall"
                value={hallSpace}
                onChange={(e) =>
                  setHallSpace(e.target.value as HallSpace | "")
                }
              >
                <option value="">Flexibel / offen</option>
                {HALL_SPACES.map((h) => (
                  <option key={h} value={h}>
                    {HALL_SPACE_LABELS[h]}
                  </option>
                ))}
              </SelectNative>
            </div>
            <div className="space-y-1">
              <Label htmlFor="drill-min-p">Min. Spieler</Label>
              <Input
                id="drill-min-p"
                type="number"
                min={1}
                max={40}
                placeholder="z. B. 8"
                value={minPlayers}
                onChange={(e) => setMinPlayers(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="drill-max-p">Max. Spieler</Label>
              <Input
                id="drill-max-p"
                type="number"
                min={1}
                max={40}
                placeholder="z. B. 14"
                value={maxPlayers}
                onChange={(e) => setMaxPlayers(e.target.value)}
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="drill-eq">Material</Label>
              <Input
                id="drill-eq"
                placeholder="z. B. 8 Handbälle, Leibchen (2 Farben), 4 Hütchen"
                value={equipment}
                onChange={(e) => setEquipment(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="drill-play">Playbook-Spielzug (optional)</Label>
              <SelectNative
                id="drill-play"
                value={tacticPlayId}
                onChange={(e) => setTacticPlayId(e.target.value)}
              >
                <option value="">Kein Spielzug verknüpft</option>
                {plays.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title}
                  </option>
                ))}
              </SelectNative>
            </div>
          </div>

          <div className="space-y-1">
            <Label htmlFor="drill-desc">
              Ablauf (auch fürs Team sichtbar, wenn Training veröffentlicht)
            </Label>
            <textarea
              id="drill-desc"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Kurze, klare Beschreibung von Aufbau und Ablauf…"
              className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </div>

          <div className="rounded-xl border border-border bg-muted/25 p-3.5 space-y-3">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
              <Lock className="h-3.5 w-3.5 text-primary" />
              Trainer-Wissen (wird bei Team-Veröffentlichung automatisch ausgeblendet)
            </p>
            <div className="space-y-1">
              <Label htmlFor="drill-cp" className="text-xs">
                Coaching- &amp; Korrekturpunkte
              </Label>
              <textarea
                id="drill-cp"
                rows={2}
                value={coachingPoints}
                onChange={(e) => setCoachingPoints(e.target.value)}
                placeholder="Worauf achten? z. B. Blick hoch beim Fangen, laute Übergabe…"
                className="w-full rounded-lg border border-input bg-background px-3 py-2 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="drill-var" className="text-xs">
                Variationen (leichter / schwerer / weniger Spieler)
              </Label>
              <Input
                id="drill-var"
                value={variations}
                onChange={(e) => setVariations(e.target.value)}
                placeholder="z. B. Bei unter 8 Spielern im 3-gegen-2 spielen"
                className="text-xs"
              />
            </div>
          </div>

          <div className="space-y-1">
            <Label htmlFor="drill-url">Video- / Referenz-Link (optional)</Label>
            <Input
              id="drill-url"
              type="url"
              placeholder="https://…"
              value={referenceUrl}
              onChange={(e) => setReferenceUrl(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <Label>Handball-Tags</Label>
            <div className="flex flex-wrap gap-1.5">
              {HANDBALL_DRILL_TAGS.map((tag) => {
                const active = tags.includes(tag);
                return (
                  <button
                    key={tag}
                    type="button"
                    aria-pressed={active}
                    onClick={() => toggleTag(tag)}
                    className={`rounded-full border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                      active
                        ? "border-foreground/20 bg-foreground text-background"
                        : "border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground"
                    }`}
                  >
                    {tag}
                  </button>
                );
              })}
            </div>
          </div>

          {error && (
            <p role="alert" className="text-xs font-medium text-destructive">
              {error}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Abbrechen
            </Button>
            <Button type="submit" disabled={saving}>
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              {isEditing ? "Änderungen speichern" : "Übung speichern"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
