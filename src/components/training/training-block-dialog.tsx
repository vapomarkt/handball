"use client";

import { useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Clock,
  Loader2,
  Package,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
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
import {
  filterLibraryDrills,
  libraryDrillToExerciseItem,
} from "@/domain/data/handball-library";
import {
  HANDBALL_DRILL_TAGS,
  TRAINING_PHASE_LABELS,
  TRAINING_PHASE_ORDER,
  TRAINING_SCOPE_LABELS,
  type DrillDTO,
  type TrainingBlockDTO,
  type TrainingExerciseItem,
  type TrainingPhaseType,
  type TrainingScope,
} from "@/domain/schemas/training";
import {
  LIBRARY_METHODOLOGY_SHORT_LABELS,
  type LibraryDrill,
} from "@/domain/schemas/training-library";
import {
  aggregateEquipmentFromExercises,
  createExerciseItemFromDrill,
} from "@/domain/services/training-helpers";

interface TrainingBlockDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  teamId: string;
  block?: TrainingBlockDTO | null;
  initialDraft?: {
    title: string;
    phase: TrainingPhaseType;
    items: TrainingExerciseItem[];
    description?: string | null;
    tags?: string[];
  } | null;
  drills: DrillDTO[];
  onSaved: (block: TrainingBlockDTO) => void;
}

