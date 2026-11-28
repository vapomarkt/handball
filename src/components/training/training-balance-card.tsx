"use client";

import { useState } from "react";
import { BarChart3, ChevronDown, ChevronUp, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import {
  TRAINING_PHASE_LABELS,
  type TrainingPhaseType,
} from "@/domain/schemas/training";
import type { TrainingBalanceSummary } from "@/domain/services/training-helpers";

const PHASE_BAR_COLORS: Record<TrainingPhaseType, string> = {
  WARMUP: "bg-sky-500",
  TECHNIQUE: "bg-indigo-500",
  TACTICS: "bg-primary",
  GAME_FORM: "bg-emerald-500",
  COOLDOWN: "bg-slate-400",
};

interface TrainingBalanceCardProps {
  balance: TrainingBalanceSummary;
}

export function TrainingBalanceCard({ balance }: TrainingBalanceCardProps) {
  const [expanded, setExpanded] = useState(false);

  if (balance.sessionsAnalyzed === 0) return null;

  return (
    <Card>
      <CardContent className="p-3.5 space-y-3">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
          className="flex w-full items-center justify-between gap-2 text-left cursor-pointer"
        >
          <div className="flex items-center gap-2 min-w-0">
            <BarChart3 className="h-4 w-4 text-primary shrink-0" />
            <span className="text-sm font-bold truncate">
              Themen-Balance (letzte {Math.round(balance.windowDays / 7)} Wochen)
            </span>
            <span className="text-xs text-muted-foreground hidden sm:inline">
              · {balance.sessionsAnalyzed} Einheiten · Ø {balance.averageMinutes}{" "}
              Min.
            </span>
          </div>
          {expanded ? (
            <ChevronUp className="h-4 w-4 text-muted-foreground shrink-0" />
          ) : (
            <ChevronDown className="h-4 w-4 text-muted-foreground shrink-0" />
          )}
        </button>

        {/* Kompakter Phasen-Verteilungsbalken (immer auf 1 Blick scanbar) */}
        <div className="h-2.5 w-full overflow-hidden rounded-full bg-muted flex">
          {balance.phaseDistribution
            .filter((p) => p.percentage > 0)
            .map((p) => (
              <div
                key={p.phase}
                style={{ width: `${p.percentage}%` }}
                title={`${TRAINING_PHASE_LABELS[p.phase]}: ${p.minutes} Min. (${p.percentage}%)`}
                className={PHASE_BAR_COLORS[p.phase]}
              />
            ))}
        </div>

        {expanded && (
          <div className="space-y-3 pt-1">
            <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs">
              {balance.phaseDistribution
                .filter((p) => p.minutes > 0)
                .map((p) => (
                  <span
                    key={p.phase}
                    className="inline-flex items-center gap-1.5 text-muted-foreground"
                  >
                    <span
                      className={`h-2.5 w-2.5 rounded-full ${PHASE_BAR_COLORS[p.phase]}`}
                    />
                    <span className="font-medium text-foreground">
                      {TRAINING_PHASE_LABELS[p.phase]}
                    </span>
                    <span className="font-mono">{p.percentage}%</span>
                  </span>
                ))}
            </div>

            {balance.topTags.length > 0 && (
              <div className="space-y-1">
                <p className="text-xs font-semibold text-muted-foreground">
                  Trainierte Schwerpunkte
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {balance.topTags.map((t) => (
                    <Badge key={t.tag} variant="secondary" className="gap-1">
                      <span>{t.tag}</span>
                      <span className="font-mono text-muted-foreground">
                        {t.count}×
                      </span>
                    </Badge>
                  ))}
                </div>
              </div>
            )}

            {balance.neglectedCoreTags.length > 0 && (
              <p className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                <Sparkles className="h-3.5 w-3.5 text-primary shrink-0" />
                <span>
                  Länger nicht im Fokus:{" "}
                  <strong className="text-foreground">
                    {balance.neglectedCoreTags.join(", ")}
                  </strong>
                </span>
              </p>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
