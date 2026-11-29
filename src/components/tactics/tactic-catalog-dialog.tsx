"use client";

import { useMemo, useState } from "react";
import { CheckCircle2, Copy, Download, Loader2, Sparkles } from "lucide-react";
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
import { FilterChips } from "@/components/ui/filter-chips";
import { SelectNative } from "@/components/ui/select-native";
import { HANDBALL_LIBRARY_TACTIC_PLAYS } from "@/domain/data/handball-library";
import {
  TACTIC_CATEGORY_LABELS,
  type TacticCategory,
  type TacticPlayDTO,
} from "@/domain/schemas/tactic";
import {
  LIBRARY_METHODOLOGY_LABELS,
  LIBRARY_METHODOLOGY_ORDER,
  LIBRARY_METHODOLOGY_SHORT_LABELS,
  type LibraryMethodology,
  type LibraryTacticPlay,
} from "@/domain/schemas/training-library";
import { cn } from "@/lib/utils";

interface TacticCatalogDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  teamId: string;
  existingPlays: TacticPlayDTO[];
  onAdopted: (play: TacticPlayDTO, alreadyExisted: boolean) => void;
}

const CATEGORIES = Object.keys(TACTIC_CATEGORY_LABELS) as TacticCategory[];

export function TacticCatalogDialog({
  open,
  onOpenChange,
  teamId,
  existingPlays,
  onAdopted,
}: TacticCatalogDialogProps) {
  const [methodology, setMethodology] = useState<"ALL" | LibraryMethodology>(
    "ALL"
  );
  const [category, setCategory] = useState<"ALL" | TacticCategory>("ALL");
  const [selectedKey, setSelectedKey] = useState<string>(
    HANDBALL_LIBRARY_TACTIC_PLAYS[0]?.catalogKey ?? ""
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const adoptedKeys = useMemo(() => {
    const set = new Set<string>();
    for (const p of existingPlays) {
      if (p.catalogKey) set.add(p.catalogKey);
    }
    return set;
  }, [existingPlays]);

  const filteredPlays = useMemo(() => {
    return HANDBALL_LIBRARY_TACTIC_PLAYS.filter((p) => {
      if (methodology !== "ALL" && p.methodology !== methodology) return false;
      if (category !== "ALL" && p.category !== category) return false;
      return true;
    });
  }, [methodology, category]);

  const activePlay: LibraryTacticPlay | null = useMemo(() => {
    return (
      filteredPlays.find((p) => p.catalogKey === selectedKey) ??
      filteredPlays[0] ??
      null
    );
  }, [filteredPlays, selectedKey]);

  async function handleAdopt(forceCopy = false) {
    if (!activePlay) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/v1/teams/${encodeURIComponent(teamId)}/tactics/library/adopt`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            catalogKey: activePlay.catalogKey,
            forceCopy,
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setError(
          data?.error?.message || "Vorlage konnte nicht übernommen werden."
        );
        return;
      }
      onAdopted(data.play as TacticPlayDTO, Boolean(data.alreadyExisted));
      onOpenChange(false);
    } catch {
      setError("Netzwerkfehler bei der Übernahme.");
    } finally {
      setSubmitting(false);
    }
  }

  const isAlreadyAdopted = activePlay
    ? adoptedKeys.has(activePlay.catalogKey)
    : false;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-primary" />
            Playbook Vorlagen-Katalog ({HANDBALL_LIBRARY_TACTIC_PLAYS.length})
          </DialogTitle>
          <DialogDescription>
            Standard-Auslösehandlungen, Abwehrsysteme (6:0, 5:1, 3:2:1),
            7-gegen-6 &amp; Gegenstoß – animiert ansehen und bei Bedarf ins
            eigene Playbook übernehmen.
          </DialogDescription>
        </DialogHeader>

        {/* Filterzeile */}
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <FilterChips<"ALL" | LibraryMethodology>
            ariaLabel="Handball-Schule filtern"
            value={methodology}
            onChange={setMethodology}
            options={[
              { value: "ALL", label: "Alle" },
              ...LIBRARY_METHODOLOGY_ORDER.map((m) => ({
                value: m,
                label: LIBRARY_METHODOLOGY_LABELS[m],
              })),
            ]}
          />
          <SelectNative
            aria-label="Playbook-Kategorie filtern"
            value={category}
            onChange={(e) =>
              setCategory(e.target.value as "ALL" | TacticCategory)
            }
            className="h-9 text-xs sm:w-52"
          >
            <option value="ALL">Alle Kategorien</option>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {TACTIC_CATEGORY_LABELS[c]}
              </option>
            ))}
          </SelectNative>
        </div>

        {/* Zweispaltig: Liste links, animierte Vorschau rechts */}
        <div className="grid gap-4 lg:grid-cols-12">
          <div className="lg:col-span-5 space-y-2 max-h-[420px] overflow-y-auto pr-1">
            {filteredPlays.map((p) => {
              const selected = activePlay?.catalogKey === p.catalogKey;
              const adopted = adoptedKeys.has(p.catalogKey);
              return (
                <button
                  key={p.catalogKey}
                  type="button"
                  onClick={() => setSelectedKey(p.catalogKey)}
                  className={cn(
                    "w-full rounded-xl border p-3 text-left transition-colors cursor-pointer space-y-1",
                    selected
                      ? "border-primary bg-primary/5"
                      : "border-border bg-card hover:bg-muted/40"
                  )}
                >
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge variant="secondary" className="text-[10px]">
                      {LIBRARY_METHODOLOGY_SHORT_LABELS[p.methodology]}
                    </Badge>
                    <Badge variant="outline" className="text-[10px]">
                      {TACTIC_CATEGORY_LABELS[p.category]}
                    </Badge>
                    {adopted && (
                      <Badge variant="fit" className="text-[10px] gap-0.5">
                        <CheckCircle2 className="h-2.5 w-2.5" />
                        Im Playbook
                      </Badge>
                    )}
                  </div>
                  <p className="text-xs font-bold text-foreground leading-snug">
                    {p.title}
                  </p>
                </button>
              );
            })}
            {filteredPlays.length === 0 && (
              <p className="text-xs text-muted-foreground p-3">
                Keine Vorlage in dieser Filterkombination.
              </p>
            )}
          </div>

          <div className="lg:col-span-7 space-y-3">
            {activePlay && (
              <>
                <DrillDiagramViewer
                  key={activePlay.catalogKey}
                  courtMode={activePlay.courtMode}
                  diagramData={activePlay.boardData}
                  variant="interactive"
                  title={activePlay.title}
                />

                <div className="space-y-1.5 text-xs">
                  <p className="font-bold text-sm text-foreground">
                    {activePlay.title}
                  </p>
                  <p className="text-muted-foreground leading-relaxed">
                    {activePlay.description}
                  </p>
                  <p className="rounded-lg border border-border bg-muted/30 px-2.5 py-2 text-[11px] text-foreground">
                    <strong className="text-primary">Coaching-Hinweis: </strong>
                    {activePlay.coachingPoints}
                  </p>
                </div>
              </>
            )}
          </div>
        </div>

        {error && (
          <p role="alert" className="text-xs font-medium text-destructive">
            {error}
          </p>
        )}

        <div className="flex items-center justify-end gap-2 border-t border-border pt-3">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
          >
            Schließen
          </Button>
          {activePlay &&
            (isAlreadyAdopted ? (
              <Button
                type="button"
                variant="outline"
                disabled={submitting}
                onClick={() => void handleAdopt(true)}
              >
                {submitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Copy className="h-4 w-4" />
                )}
                Als weitere Kopie übernehmen
              </Button>
            ) : (
              <Button
                type="button"
                disabled={submitting}
                onClick={() => void handleAdopt(false)}
              >
                {submitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Download className="h-4 w-4" />
                )}
                Ins Playbook übernehmen
              </Button>
            ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