export function TrainingBlockDialog({
  open,
  onOpenChange,
  teamId,
  block,
  initialDraft,
  drills,
  onSaved,
}: TrainingBlockDialogProps) {
  const isEditing = Boolean(block);

  const [title, setTitle] = useState(
    block?.title ?? initialDraft?.title ?? ""
  );
  const [phase, setPhase] = useState<TrainingPhaseType>(
    block?.phase ?? initialDraft?.phase ?? "TECHNIQUE"
  );
  const [scope, setScope] = useState<TrainingScope>(block?.scope ?? "CLUB");
  const [description, setDescription] = useState(
    block?.description ?? initialDraft?.description ?? ""
  );
  const [tags, setTags] = useState<string[]>(
    block?.tags ?? initialDraft?.tags ?? []
  );
  const [items, setItems] = useState<TrainingExerciseItem[]>(
    block?.items ??
      initialDraft?.items ?? [
        {
          id: "item-1",
          title: "Übung 1",
          phase: "TECHNIQUE",
          durationMinutes: 10,
          tags: [],
        },
      ]
  );
  const [drillSource, setDrillSource] = useState<"own" | "catalog">(
    drills.length > 0 ? "own" : "catalog"
  );
  const [drillQuery, setDrillQuery] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const filteredDrills = useMemo(() => {
    const q = drillQuery.trim().toLowerCase();
    if (!q) return drills.slice(0, 6);
    return drills
      .filter(
        (d) =>
          d.title.toLowerCase().includes(q) ||
          d.tags.some((t) => t.toLowerCase().includes(q)) ||
          (d.equipment ?? "").toLowerCase().includes(q)
      )
      .slice(0, 8);
  }, [drills, drillQuery]);

  const filteredCatalogDrills = useMemo(
    () => filterLibraryDrills({ query: drillQuery }).slice(0, 8),
    [drillQuery]
  );

  const totalMinutes = useMemo(
    () => items.reduce((sum, i) => sum + i.durationMinutes, 0),
    [items]
  );

  const equipmentSummary = useMemo(
    () => aggregateEquipmentFromExercises(items),
    [items]
  );

  function toggleTag(tag: string) {
    setTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  }

  function addDrill(drill: DrillDTO) {
    setItems((prev) => [
      ...prev,
      createExerciseItemFromDrill(drill, `${Date.now()}-${prev.length}`),
    ]);
  }

  function addCatalogDrill(drill: LibraryDrill) {
    setItems((prev) => [
      ...prev,
      libraryDrillToExerciseItem(drill, `${Date.now()}-${prev.length}`),
    ]);
  }

  function addCustomItem() {
    setItems((prev) => [
      ...prev,
      {
        id: `item-${Date.now()}-${prev.length}`,
        title: `Übung ${prev.length + 1}`,
        phase,
        durationMinutes: 10,
        tags: [],
      },
    ]);
  }

  function moveItem(index: number, delta: -1 | 1) {
    const target = index + delta;
    if (target < 0 || target >= items.length) return;
    setItems((prev) => {
      const copy = [...prev];
      const [moved] = copy.splice(index, 1);
      copy.splice(target, 0, moved);
      return copy;
    });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (items.length === 0) {
      setError("Bitte mindestens eine Übung zum Block hinzufügen.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const payload = {
        title,
        description: description || null,
        phase,
        scope,
        teamScope: scope,
        tags,
        items,
      };
      const url = block
        ? `/api/v1/teams/${encodeURIComponent(teamId)}/training-blocks/${encodeURIComponent(block.id)}`
        : `/api/v1/teams/${encodeURIComponent(teamId)}/training-blocks`;

      const res = await fetch(url, {
        method: block ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error?.message || "Block konnte nicht gespeichert werden.");
        return;
      }
      onSaved(data.block);
      onOpenChange(false);
    } catch {
      setError("Netzwerkfehler beim Speichern des Blocks.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            {isEditing ? "Übungsblock bearbeiten" : "Neuer Übungsblock"}
          </DialogTitle>
          <DialogDescription>
            Bündle mehrere zusammengehörige Übungen (z. B. Warmup oder
            Abwehr-Modul) als Baustein für deine Trainings.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1 sm:col-span-2">
              <Label htmlFor="blk-title">Blockname *</Label>
              <Input
                id="blk-title"
                required
                placeholder="z. B. Standard-Warmup & Torwart-Einwerfen"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="blk-scope">Sichtbarkeit</Label>
              <SelectNative
                id="blk-scope"
                value={scope}
                onChange={(e) => setScope(e.target.value as TrainingScope)}
              >
                <option value="CLUB">{TRAINING_SCOPE_LABELS.CLUB}</option>
                <option value="TEAM">{TRAINING_SCOPE_LABELS.TEAM}</option>
              </SelectNative>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="blk-phase">Hauptphase</Label>
              <SelectNative
                id="blk-phase"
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
              <Label htmlFor="blk-desc">Kurzbeschreibung</Label>
              <Input
                id="blk-desc"
                placeholder="Wofür eignet sich dieser Block?"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>
          </div>

          {/* Übungen im Block */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Label>Übungen im Block ({items.length})</Label>
                <Badge variant="outline" className="gap-1 font-mono">
                  <Clock className="h-3 w-3" />
                  {totalMinutes} Min.
                </Badge>
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={addCustomItem}
              >
                <Plus className="h-3.5 w-3.5" />
                Eigene Übung
              </Button>
            </div>

            <div className="rounded-xl border border-border bg-muted/25 p-2.5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex rounded-lg border border-border bg-muted/60 p-0.5 text-[11px] font-semibold">
                  <button
                    type="button"
                    onClick={() => setDrillSource("own")}
                    className={`rounded-md px-2 py-1 transition-colors cursor-pointer ${
                      drillSource === "own"
                        ? "bg-card text-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    Eigene ({drills.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setDrillSource("catalog")}
                    className={`rounded-md px-2 py-1 transition-colors cursor-pointer ${
                      drillSource === "catalog"
                        ? "bg-card text-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    Praxis-Bibliothek
                  </button>
                </div>
                <div className="relative flex-1 min-w-[160px]">
                  <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
                  <Input
                    value={drillQuery}
                    onChange={(e) => setDrillQuery(e.target.value)}
                    placeholder={
                      drillSource === "own"
                        ? "Eigene Übung suchen…"
                        : "Praxis-Bibliothek durchsuchen…"
                    }
                    className="h-8 pl-8 text-xs bg-background"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {drillSource === "own" ? (
                  filteredDrills.length > 0 ? (
                    filteredDrills.map((d) => (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => addDrill(d)}
                        className="rounded-lg border border-border bg-card px-2 py-1 text-xs font-medium text-foreground hover:border-primary hover:text-primary transition-colors cursor-pointer"
                      >
                        + {d.title} ({d.durationMinutes}m)
                      </button>
                    ))
                  ) : (
                    <span className="text-xs text-muted-foreground">
                      {drills.length === 0
                        ? "Noch keine eigenen Übungen – wechsle auf „Praxis-Bibliothek“."
                        : "Keine passende eigene Übung gefunden."}
                    </span>
                  )
                ) : filteredCatalogDrills.length > 0 ? (
                  filteredCatalogDrills.map((d) => (
                    <button
                      key={d.catalogKey}
                      type="button"
                      onClick={() => addCatalogDrill(d)}
                      className="rounded-lg border border-border bg-card px-2 py-1 text-xs font-medium text-foreground hover:border-primary hover:text-primary transition-colors cursor-pointer"
                    >
                      + {d.title} ({d.durationMinutes}m ·{" "}
                      {LIBRARY_METHODOLOGY_SHORT_LABELS[d.methodology]})
                    </button>
                  ))
                ) : (
                  <span className="text-xs text-muted-foreground">
                    Keine passende Übung in der Praxis-Bibliothek gefunden.
                  </span>
                )}
              </div>
            </div>

            <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
              {items.map((item, idx) => (
                <div
                  key={item.id}
                  className="rounded-lg border border-border p-2.5 space-y-2"
                >
                  <div className="grid gap-2 sm:grid-cols-12 items-center">
                    <Input
                      aria-label={`Übung ${idx + 1} Titel`}
                      value={item.title}
                      onChange={(e) => {
                        const next = [...items];
                        next[idx] = { ...item, title: e.target.value };
                        setItems(next);
                      }}
                      className="h-9 text-xs font-medium sm:col-span-6"
                    />
                    <Input
                      aria-label={`Übung ${idx + 1} Minuten`}
                      type="number"
                      min={1}
                      max={120}
                      value={item.durationMinutes}
                      onChange={(e) => {
                        const next = [...items];
                        next[idx] = {
                          ...item,
                          durationMinutes: Math.max(
                            1,
                            Number(e.target.value) || 1
                          ),
                        };
                        setItems(next);
                      }}
                      className="h-9 text-xs font-mono sm:col-span-2"
                    />
                    <Input
                      aria-label={`Übung ${idx + 1} Material`}
                      placeholder="Material"
                      value={item.equipment ?? ""}
                      onChange={(e) => {
                        const next = [...items];
                        next[idx] = {
                          ...item,
                          equipment: e.target.value || null,
                        };
                        setItems(next);
                      }}
                      className="h-9 text-xs sm:col-span-2"
                    />
                    <div className="flex items-center justify-end gap-0.5 sm:col-span-2">
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        className="h-8 w-8"
                        disabled={idx === 0}
                        onClick={() => moveItem(idx, -1)}
                        aria-label="Nach oben"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        className="h-8 w-8"
                        disabled={idx === items.length - 1}
                        onClick={() => moveItem(idx, 1)}
                        aria-label="Nach unten"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        className="h-8 w-8 text-destructive"
                        onClick={() =>
                          setItems((prev) =>
                            prev.filter((x) => x.id !== item.id)
                          )
                        }
                        aria-label="Übung aus Block entfernen"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                  <Input
                    aria-label={`Übung ${idx + 1} Ablauf / Hinweis`}
                    placeholder="Kurzer Ablauf-Hinweis (optional)…"
                    value={item.description ?? item.notes ?? ""}
                    onChange={(e) => {
                      const next = [...items];
                      next[idx] = {
                        ...item,
                        description: e.target.value || null,
                      };
                      setItems(next);
                    }}
                    className="h-8 text-xs"
                  />
                </div>
              ))}
            </div>

            {equipmentSummary.length > 0 && (
              <p className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                <Package className="h-3.5 w-3.5 text-primary shrink-0" />
                <span>Gesamt-Material: {equipmentSummary.join(" · ")}</span>
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs">Tags</Label>
            <div className="flex flex-wrap gap-1.5">
              {HANDBALL_DRILL_TAGS.slice(0, 12).map((tag) => {
                const active = tags.includes(tag);
                return (
                  <button
                    key={tag}
                    type="button"
                    aria-pressed={active}
                    onClick={() => toggleTag(tag)}
                    className={`rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors cursor-pointer ${
                      active
                        ? "border-foreground/20 bg-foreground text-background"
                        : "border-border bg-card text-muted-foreground hover:bg-muted"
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
              {isEditing ? "Block aktualisieren" : "Block speichern"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
