"use client";

import { useMemo, useState } from "react";
import {
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Download,
  Loader2,
  Lock,
  Package,
  Users,
} from "lucide-react";
import { DrillDiagramViewer } from "@/components/training/drill-diagram-viewer";
import { Badge } from "@/components/ui/badge";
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
import {
  computeLibraryBlockSummary,
  LIBRARY_BLOCK_BY_KEY,
  LIBRARY_DRILL_BY_KEY,
  LIBRARY_TEMPLATE_BY_KEY,
  resolveLibraryBlockItems,
  resolveLibraryTemplateBlocks,
} from "@/domain/data/handball-library";
import { formatGermanDate, formatGermanTime } from "@/domain/date-time";
import type { EventDTO } from "@/domain/schemas/event";
import {
  HALL_SPACE_LABELS,
  TRAINING_INTENSITY_LABELS,
  TRAINING_PHASE_LABELS,
  TRAINING_SCOPE_LABELS,
  type TrainingScope,
} from "@/domain/schemas/training";
import {
  LIBRARY_AGE_TIER_LABELS,
  LIBRARY_METHODOLOGY_LABELS,
  LIBRARY_PRACTICE_CONTEXT_LABELS,
  type AdoptLibraryResultDTO,
  type LibraryBlock,
  type LibraryDrill,
  type LibraryPack,
  type LibraryTemplate,
} from "@/domain/schemas/training-library";
import { aggregateTrainingEquipment } from "@/domain/services/training-helpers";

export type LibraryDetailTarget =
  | { kind: "drill"; item: LibraryDrill }
  | { kind: "block"; item: LibraryBlock }
  | { kind: "template"; item: LibraryTemplate }
  | { kind: "pack"; item: LibraryPack };

interface LibraryDetailDialogProps {
  target: LibraryDetailTarget | null;
  onOpenChange: (open: boolean) => void;
  teamId: string;
  isAdopted: boolean;
  upcomingTrainings?: EventDTO[];
  onAdopted: (result: AdoptLibraryResultDTO, label: string) => void;
}

