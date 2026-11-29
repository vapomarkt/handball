"use client";

import { useEffect, useId, useMemo, useState } from "react";
import { Pause, Play, SkipBack, SkipForward } from "lucide-react";
import {
  CourtArrowMarkerDefs,
  DrawingElement,
  HandballCourtBackground,
  TokenElement,
} from "@/components/tactics/tactic-svg-elements";
import { Button } from "@/components/ui/button";
import type { CourtMode, TacticBoardData } from "@/domain/schemas/tactic";
import { interpolateKeyframeTokens } from "@/domain/services/tactic-presets";
import { cn } from "@/lib/utils";

interface DrillDiagramViewerProps {
  courtMode: CourtMode;
  diagramData: TacticBoardData;
  /** `thumbnail` = kompaktes statisches Vorschau-SVG (Karten & A4-Druck); `interactive` = Schritt-Animation */
  variant?: "thumbnail" | "interactive";
  title?: string;
  className?: string;
}

export function DrillDiagramViewer({
  courtMode,
  diagramData,
  variant = "interactive",
  title,
  className,
}: DrillDiagramViewerProps) {
  const reactId = useId().replace(/:/g, "");
  const markerPrefix = `ddv-${reactId}-`;

  const keyframes = diagramData.keyframes;
  const totalSteps = keyframes.length;

  const [stepIndex, setStepIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [progress, setProgress] = useState(0);

  const safeStepIndex = Math.min(stepIndex, Math.max(0, totalSteps - 1));
  const currentFrame = keyframes[safeStepIndex];
  const nextFrame =
    safeStepIndex + 1 < totalSteps ? keyframes[safeStepIndex + 1] : null;

  useEffect(() => {
    if (variant !== "interactive" || !isPlaying || totalSteps <= 1) {
      return;
    }

    let frameId = 0;
    let startTs = 0;
    const duration = currentFrame?.durationMs ?? 1500;

    const tick = (now: number) => {
      if (!startTs) startTs = now;
      const elapsed = now - startTs;
      const p = Math.min(1, elapsed / duration);
      setProgress(p);

      if (p >= 1) {
        if (safeStepIndex + 1 < totalSteps) {
          setStepIndex((idx) => idx + 1);
          setProgress(0);
        } else {
          setStepIndex(0);
          setProgress(0);
          setIsPlaying(false);
        }
        return;
      }

      frameId = requestAnimationFrame(tick);
    };

    frameId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frameId);
  }, [variant, isPlaying, safeStepIndex, totalSteps, currentFrame?.durationMs]);

  const renderedTokens = useMemo(() => {
    if (!currentFrame) return [];
    if (variant === "interactive" && isPlaying && nextFrame && progress > 0) {
      return interpolateKeyframeTokens(currentFrame, nextFrame, progress);
    }
    return currentFrame.tokens;
  }, [variant, isPlaying, currentFrame, nextFrame, progress]);

  if (!currentFrame) return null;

  const svgContent = (
    <svg
      viewBox="0 0 1000 1000"
      role="img"
      aria-label={
        title
          ? `Handballfeld-Aufbauskizze: ${title}`
          : "Handballfeld-Aufbauskizze"
      }
      className={cn(
        "block h-full w-full select-none",
        variant === "thumbnail" ? "rounded-lg" : "rounded-xl"
      )}
    >
      <CourtArrowMarkerDefs prefix={markerPrefix} />
      <HandballCourtBackground courtMode={courtMode} />

      {/* Zonen zuerst rendern, damit Linien und Figuren klar darüber liegen */}
      {currentFrame.drawings
        .filter((d) => d.kind === "ZONE")
        .map((d) => (
          <DrawingElement
            key={d.id}
            drawing={d}
            markerIdPrefix={markerPrefix}
          />
        ))}
      {currentFrame.drawings
        .filter((d) => d.kind !== "ZONE")
        .map((d) => (
          <DrawingElement
            key={d.id}
            drawing={d}
            markerIdPrefix={markerPrefix}
          />
        ))}

      {renderedTokens.map((token) => (
        <TokenElement
          key={token.id}
          token={token}
          isSelected={false}
          interactiveMode="NONE"
        />
      ))}
    </svg>
  );

  if (variant === "thumbnail") {
    return (
      <div
        className={cn(
          "aspect-square overflow-hidden rounded-lg border border-border/80 bg-[#134e6f]",
          className
        )}
      >
        {svgContent}
      </div>
    );
  }

  return (
    <div className={cn("space-y-2.5", className)}>
      <div className="mx-auto aspect-square w-full max-w-[380px] overflow-hidden rounded-xl border border-border bg-[#134e6f] shadow-xs">
        {svgContent}
      </div>

      {/* Schritt-Steuerung & Erklärung */}
      <div className="rounded-xl border border-border bg-muted/30 px-3 py-2.5 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-xs font-bold text-foreground truncate">
              {currentFrame.label}
            </p>
            {currentFrame.notes && (
              <p className="text-[11px] text-muted-foreground leading-snug">
                {currentFrame.notes}
              </p>
            )}
          </div>

          {totalSteps > 1 && (
            <div className="flex items-center gap-1 shrink-0">
              <Button
                type="button"
                size="icon"
                variant="outline"
                className="h-8 w-8"
                aria-label="Vorheriger Schritt"
                onClick={() => {
                  setIsPlaying(false);
                  setProgress(0);
                  setStepIndex((i) => (i > 0 ? i - 1 : totalSteps - 1));
                }}
              >
                <SkipBack className="h-3.5 w-3.5" />
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-8 px-2.5 text-xs"
                onClick={() => {
                  if (!isPlaying && safeStepIndex >= totalSteps - 1) {
                    setStepIndex(0);
                  }
                  setProgress(0);
                  setIsPlaying((p) => !p);
                }}
              >
                {isPlaying ? (
                  <>
                    <Pause className="h-3.5 w-3.5 text-primary" />
                    Stopp
                  </>
                ) : (
                  <>
                    <Play className="h-3.5 w-3.5 text-primary" />
                    Ablauf
                  </>
                )}
              </Button>
              <Button
                type="button"
                size="icon"
                variant="outline"
                className="h-8 w-8"
                aria-label="Nächster Schritt"
                onClick={() => {
                  setIsPlaying(false);
                  setProgress(0);
                  setStepIndex((i) => (i + 1) % totalSteps);
                }}
              >
                <SkipForward className="h-3.5 w-3.5" />
              </Button>
            </div>
          )}
        </div>

        {/* Kompakte Legende + Schrittpunkte */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-1.5 text-[10px] text-muted-foreground">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
            <span className="inline-flex items-center gap-1">
              <span className="inline-block h-2 w-2 rounded-full bg-[#d95d24]" />
              Angriff
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="inline-block h-2 w-2 rounded-full bg-[#0f172a] border border-white/60" />
              Abwehr
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="inline-block h-0.5 w-3 bg-foreground" />
              Lauf
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="inline-block h-0.5 w-3 border-t-2 border-dashed border-amber-400" />
              Pass
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="inline-block h-0.5 w-3 bg-red-500" />
              Wurf
            </span>
          </div>
          {totalSteps > 1 && (
            <span className="font-mono font-semibold text-foreground">
              Schritt {safeStepIndex + 1} / {totalSteps}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