export function LibraryDetailDialog({
  target,
  onOpenChange,
  teamId,
  isAdopted,
  upcomingTrainings = [],
  onAdopted,
}: LibraryDetailDialogProps) {
  const [scope, setScope] = useState<TrainingScope>("CLUB");
  const [selectedEventId, setSelectedEventId] = useState("");
  const [expandedDiagramKey, setExpandedDiagramKey] = useState<string | null>(
    null
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const blockItems = useMemo(() => {
    if (!target || target.kind !== "block") return [];
    return resolveLibraryBlockItems(target.item, "dlg");
  }, [target]);

  const blockSummary = useMemo(() => {
    if (!target || target.kind !== "block") return null;
    return computeLibraryBlockSummary(target.item);
  }, [target]);

  const templateBlocks = useMemo(() => {
    if (!target || target.kind !== "template") return [];
    return resolveLibraryTemplateBlocks(target.item, "tpldlg");
  }, [target]);

  const templateEquipment = useMemo(
    () => aggregateTrainingEquipment(templateBlocks),
    [templateBlocks]
  );

  if (!target) return null;

  async function submitAdopt(options?: {
    forceCopy?: boolean;
    applyToEventId?: string;
  }) {
    if (!target) return;
    setSubmitting(true);
    setError(null);
    try {
      let body: Record<string, unknown>;
      if (target.kind === "pack") {
        body = {
          kind: "pack",
          packId: target.item.packId,
          scope,
        };
      } else if (target.kind === "template") {
        body = {
          kind: "template",
          catalogKey: target.item.catalogKey,
          scope,
          forceCopy: options?.forceCopy ?? false,
          ...(options?.applyToEventId
            ? { applyToEventId: options.applyToEventId, replaceExisting: false }
            : {}),
        };
      } else {
        body = {
          kind: target.kind,
          catalogKey: target.item.catalogKey,
          scope,
          forceCopy: options?.forceCopy ?? false,
        };
      }

      const res = await fetch(
        `/api/v1/teams/${encodeURIComponent(teamId)}/training-library/adopt`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setError(
          data?.error?.message || "Übernahme aus der Bibliothek fehlgeschlagen."
        );
        return;
      }
      onAdopted(data.result as AdoptLibraryResultDTO, target.item.title);
      onOpenChange(false);
    } catch {
      setError("Netzwerkfehler bei der Übernahme.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={true} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex flex-wrap items-center gap-1.5 mb-1">
            <Badge variant="secondary">
              {LIBRARY_METHODOLOGY_LABELS[target.item.methodology]}
            </Badge>
            {target.kind === "drill" && (
              <Badge variant="outline">
                {TRAINING_PHASE_LABELS[target.item.phase]}
              </Badge>
            )}
            {target.kind === "block" && (
              <Badge variant="outline">
                {TRAINING_PHASE_LABELS[target.item.phase]}
              </Badge>
            )}
            {isAdopted && (
              <Badge variant="fit" className="gap-1">
                <CheckCircle2 className="h-3 w-3" />
                Übernommen
              </Badge>
            )}
          </div>
          <DialogTitle className="leading-snug">{target.item.title}</DialogTitle>
          <DialogDescription>
            {target.kind === "drill"
              ? target.item.subtitle ??
                `${target.item.durationMinutes} Min. · ${target.item.minPlayers}–${target.item.maxPlayers} Spieler · ${HALL_SPACE_LABELS[target.item.hallSpace]}`
              : target.kind === "template"
                ? target.item.focus
                : target.item.description}
          </DialogDescription>
        </DialogHeader>

        {/* ================================================================ */}
        {/* DETAIL: EINZELNE ÜBUNG (mit animierbarer Handballfeld-Skizze)    */}
        {/* ================================================================ */}
        {target.kind === "drill" && (
          <div className="space-y-4">
            <DrillDiagramViewer
              courtMode={target.item.courtMode}
              diagramData={target.item.diagramData}
              variant="interactive"
              title={target.item.title}
            />

            {/* Kompakte Rahmenbedingungen */}
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground border-y border-border/70 py-2">
              <span className="inline-flex items-center gap-1 font-medium text-foreground">
                <Clock className="h-3.5 w-3.5 text-primary" />
                {target.item.durationMinutes} Min.
              </span>
              <span className="inline-flex items-center gap-1">
                <Users className="h-3.5 w-3.5 text-primary" />
                {target.item.minPlayers}–{target.item.maxPlayers} Spieler
              </span>
              <span>· {HALL_SPACE_LABELS[target.item.hallSpace]}</span>
              <span>· {TRAINING_INTENSITY_LABELS[target.item.intensity]}</span>
              <span>
                ·{" "}
                {target.item.ageTiers
                  .map((a) => LIBRARY_AGE_TIER_LABELS[a])
                  .join(", ")}
              </span>
            </div>

            {target.item.equipment && (
              <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <Package className="h-3.5 w-3.5 text-primary shrink-0" />
                <span>
                  <strong className="text-foreground">Material:</strong>{" "}
                  {target.item.equipment}
                </span>
              </p>
            )}

            <div className="space-y-1">
              <p className="text-xs font-bold text-foreground">
                Aufbau &amp; Ablauf
              </p>
              <p className="text-xs text-muted-foreground leading-relaxed whitespace-pre-wrap">
                {target.item.description}
              </p>
            </div>

            <div className="rounded-xl border border-border bg-muted/30 p-3 space-y-2.5 text-xs">
              <p className="flex items-center gap-1.5 font-semibold text-muted-foreground">
                <Lock className="h-3.5 w-3.5 text-primary" />
                Trainer-Wissen (bei Team-Veröffentlichung automatisch ausgeblendet)
              </p>
              <div>
                <p className="font-semibold text-foreground">
                  Coaching- &amp; Korrekturpunkte
                </p>
                <p className="text-muted-foreground leading-relaxed">
                  {target.item.coachingPoints}
                </p>
              </div>
              <div>
                <p className="font-semibold text-foreground">
                  Variationen &amp; Anpassungen
                </p>
                <p className="text-muted-foreground leading-relaxed">
                  {target.item.variations}
                </p>
              </div>
            </div>

            {target.item.practiceContexts.length > 0 && (
              <p className="text-[11px] text-muted-foreground">
                Praxis-Eignung:{" "}
                {target.item.practiceContexts
                  .map((c) => LIBRARY_PRACTICE_CONTEXT_LABELS[c])
                  .join(" · ")}
              </p>
            )}
          </div>
        )}

        {/* ================================================================ */}
        {/* DETAIL: ÜBUNGSBLOCK                                              */}
        {/* ================================================================ */}
        {target.kind === "block" && blockSummary && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground border-y border-border/70 py-2">
              <span className="inline-flex items-center gap-1 font-medium text-foreground">
                <Clock className="h-3.5 w-3.5 text-primary" />
                {blockSummary.totalDurationMinutes} Min. gesamt
              </span>
              <span>· {blockItems.length} Übungen</span>
              <span>
                ·{" "}
                {target.item.ageTiers
                  .map((a) => LIBRARY_AGE_TIER_LABELS[a])
                  .join(", ")}
              </span>
            </div>

            {blockSummary.equipment.length > 0 && (
              <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <Package className="h-3.5 w-3.5 text-primary shrink-0" />
                <span>
                  <strong className="text-foreground">Material:</strong>{" "}
                  {blockSummary.equipment.join(" · ")}
                </span>
              </p>
            )}

            <div className="space-y-2">
              {blockItems.map((ex) => {
                const open = expandedDiagramKey === ex.id;
                return (
                  <div
                    key={ex.id}
                    className="rounded-xl border border-border bg-card p-3 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-foreground">
                          {ex.title}
                        </p>
                        {ex.description && (
                          <p className="text-[11px] text-muted-foreground line-clamp-2 mt-0.5">
                            {ex.description}
                          </p>
                        )}
                      </div>
                      <span className="font-mono text-xs text-muted-foreground shrink-0">
                        {ex.durationMinutes}m
                      </span>
                    </div>

                    {ex.diagramData && ex.courtMode && (
                      <div>
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedDiagramKey(open ? null : ex.id)
                          }
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary hover:underline cursor-pointer"
                        >
                          {open ? (
                            <>
                              <ChevronUp className="h-3.5 w-3.5" />
                              Aufbauskizze ausblenden
                            </>
                          ) : (
                            <>
                              <ChevronDown className="h-3.5 w-3.5" />
                              Aufbauskizze anzeigen
                            </>
                          )}
                        </button>
                        {open && (
                          <div className="pt-2">
                            <DrillDiagramViewer
                              courtMode={ex.courtMode}
                              diagramData={ex.diagramData}
                              variant="interactive"
                              title={ex.title}
                            />
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ================================================================ */}
        {/* DETAIL: KOMPLETTE TRAININGSVORLAGE                               */}
        {/* ================================================================ */}
        {target.kind === "template" && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground border-y border-border/70 py-2">
              <span className="inline-flex items-center gap-1 font-medium text-foreground">
                <Clock className="h-3.5 w-3.5 text-primary" />
                {target.item.targetDurationMinutes} Min.
              </span>
              <span>· {HALL_SPACE_LABELS[target.item.hallSpace]}</span>
              <span>· {TRAINING_INTENSITY_LABELS[target.item.intensity]}</span>
              <span>
                ·{" "}
                {target.item.ageTiers
                  .map((a) => LIBRARY_AGE_TIER_LABELS[a])
                  .join(", ")}
              </span>
            </div>

            {templateEquipment.length > 0 && (
              <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <Package className="h-3.5 w-3.5 text-primary shrink-0" />
                <span>
                  <strong className="text-foreground">Material:</strong>{" "}
                  {templateEquipment.join(" · ")}
                </span>
              </p>
            )}

            <div className="space-y-2.5">
              {templateBlocks.map((blk) => (
                <div
                  key={blk.id}
                  className="rounded-xl border border-border bg-muted/20 p-3 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-bold text-foreground">
                      {blk.title}
                    </p>
                    <span className="font-mono text-[11px] text-muted-foreground">
                      {blk.exercises.reduce((s, e) => s + e.durationMinutes, 0)}{" "}
                      Min.
                    </span>
                  </div>
                  <ul className="space-y-1 text-xs text-muted-foreground">
                    {blk.exercises.map((ex) => (
                      <li
                        key={ex.id}
                        className="flex items-center justify-between gap-2"
                      >
                        <span className="truncate">• {ex.title}</span>
                        <span className="font-mono text-[11px] shrink-0">
                          {ex.durationMinutes}m
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>

            {target.item.coachPrepNotes && (
              <p className="rounded-lg border border-border bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
                <strong className="text-foreground">Trainer-Hinweis: </strong>
                {target.item.coachPrepNotes}
              </p>
            )}

            {/* Optional: Direkt auf einen anstehenden Trainingstermin anwenden */}
            {upcomingTrainings.length > 0 && (
              <div className="rounded-xl border border-border bg-card p-3 space-y-2">
                <Label htmlFor="lib-apply-event" className="text-xs font-semibold">
                  Oder direkt auf ein anstehendes Training anwenden (ohne Vorlagen-Import)
                </Label>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <SelectNative
                    id="lib-apply-event"
                    value={selectedEventId}
                    onChange={(e) => setSelectedEventId(e.target.value)}
                    className="h-9 text-xs flex-1"
                  >
                    <option value="">Trainingstermin wählen…</option>
                    {upcomingTrainings.map((ev) => (
                      <option key={ev.id} value={ev.id}>
                        {formatGermanDate(ev.startAt, { includeWeekday: true })}{" "}
                        · {formatGermanTime(ev.startAt)} Uhr – {ev.title}
                      </option>
                    ))}
                  </SelectNative>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={!selectedEventId || submitting}
                    onClick={() =>
                      void submitAdopt({ applyToEventId: selectedEventId })
                    }
                  >
                    <Calendar className="h-3.5 w-3.5 text-primary" />
                    Direkt anwenden
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ================================================================ */}
        {/* DETAIL: THEMENPAKET                                              */}
        {/* ================================================================ */}
        {target.kind === "pack" && (
          <div className="space-y-3 text-xs">
            <div className="grid gap-2 sm:grid-cols-3">
              <div className="rounded-lg border border-border bg-muted/20 p-2.5">
                <p className="font-mono text-base font-bold text-foreground">
                  {target.item.drillKeys.length}
                </p>
                <p className="text-muted-foreground">Übungen inkl. Skizzen</p>
              </div>
              <div className="rounded-lg border border-border bg-muted/20 p-2.5">
                <p className="font-mono text-base font-bold text-foreground">
                  {target.item.blockKeys.length}
                </p>
                <p className="text-muted-foreground">Übungsblöcke</p>
              </div>
              <div className="rounded-lg border border-border bg-muted/20 p-2.5">
                <p className="font-mono text-base font-bold text-foreground">
                  {target.item.templateKeys.length}
                </p>
                <p className="text-muted-foreground">Trainingsvorlagen</p>
              </div>
            </div>

            <div className="space-y-1">
              <p className="font-semibold text-foreground">Enthaltene Übungen</p>
              <p className="text-muted-foreground leading-relaxed">
                {target.item.drillKeys
                  .map((k) => LIBRARY_DRILL_BY_KEY.get(k)?.title)
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            </div>

            {target.item.blockKeys.length > 0 && (
              <div className="space-y-1">
                <p className="font-semibold text-foreground">Enthaltene Blöcke</p>
                <p className="text-muted-foreground">
                  {target.item.blockKeys
                    .map((k) => LIBRARY_BLOCK_BY_KEY.get(k)?.title)
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </div>
            )}

            {target.item.templateKeys.length > 0 && (
              <div className="space-y-1">
                <p className="font-semibold text-foreground">
                  Enthaltene Vorlagen
                </p>
                <p className="text-muted-foreground">
                  {target.item.templateKeys
                    .map((k) => LIBRARY_TEMPLATE_BY_KEY.get(k)?.title)
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </div>
            )}

            <p className="text-[11px] text-muted-foreground">
              Idempotente Übernahme: Bereits vorhandene Einträge werden automatisch
              übersprungen, nichts wird doppelt angelegt.
            </p>
          </div>
        )}

        {error && (
          <p role="alert" className="text-xs font-medium text-destructive">
            {error}
          </p>
        )}

        {/* Fußzeile: Sichtbarkeit + genau 1 Primär-CTA */}
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between border-t border-border pt-3">
          <div className="flex items-center gap-2">
            <Label htmlFor="lib-adopt-scope" className="text-xs shrink-0">
              Speichern für:
            </Label>
            <SelectNative
              id="lib-adopt-scope"
              value={scope}
              onChange={(e) => setScope(e.target.value as TrainingScope)}
              className="h-9 text-xs w-40"
            >
              <option value="CLUB">{TRAINING_SCOPE_LABELS.CLUB}</option>
              <option value="TEAM">{TRAINING_SCOPE_LABELS.TEAM}</option>
            </SelectNative>
          </div>

          <div className="flex items-center justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Schließen
            </Button>
            {isAdopted && target.kind !== "pack" ? (
              <Button
                type="button"
                variant="outline"
                disabled={submitting}
                onClick={() => void submitAdopt({ forceCopy: true })}
              >
                {submitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Copy className="h-4 w-4" />
                )}
                Erneut kopieren
              </Button>
            ) : (
              <Button
                type="button"
                disabled={submitting}
                onClick={() => void submitAdopt()}
              >
                {submitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Download className="h-4 w-4" />
                )}
                {target.kind === "pack"
                  ? "Themenpaket übernehmen"
                  : "In meine Bibliothek übernehmen"}
              </Button>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
