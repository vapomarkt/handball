"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronDown,
  Circle,
  CopyPlus,
  Crosshair,
  Eraser,
  Eye,
  EyeOff,
  Hand,
  HelpCircle,
  LayoutTemplate,
  Maximize2,
  Minimize2,
  MoreHorizontal,
  MoveRight,
  Pause,
  Play,
  Plus,
  Redo2,
  Repeat,
  Shield,
  SkipBack,
  SkipForward,
  SquareDashed,
  Target,
  Trash2,
  Triangle,
  Undo2,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  DRAWING_KIND_LABELS,
  type CourtMode,
  type DrawingKind,
  type TacticBoardData,
  type TacticDrawing,
  type TacticKeyframe,
  type TacticToken,
  type TokenKind,
} from "@/domain/schemas/tactic";
import {
  addTokenToFrame,
  clampBoardCoord,
  clearDrawingsInFrame,
  cloneSnapshot,
  createInitialHistory,
  deleteStepAt,
  findFreeTokenPosition,
  hasUserContentOnBoard,
  insertStepAfter,
  moveStep,
  pushHistorySnapshot,
  redoHistory,
  removeDrawingFromFrame,
  removeTokenFromFrame,
  undoHistory,
  updateDrawingInFrame,
  updateTokenInFrame,
  type BoardHistoryState,
  type BoardSnapshot,
} from "@/domain/services/tactic-board-history";
import {
  createFormationPreset,
  HANDBALL_PRESET_OPTIONS,
  interpolateKeyframeTokens,
  type HandballPresetType,
} from "@/domain/services/tactic-presets";
import { cn } from "@/lib/utils";
import { TacticHelpDialog } from "./tactic-help-dialog";
import {
  DEFAULT_ZONE_COLOR,
  DrawingElement,
  DrawingHandlesOverlay,
  HandballCourtBackground,
  PreviousStepGhostLayer,
  TokenElement,
  ZONE_COLOR_OPTIONS,
  type DrawingHandleKind,
  type SvgInteractiveMode,
} from "./tactic-svg-elements";

type BoardTool = "SELECT" | DrawingKind | "ERASE";

type SelectedItem =
  | { type: "token"; id: string }
  | { type: "drawing"; id: string }
  | null;

type ActiveDrag =
  | {
      kind: "token";
      id: string;
      startSvgX: number;
      startSvgY: number;
      origX: number;
      origY: number;
      snapshotBefore: BoardSnapshot;
      moved: boolean;
    }
  | {
      kind: "drawing-move";
      id: string;
      startSvgX: number;
      startSvgY: number;
      origDrawing: TacticDrawing;
      snapshotBefore: BoardSnapshot;
      moved: boolean;
    }
  | {
      kind: "drawing-handle";
      id: string;
      handle: DrawingHandleKind;
      origDrawing: TacticDrawing;
      snapshotBefore: BoardSnapshot;
      moved: boolean;
    };

interface HandballCourtBoardProps {
  courtMode: CourtMode;
  boardData: TacticBoardData;
  editable: boolean;
  onChange?: (next: { courtMode: CourtMode; boardData: TacticBoardData }) => void;
}

const TOOL_BUTTONS: Array<{
  id: BoardTool;
  label: string;
  hint: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    id: "SELECT",
    label: "Bewegen",
    hint: "Spieler ziehen oder auf Zonen, Pfeile & Figuren tippen, um sie anzupassen oder zu entfernen.",
    icon: Hand,
  },
  {
    id: "RUN",
    label: "Laufweg",
    hint: "Auf dem Feld ziehen, um einen Laufweg (weißer Pfeil) einzuzeichnen.",
    icon: MoveRight,
  },
  {
    id: "PASS",
    label: "Passweg",
    hint: "Auf dem Feld ziehen, um einen Passweg (gestrichelter Pfeil) einzuzeichnen.",
    icon: ArrowUpRight,
  },
  {
    id: "SCREEN",
    label: "Sperre",
    hint: "Auf dem Feld ziehen, um eine Sperre / einen Block einzuzeichnen.",
    icon: Shield,
  },
  {
    id: "SHOT",
    label: "Wurf",
    hint: "Auf dem Feld ziehen, um einen Wurf aufs Tor (roter Pfeil) einzuzeichnen.",
    icon: Target,
  },
  {
    id: "ZONE",
    label: "Zone",
    hint: "Ein Rechteck auf dem Feld aufziehen, um eine Zone zu markieren.",
    icon: SquareDashed,
  },
  {
    id: "ERASE",
    label: "Radiergummi",
    hint: "Tippe eine beliebige Zone, einen Pfeil oder eine Figur an, um sie sofort zu entfernen.",
    icon: Eraser,
  },
];

const LINE_DRAWING_KINDS: Array<{ kind: Exclude<DrawingKind, "ZONE">; label: string }> = [
  { kind: "RUN", label: "Laufweg" },
  { kind: "PASS", label: "Passweg" },
  { kind: "SCREEN", label: "Sperre" },
  { kind: "SHOT", label: "Wurf" },
];

const TOKEN_KIND_LABELS: Record<TokenKind, string> = {
  ATTACKER: "Angreifer",
  DEFENDER: "Abwehrspieler",
  GOALKEEPER: "Torwart",
  BALL: "Ball",
  CONE: "Hütchen",
};

function describeDrawing(kind: DrawingKind): string {
  return kind === "ZONE" ? "Zone" : DRAWING_KIND_LABELS[kind];
}

let boardElementIdSeq = 0;
function createBoardElementId(prefix: string): string {
  boardElementIdSeq += 1;
  return `${prefix}-${Date.now()}-${boardElementIdSeq}`;
}

export function HandballCourtBoard({
  courtMode,
  boardData,
  editable,
  onChange,
}: HandballCourtBoardProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [tool, setTool] = useState<BoardTool>("SELECT");
  const [zoneColor, setZoneColor] = useState<string>(DEFAULT_ZONE_COLOR);
  const [activeFrameIdx, setActiveFrameIdx] = useState(0);
  const [selectedItem, setSelectedItem] = useState<SelectedItem>(null);
  const [showGhost, setShowGhost] = useState(true);
  const [helpOpen, setHelpOpen] = useState(false);
  const [pendingPreset, setPendingPreset] = useState<HandballPresetType | null>(null);

  // Playback State
  const [isPlaying, setIsPlaying] = useState(false);
  const [loop, setLoop] = useState(true);
  const [speed, setSpeed] = useState<0.5 | 1 | 1.5>(1);
  const [fullscreen, setFullscreen] = useState(false);
  const [animatedTokens, setAnimatedTokens] = useState<TacticToken[] | null>(
    null
  );
  const [animSegmentIdx, setAnimSegmentIdx] = useState(0);

  // Undo / Redo History & Feedback
  const [history, setHistory] = useState<BoardHistoryState>(createInitialHistory);
  const [actionBanner, setActionBanner] = useState<{
    message: string;
    canUndo: boolean;
  } | null>(null);
  const bannerTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Dragging & Drawing State
  const activeDragRef = useRef<ActiveDrag | null>(null);
  const textEditStartRef = useRef<{
    snapshot: BoardSnapshot;
    initialValue: string;
    label: string;
  } | null>(null);
  const [draftDrawing, setDraftDrawing] = useState<TacticDrawing | null>(null);

  const safeIdx = Math.min(activeFrameIdx, boardData.keyframes.length - 1);
  const currentFrame: TacticKeyframe = boardData.keyframes[safeIdx];
  const previousFrame: TacticKeyframe | null =
    safeIdx > 0 ? boardData.keyframes[safeIdx - 1] : null;

  // Berechnete gültige Auswahl (fällt automatisch auf null zurück, wenn das Element nicht mehr existiert)
  const selectedToken = useMemo(() => {
    if (!editable || isPlaying || selectedItem?.type !== "token") return null;
    return currentFrame.tokens.find((t) => t.id === selectedItem.id) ?? null;
  }, [editable, isPlaying, selectedItem, currentFrame.tokens]);

  const selectedDrawing = useMemo(() => {
    if (!editable || isPlaying || selectedItem?.type !== "drawing") return null;
    return currentFrame.drawings.find((d) => d.id === selectedItem.id) ?? null;
  }, [editable, isPlaying, selectedItem, currentFrame.drawings]);

  const showBanner = (message: string, canUndo = true) => {
    setActionBanner({ message, canUndo });
    if (bannerTimerRef.current) {
      clearTimeout(bannerTimerRef.current);
    }
    bannerTimerRef.current = setTimeout(() => {
      setActionBanner(null);
    }, 6000);
  };

  useEffect(() => {
    return () => {
      if (bannerTimerRef.current) {
        clearTimeout(bannerTimerRef.current);
      }
    };
  }, []);

  const currentSnapshot = (): BoardSnapshot => ({
    courtMode,
    boardData,
    activeFrameIdx: safeIdx,
  });

  const emitChange = (nextMode: CourtMode, nextData: TacticBoardData) => {
    onChange?.({ courtMode: nextMode, boardData: nextData });
  };

  const commitWithHistory = (
    nextMode: CourtMode,
    nextData: TacticBoardData,
    actionLabel: string,
    options?: { nextFrameIdx?: number; bannerMessage?: string }
  ) => {
    const snap = currentSnapshot();
    setHistory((prev) => pushHistorySnapshot(prev, snap, actionLabel));
    emitChange(nextMode, nextData);
    if (options?.nextFrameIdx !== undefined) {
      setActiveFrameIdx(options.nextFrameIdx);
    }
    if (options?.bannerMessage) {
      showBanner(options.bannerMessage, true);
    }
  };

  const handleUndo = () => {
    if (!editable) return;
    setIsPlaying(false);
    setAnimatedTokens(null);
    const transition = undoHistory(history, currentSnapshot());
    if (!transition) return;
    setHistory(transition.history);
    emitChange(transition.restored.courtMode, transition.restored.boardData);
    setActiveFrameIdx(transition.restored.activeFrameIdx);
    showBanner(`Rückgängig: ${transition.label}`, transition.history.past.length > 0);
  };

  const handleRedo = () => {
    if (!editable) return;
    setIsPlaying(false);
    setAnimatedTokens(null);
    const transition = redoHistory(history, currentSnapshot());
    if (!transition) return;
    setHistory(transition.history);
    emitChange(transition.restored.courtMode, transition.restored.boardData);
    setActiveFrameIdx(transition.restored.activeFrameIdx);
    showBanner(`Wiederhergestellt: ${transition.label}`, true);
  };

  const handleDeleteSelected = () => {
    if (!editable || isPlaying) return;
    if (selectedDrawing) {
      const name = describeDrawing(selectedDrawing.kind);
      const nextData = removeDrawingFromFrame(boardData, safeIdx, selectedDrawing.id);
      setSelectedItem(null);
      commitWithHistory(courtMode, nextData, `${name} entfernt`, {
        bannerMessage: `${name} entfernt.`,
      });
      return;
    }
    if (selectedToken) {
      const name = selectedToken.label
        ? `${TOKEN_KIND_LABELS[selectedToken.kind]} „${selectedToken.label}“`
        : TOKEN_KIND_LABELS[selectedToken.kind];
      const nextData = removeTokenFromFrame(boardData, safeIdx, selectedToken.id);
      setSelectedItem(null);
      commitWithHistory(courtMode, nextData, `${name} entfernt`, {
        bannerMessage: `${name} entfernt.`,
      });
    }
  };

  // Tastenkürzel für PC/Laptop (ignoriert, wenn Fokus in Textfeldern liegt)
  const keydownHandlerRef = useRef<(e: KeyboardEvent) => void>(() => {});
  useEffect(() => {
    keydownHandlerRef.current = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTextField =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);
      if (isTextField) return;

      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) {
          handleRedo();
        } else {
          handleUndo();
        }
        return;
      }
      if (mod && e.key.toLowerCase() === "y") {
        e.preventDefault();
        handleRedo();
        return;
      }
      if ((e.key === "Delete" || e.key === "Backspace") && (selectedDrawing || selectedToken)) {
        e.preventDefault();
        handleDeleteSelected();
        return;
      }
      if (e.key === "Escape") {
        if (selectedItem) {
          setSelectedItem(null);
        } else if (tool !== "SELECT") {
          setTool("SELECT");
        } else if (fullscreen) {
          setFullscreen(false);
        }
      }
    };
  });

  useEffect(() => {
    if (!editable) return;
    const onKeyDown = (e: KeyboardEvent) => keydownHandlerRef.current(e);
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [editable]);

  // 60fps Keyframe-Animation via requestAnimationFrame
  useEffect(() => {
    if (!isPlaying || boardData.keyframes.length < 2) {
      return;
    }

    let rafId = 0;
    let segmentIndex = safeIdx >= boardData.keyframes.length - 1 ? 0 : safeIdx;
    let segmentStart = performance.now();

    const tick = (now: number) => {
      const fromFrame = boardData.keyframes[segmentIndex];
      const toFrame = boardData.keyframes[segmentIndex + 1];
      if (!fromFrame || !toFrame) {
        setIsPlaying(false);
        setAnimatedTokens(null);
        return;
      }

      const duration = Math.max(300, fromFrame.durationMs / speed);
      const progress = (now - segmentStart) / duration;

      if (progress >= 1) {
        const nextSeg = segmentIndex + 1;
        if (nextSeg >= boardData.keyframes.length - 1) {
          if (loop) {
            segmentIndex = 0;
            segmentStart = now;
            setAnimSegmentIdx(0);
            setAnimatedTokens(
              interpolateKeyframeTokens(
                boardData.keyframes[0],
                boardData.keyframes[1],
                0
              )
            );
          } else {
            setActiveFrameIdx(boardData.keyframes.length - 1);
            setIsPlaying(false);
            setAnimatedTokens(null);
            return;
          }
        } else {
          segmentIndex = nextSeg;
          segmentStart = now;
          setAnimSegmentIdx(segmentIndex);
        }
      } else {
        setAnimSegmentIdx(segmentIndex);
        setAnimatedTokens(
          interpolateKeyframeTokens(fromFrame, toFrame, progress)
        );
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, boardData.keyframes, speed, loop, safeIdx]);

  const toSvgCoords = (e: React.PointerEvent<SVGElement>) => {
    const svg = svgRef.current;
    if (!svg) return { x: 500, y: 500 };
    const rect = svg.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 1000;
    const y = ((e.clientY - rect.top) / rect.height) * 1000;
    return { x: clampBoardCoord(x), y: clampBoardCoord(y) };
  };

  const updateCurrentFrameDirect = (
    updater: (frame: TacticKeyframe) => TacticKeyframe
  ) => {
    const nextFrames = boardData.keyframes.map((f, idx) =>
      idx === safeIdx ? updater(f) : f
    );
    emitChange(courtMode, { ...boardData, keyframes: nextFrames });
  };

  const handleSelectTool = (nextTool: BoardTool) => {
    setTool(nextTool);
    if (nextTool !== "SELECT") {
      setSelectedItem(null);
    }
  };

  const handleBoardPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!editable || isPlaying) return;

    // Klick auf freien Spielfeld-Hintergrund hebt Auswahl auf
    if (tool === "SELECT") {
      setSelectedItem(null);
      return;
    }

    if (tool === "ERASE") return;

    e.currentTarget.setPointerCapture(e.pointerId);
    const { x, y } = toSvgCoords(e);
    setDraftDrawing({
      id: createBoardElementId("dr"),
      kind: tool,
      x1: x,
      y1: y,
      x2: x,
      y2: y,
      ...(tool === "ZONE" ? { color: zoneColor } : {}),
    });
  };

  const handleTokenPointerDown = (
    token: TacticToken,
    e: React.PointerEvent<SVGGElement>
  ) => {
    if (!editable || isPlaying) return;
    if (tool === "ERASE") {
      e.stopPropagation();
      const name = token.label
        ? `${TOKEN_KIND_LABELS[token.kind]} „${token.label}“`
        : TOKEN_KIND_LABELS[token.kind];
      const nextData = removeTokenFromFrame(boardData, safeIdx, token.id);
      if (selectedItem?.type === "token" && selectedItem.id === token.id) {
        setSelectedItem(null);
      }
      commitWithHistory(courtMode, nextData, `${name} entfernt`, {
        bannerMessage: `${name} entfernt.`,
      });
      return;
    }

    if (tool !== "SELECT") return;
    e.stopPropagation();
    svgRef.current?.setPointerCapture(e.pointerId);
    const { x, y } = toSvgCoords(e);
    setSelectedItem({ type: "token", id: token.id });
    activeDragRef.current = {
      kind: "token",
      id: token.id,
      startSvgX: x,
      startSvgY: y,
      origX: token.x,
      origY: token.y,
      snapshotBefore: cloneSnapshot(currentSnapshot()),
      moved: false,
    };
  };

  const handleDrawingPointerDown = (
    drawing: TacticDrawing,
    e: React.PointerEvent<SVGGElement>
  ) => {
    if (!editable || isPlaying) return;
    if (tool === "ERASE") {
      e.stopPropagation();
      const name = describeDrawing(drawing.kind);
      const nextData = removeDrawingFromFrame(boardData, safeIdx, drawing.id);
      if (selectedItem?.type === "drawing" && selectedItem.id === drawing.id) {
        setSelectedItem(null);
      }
      commitWithHistory(courtMode, nextData, `${name} entfernt`, {
        bannerMessage: `${name} entfernt.`,
      });
      return;
    }

    if (tool !== "SELECT") return;
    e.stopPropagation();
    svgRef.current?.setPointerCapture(e.pointerId);
    const { x, y } = toSvgCoords(e);
    setSelectedItem({ type: "drawing", id: drawing.id });
    activeDragRef.current = {
      kind: "drawing-move",
      id: drawing.id,
      startSvgX: x,
      startSvgY: y,
      origDrawing: { ...drawing },
      snapshotBefore: cloneSnapshot(currentSnapshot()),
      moved: false,
    };
  };

  const handleDrawingHandlePointerDown = (
    drawing: TacticDrawing,
    handle: DrawingHandleKind,
    e: React.PointerEvent<SVGGElement>
  ) => {
    if (!editable || isPlaying || tool !== "SELECT") return;
    e.stopPropagation();
    svgRef.current?.setPointerCapture(e.pointerId);
    activeDragRef.current = {
      kind: "drawing-handle",
      id: drawing.id,
      handle,
      origDrawing: { ...drawing },
      snapshotBefore: cloneSnapshot(currentSnapshot()),
      moved: false,
    };
  };

  const handleBoardPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!editable || isPlaying) return;

    const drag = activeDragRef.current;
    if (drag) {
      const { x, y } = toSvgCoords(e);

      if (drag.kind === "token") {
        const dx = x - drag.startSvgX;
        const dy = y - drag.startSvgY;
        if (!drag.moved && Math.hypot(dx, dy) < 5) return;
        drag.moved = true;
        const nextX = clampBoardCoord(drag.origX + dx);
        const nextY = clampBoardCoord(drag.origY + dy);
        emitChange(
          courtMode,
          updateTokenInFrame(boardData, safeIdx, drag.id, (t) => ({
            ...t,
            x: nextX,
            y: nextY,
          }))
        );
        return;
      }

      if (drag.kind === "drawing-move") {
        const rawDx = x - drag.startSvgX;
        const rawDy = y - drag.startSvgY;
        if (!drag.moved && Math.hypot(rawDx, rawDy) < 5) return;
        drag.moved = true;

        const minX = Math.min(drag.origDrawing.x1, drag.origDrawing.x2);
        const maxX = Math.max(drag.origDrawing.x1, drag.origDrawing.x2);
        const minY = Math.min(drag.origDrawing.y1, drag.origDrawing.y2);
        const maxY = Math.max(drag.origDrawing.y1, drag.origDrawing.y2);
        const dx = Math.max(15 - minX, Math.min(985 - maxX, Math.round(rawDx)));
        const dy = Math.max(15 - minY, Math.min(985 - maxY, Math.round(rawDy)));

        emitChange(
          courtMode,
          updateDrawingInFrame(boardData, safeIdx, drag.id, (d) => ({
            ...d,
            x1: drag.origDrawing.x1 + dx,
            y1: drag.origDrawing.y1 + dy,
            x2: drag.origDrawing.x2 + dx,
            y2: drag.origDrawing.y2 + dy,
          }))
        );
        return;
      }

      if (drag.kind === "drawing-handle") {
        drag.moved = true;
        const orig = drag.origDrawing;
        emitChange(
          courtMode,
          updateDrawingInFrame(boardData, safeIdx, drag.id, (d) => {
            if (orig.kind === "ZONE") {
              const minX = Math.min(orig.x1, orig.x2);
              const maxX = Math.max(orig.x1, orig.x2);
              const minY = Math.min(orig.y1, orig.y2);
              const maxY = Math.max(orig.y1, orig.y2);
              if (drag.handle === "nw") {
                return { ...d, x1: x, y1: y, x2: maxX, y2: maxY };
              }
              if (drag.handle === "ne") {
                return { ...d, x1: minX, y1: y, x2: x, y2: maxY };
              }
              if (drag.handle === "sw") {
                return { ...d, x1: x, y1: minY, x2: maxX, y2: y };
              }
              return { ...d, x1: minX, y1: minY, x2: x, y2: y };
            }

            if (drag.handle === "start") {
              return { ...d, x1: x, y1: y };
            }
            return { ...d, x2: x, y2: y };
          })
        );
        return;
      }
    }

    if (draftDrawing) {
      const { x, y } = toSvgCoords(e);
      setDraftDrawing((prev) => (prev ? { ...prev, x2: x, y2: y } : null));
    }
  };

  const handleBoardPointerUp = () => {
    const drag = activeDragRef.current;
    if (drag) {
      activeDragRef.current = null;
      if (drag.moved) {
        const label =
          drag.kind === "token"
            ? "Figur verschoben"
            : drag.kind === "drawing-move"
              ? `${describeDrawing(drag.origDrawing.kind)} verschoben`
              : `${describeDrawing(drag.origDrawing.kind)} angepasst`;
        setHistory((prev) =>
          pushHistorySnapshot(prev, drag.snapshotBefore, label)
        );
      }
      return;
    }

    if (draftDrawing) {
      const dist = Math.hypot(
        draftDrawing.x2 - draftDrawing.x1,
        draftDrawing.y2 - draftDrawing.y1
      );
      if (dist > 14) {
        const created = draftDrawing;
        const nextFrames = boardData.keyframes.map((f, idx) =>
          idx === safeIdx ? { ...f, drawings: [...f.drawings, created] } : f
        );
        const name = describeDrawing(created.kind);
        commitWithHistory(
          courtMode,
          { ...boardData, keyframes: nextFrames },
          `${name} gezeichnet`
        );
      }
      setDraftDrawing(null);
    }
  };

  const handleAddToken = (kind: TokenKind) => {
    if (!editable) return;
    setIsPlaying(false);
    setAnimatedTokens(null);

    const count = currentFrame.tokens.filter((t) => t.kind === kind).length + 1;
    const label =
      kind === "ATTACKER"
        ? `A${count}`
        : kind === "DEFENDER"
          ? `${count}`
          : kind === "GOALKEEPER"
            ? "TW"
            : "";

    const pos = findFreeTokenPosition(currentFrame.tokens, 500, 520);
    const newToken: TacticToken = {
      id: createBoardElementId(kind.toLowerCase()),
      kind,
      label,
      x: pos.x,
      y: pos.y,
    };

    const nextData = addTokenToFrame(boardData, safeIdx, newToken);
    setTool("SELECT");
    setSelectedItem({ type: "token", id: newToken.id });
    commitWithHistory(
      courtMode,
      nextData,
      `${TOKEN_KIND_LABELS[kind]} hinzugefügt`,
      {
        bannerMessage: `${TOKEN_KIND_LABELS[kind]} platziert – ziehe die Figur an die gewünschte Position.`,
      }
    );
  };

  const handleChangeSelectedZoneColor = (color: string) => {
    if (!selectedDrawing || selectedDrawing.kind !== "ZONE") return;
    setZoneColor(color);
    const nextData = updateDrawingInFrame(
      boardData,
      safeIdx,
      selectedDrawing.id,
      (d) => ({ ...d, color })
    );
    commitWithHistory(courtMode, nextData, "Zonenfarbe geändert");
  };

  const handleChangeSelectedLineKind = (kind: Exclude<DrawingKind, "ZONE">) => {
    if (!selectedDrawing || selectedDrawing.kind === "ZONE" || selectedDrawing.kind === kind) {
      return;
    }
    const nextData = updateDrawingInFrame(
      boardData,
      safeIdx,
      selectedDrawing.id,
      (d) => ({ ...d, kind })
    );
    commitWithHistory(
      courtMode,
      nextData,
      `Zu ${DRAWING_KIND_LABELS[kind]} geändert`
    );
  };

  const handleClearCurrentDrawings = () => {
    if (!editable || currentFrame.drawings.length === 0) return;
    const nextData = clearDrawingsInFrame(boardData, safeIdx);
    if (selectedItem?.type === "drawing") {
      setSelectedItem(null);
    }
    commitWithHistory(courtMode, nextData, "Alle Zeichnungen entfernt", {
      bannerMessage: "Alle Pfeile & Zonen in diesem Schritt wurden entfernt.",
    });
  };

  const handleToggleCourtMode = () => {
    if (!editable) return;
    const nextMode: CourtMode =
      courtMode === "HALF_COURT" ? "FULL_COURT" : "HALF_COURT";
    commitWithHistory(
      nextMode,
      boardData,
      nextMode === "FULL_COURT" ? "Auf Ganzfeld gewechselt" : "Auf Halbfeld gewechselt",
      {
        bannerMessage:
          nextMode === "FULL_COURT"
            ? "Auf Ganzfeld umgeschaltet."
            : "Auf Halbfeld umgeschaltet.",
      }
    );
  };

  const handleInsertStep = () => {
    if (!editable) return;
    setIsPlaying(false);
    setAnimatedTokens(null);
    const inserted = insertStepAfter(boardData, safeIdx);
    if (!inserted) return;
    setSelectedItem(null);
    setTool("SELECT");
    commitWithHistory(courtMode, inserted.boardData, "Schritt hinzugefügt", {
      nextFrameIdx: inserted.nextFrameIdx,
      bannerMessage: `Schritt ${inserted.nextFrameIdx + 1} erstellt – verschiebe jetzt die Spieler für die Animation.`,
    });
  };

  const handleDeleteCurrentStep = () => {
    if (!editable) return;
    setIsPlaying(false);
    setAnimatedTokens(null);
    const deleted = deleteStepAt(boardData, safeIdx);
    if (!deleted) return;
    setSelectedItem(null);
    commitWithHistory(
      courtMode,
      deleted.boardData,
      `Schritt „${currentFrame.label}“ gelöscht`,
      {
        nextFrameIdx: deleted.nextFrameIdx,
        bannerMessage: `Schritt „${currentFrame.label}“ gelöscht.`,
      }
    );
  };

  const handleMoveCurrentStep = (direction: -1 | 1) => {
    if (!editable) return;
    setIsPlaying(false);
    setAnimatedTokens(null);
    const moved = moveStep(boardData, safeIdx, direction);
    if (!moved) return;
    commitWithHistory(courtMode, moved.boardData, "Schritt-Reihenfolge geändert", {
      nextFrameIdx: moved.nextFrameIdx,
    });
  };

  const applyPresetConfirmed = (preset: HandballPresetType) => {
    setIsPlaying(false);
    setAnimatedTokens(null);
    setSelectedItem(null);
    setTool("SELECT");
    const created = createFormationPreset(preset);
    const presetMeta = HANDBALL_PRESET_OPTIONS.find((p) => p.id === preset);
    commitWithHistory(
      created.courtMode,
      created.boardData,
      `Vorlage „${presetMeta?.label ?? preset}“ geladen`,
      {
        nextFrameIdx: 0,
        bannerMessage: `Vorlage „${presetMeta?.label ?? preset}“ geladen.`,
      }
    );
  };

  const handleRequestPreset = (preset: HandballPresetType) => {
    if (!editable) return;
    if (hasUserContentOnBoard(boardData)) {
      setPendingPreset(preset);
      return;
    }
    applyPresetConfirmed(preset);
  };

  const beginTextEdit = (initialValue: string, label: string) => {
    textEditStartRef.current = {
      snapshot: cloneSnapshot(currentSnapshot()),
      initialValue,
      label,
    };
  };

  const finishTextEdit = (currentValue: string) => {
    const start = textEditStartRef.current;
    textEditStartRef.current = null;
    if (!start) return;
    if (start.initialValue !== currentValue) {
      setHistory((prev) => pushHistorySnapshot(prev, start.snapshot, start.label));
    }
  };

  const displayedTokens =
    isPlaying && animatedTokens ? animatedTokens : currentFrame.tokens;
  const displayedFrame =
    isPlaying && boardData.keyframes[animSegmentIdx]
      ? boardData.keyframes[animSegmentIdx]
      : currentFrame;

  const zoneDrawings = displayedFrame.drawings.filter((d) => d.kind === "ZONE");
  const lineDrawings = displayedFrame.drawings.filter((d) => d.kind !== "ZONE");

  const svgInteractiveMode: SvgInteractiveMode =
    !editable || isPlaying
      ? "NONE"
      : tool === "ERASE"
        ? "ERASE"
        : tool === "SELECT"
          ? "SELECT"
          : "NONE";

  const activeToolMeta =
    TOOL_BUTTONS.find((t) => t.id === tool) ?? TOOL_BUTTONS[0];
  const lastUndoLabel =
    history.past.length > 0 ? history.past[history.past.length - 1].label : null;
  const lastRedoLabel =
    history.future.length > 0
      ? history.future[history.future.length - 1].label
      : null;
  const pendingPresetMeta = pendingPreset
    ? HANDBALL_PRESET_OPTIONS.find((p) => p.id === pendingPreset)
    : null;

  return (
    <div
      className={cn(
        "space-y-3",
        fullscreen &&
          "fixed inset-0 z-50 bg-background p-4 sm:p-6 overflow-y-auto flex flex-col"
      )}
    >
      {/* Obere Kontrollleiste: Rückgängig/Wiederholen + klare Menüs */}
      <div className="rounded-xl border border-border bg-card p-2.5 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          {editable ? (
            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={handleUndo}
                disabled={history.past.length === 0}
                data-testid="tactic-undo-button"
                title={
                  lastUndoLabel
                    ? `Rückgängig: ${lastUndoLabel} (Strg+Z)`
                    : "Nichts zum Rückgängig machen"
                }
              >
                <Undo2 className="h-3.5 w-3.5" />
                <span>Rückgängig</span>
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={handleRedo}
                disabled={history.future.length === 0}
                data-testid="tactic-redo-button"
                title={
                  lastRedoLabel
                    ? `Wiederholen: ${lastRedoLabel} (Strg+Y)`
                    : "Nichts zum Wiederholen"
                }
              >
                <Redo2 className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Wiederholen</span>
              </Button>
            </div>
          ) : (
            <span className="text-xs font-medium text-muted-foreground px-1">
              {courtMode === "HALF_COURT" ? "Halbfeld-Ansicht" : "Ganzfeld-Ansicht"}
            </span>
          )}

          <div className="flex flex-wrap items-center gap-1.5">
            {editable && (
              <>
                {/* + Figur Dropdown */}
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button type="button" size="sm" variant="outline">
                      <Plus className="h-3.5 w-3.5" />
                      Figur
                      <ChevronDown className="h-3 w-3 opacity-70" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuLabel>Auf das Feld setzen</DropdownMenuLabel>
                    <DropdownMenuItem onSelect={() => handleAddToken("ATTACKER")}>
                      <span className="h-3.5 w-3.5 rounded-full bg-[#d95d24] ring-1 ring-border" />
                      Angreifer hinzufügen
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => handleAddToken("DEFENDER")}>
                      <span className="h-3.5 w-3.5 rounded-full bg-[#0f172a] ring-1 ring-border" />
                      Abwehrspieler hinzufügen
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => handleAddToken("GOALKEEPER")}>
                      <span className="h-3.5 w-3.5 rounded-full bg-[#0d9488] ring-1 ring-border" />
                      Torwart hinzufügen
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onSelect={() => handleAddToken("BALL")}>
                      <Circle className="h-3.5 w-3.5 fill-yellow-400 text-slate-900" />
                      Ball hinzufügen
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => handleAddToken("CONE")}>
                      <Triangle className="h-3.5 w-3.5 fill-orange-400 text-orange-600" />
                      Hütchen hinzufügen
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>

                {/* Vorlage Dropdown */}
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button type="button" size="sm" variant="outline">
                      <LayoutTemplate className="h-3.5 w-3.5" />
                      Vorlage
                      <ChevronDown className="h-3 w-3 opacity-70" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-64">
                    <DropdownMenuLabel>Aufstellungs-Vorlage laden</DropdownMenuLabel>
                    {HANDBALL_PRESET_OPTIONS.map((preset) => (
                      <DropdownMenuItem
                        key={preset.id}
                        onSelect={() => handleRequestPreset(preset.id)}
                        className="flex-col items-start gap-0.5 py-2"
                      >
                        <span className="text-xs font-semibold">{preset.label}</span>
                        <span className="text-[11px] text-muted-foreground font-normal">
                          {preset.description}
                        </span>
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>

                {/* Weitere Aktionen */}
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="px-2"
                      aria-label="Weitere Tafel-Aktionen"
                      title="Weitere Aktionen"
                    >
                      <MoreHorizontal className="h-4 w-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-64">
                    <DropdownMenuLabel>Tafel-Einstellungen</DropdownMenuLabel>
                    <DropdownMenuItem onSelect={handleToggleCourtMode}>
                      <LayoutTemplate className="h-4 w-4" />
                      {courtMode === "HALF_COURT"
                        ? "Auf Ganzfeld wechseln"
                        : "Auf Halbfeld wechseln"}
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => setShowGhost((g) => !g)}>
                      {showGhost ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                      {showGhost
                        ? "Schatten vom vorigen Schritt ausblenden"
                        : "Schatten vom vorigen Schritt anzeigen"}
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      destructive
                      disabled={currentFrame.drawings.length === 0}
                      onSelect={handleClearCurrentDrawings}
                    >
                      <Trash2 className="h-4 w-4" />
                      Alle Pfeile & Zonen hier entfernen
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>

                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="px-2"
                  onClick={() => setHelpOpen(true)}
                  aria-label="Kurzanleitung zur Taktiktafel öffnen"
                  title="Hilfe & Kurzanleitung"
                >
                  <HelpCircle className="h-4 w-4" />
                </Button>
              </>
            )}

            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="px-2"
              onClick={() => setFullscreen((f) => !f)}
              aria-label="Präsentationsmodus umschalten"
              title={
                fullscreen
                  ? "Vollbild beenden"
                  : "Präsentationsmodus (Vollbild)"
              }
            >
              {fullscreen ? (
                <Minimize2 className="h-4 w-4" />
              ) : (
                <Maximize2 className="h-4 w-4" />
              )}
            </Button>
          </div>
        </div>

        {/* Werkzeugleiste – immer klar beschriftet (auf Mobile horizontal scrollbar) */}
        {editable && (
          <div
            role="toolbar"
            aria-label="Werkzeuge für die Taktiktafel"
            className="flex items-center gap-1.5 overflow-x-auto pb-0.5 -mx-0.5 px-0.5"
          >
            {TOOL_BUTTONS.map((btn) => {
              const Icon = btn.icon;
              const active = tool === btn.id;
              const isEraser = btn.id === "ERASE";
              return (
                <button
                  key={btn.id}
                  type="button"
                  data-testid={`tactic-tool-${btn.id}`}
                  aria-pressed={active}
                  onClick={() => handleSelectTool(btn.id)}
                  className={cn(
                    "inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer",
                    active
                      ? isEraser
                        ? "bg-destructive text-destructive-foreground shadow-xs"
                        : "bg-foreground text-background shadow-xs"
                      : isEraser
                        ? "bg-muted/60 text-destructive hover:bg-destructive/10"
                        : "bg-muted/60 text-foreground hover:bg-muted"
                  )}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span>{btn.label}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Dynamische Auswahl- / Kontextleiste direkt über dem Spielfeld */}
      {editable && !isPlaying && (
        <div
          className={cn(
            "rounded-xl border px-3 py-2 text-xs transition-colors",
            selectedDrawing || selectedToken
              ? "border-primary/40 bg-primary/5"
              : tool === "ERASE"
                ? "border-destructive/40 bg-destructive/5"
                : "border-border bg-muted/40"
          )}
        >
          {selectedDrawing ? (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-foreground">
                  {describeDrawing(selectedDrawing.kind)} ausgewählt
                </span>

                {selectedDrawing.kind === "ZONE" ? (
                  <div className="flex items-center gap-1.5">
                    <span className="text-muted-foreground">Farbe:</span>
                    {ZONE_COLOR_OPTIONS.map((opt) => {
                      const activeColor =
                        (selectedDrawing.color || DEFAULT_ZONE_COLOR) === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => handleChangeSelectedZoneColor(opt.value)}
                          aria-label={`Zonenfarbe ${opt.label} (${opt.hint})`}
                          title={`${opt.label} – ${opt.hint}`}
                          className={cn(
                            "h-6 w-6 rounded-full border-2 transition-transform cursor-pointer",
                            activeColor
                              ? "border-foreground scale-110"
                              : "border-transparent opacity-80 hover:opacity-100"
                          )}
                          style={{ backgroundColor: opt.value }}
                        />
                      );
                    })}
                    <span className="hidden md:inline text-muted-foreground ml-1">
                      · Ecken ziehen zum Anpassen
                    </span>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center gap-1">
                    {LINE_DRAWING_KINDS.map((opt) => (
                      <button
                        key={opt.kind}
                        type="button"
                        onClick={() => handleChangeSelectedLineKind(opt.kind)}
                        className={cn(
                          "rounded-md px-2 py-1 text-[11px] font-semibold transition-colors cursor-pointer",
                          selectedDrawing.kind === opt.kind
                            ? "bg-foreground text-background"
                            : "bg-card border border-border text-muted-foreground hover:text-foreground"
                        )}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  variant="destructive"
                  onClick={handleDeleteSelected}
                  data-testid="tactic-delete-selected-button"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Entfernen
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setSelectedItem(null)}
                >
                  <Check className="h-3.5 w-3.5" />
                  Fertig
                </Button>
              </div>
            </div>
          ) : selectedToken ? (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-foreground">
                  {TOKEN_KIND_LABELS[selectedToken.kind]} ausgewählt
                </span>

                {(selectedToken.kind === "ATTACKER" ||
                  selectedToken.kind === "DEFENDER" ||
                  selectedToken.kind === "GOALKEEPER") && (
                  <div className="flex items-center gap-1.5">
                    <Label
                      htmlFor="tactic-token-label-input"
                      className="text-xs text-muted-foreground font-normal"
                    >
                      Kürzel:
                    </Label>
                    <Input
                      id="tactic-token-label-input"
                      value={selectedToken.label}
                      maxLength={6}
                      onFocus={() =>
                        beginTextEdit(selectedToken.label, "Kürzel geändert")
                      }
                      onBlur={(e) => finishTextEdit(e.target.value)}
                      onChange={(e) => {
                        const nextVal = e.target.value.slice(0, 6);
                        emitChange(
                          courtMode,
                          updateTokenInFrame(
                            boardData,
                            safeIdx,
                            selectedToken.id,
                            (t) => ({ ...t, label: nextVal })
                          )
                        );
                      }}
                      placeholder="z. B. RL"
                      className="h-8 w-24 text-xs font-bold"
                    />
                  </div>
                )}
              </div>

              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  variant="destructive"
                  onClick={handleDeleteSelected}
                  data-testid="tactic-delete-selected-button"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Entfernen
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setSelectedItem(null)}
                >
                  <Check className="h-3.5 w-3.5" />
                  Fertig
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={cn(
                    "font-semibold",
                    tool === "ERASE" ? "text-destructive" : "text-foreground"
                  )}
                >
                  {activeToolMeta.label}:
                </span>
                <span className="text-muted-foreground">
                  {activeToolMeta.hint}
                </span>

                {tool === "ZONE" && (
                  <div className="flex items-center gap-1.5 ml-1">
                    {ZONE_COLOR_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setZoneColor(opt.value)}
                        aria-label={`Zonenfarbe ${opt.label} wählen`}
                        title={`${opt.label} – ${opt.hint}`}
                        className={cn(
                          "h-5 w-5 rounded-full border-2 transition-transform cursor-pointer",
                          zoneColor === opt.value
                            ? "border-foreground scale-110"
                            : "border-transparent opacity-80 hover:opacity-100"
                        )}
                        style={{ backgroundColor: opt.value }}
                      />
                    ))}
                  </div>
                )}
              </div>

              {tool !== "SELECT" && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => handleSelectTool("SELECT")}
                >
                  <Hand className="h-3.5 w-3.5" />
                  Fertig (Bewegen)
                </Button>
              )}
            </div>
          )}
        </div>
      )}

      {/* Dezentes Feedback-Banner mit 1-Klick-Rückgängig */}
      {editable && actionBanner && (
        <div
          role="status"
          className="flex items-center justify-between gap-2 rounded-lg border border-border bg-card px-3 py-1.5 text-xs shadow-xs"
        >
          <span className="text-foreground font-medium">
            {actionBanner.message}
          </span>
          <div className="flex items-center gap-1 shrink-0">
            {actionBanner.canUndo && history.past.length > 0 && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-7 px-2 text-xs text-primary hover:text-primary"
                onClick={handleUndo}
              >
                <Undo2 className="h-3 w-3" />
                Rückgängig
              </Button>
            )}
            <button
              type="button"
              onClick={() => setActionBanner(null)}
              aria-label="Hinweis schließen"
              className="rounded p-1 text-muted-foreground hover:text-foreground cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Interaktives SVG-Handballfeld */}
      <div
        className={cn(
          "relative mx-auto w-full overflow-hidden rounded-2xl border-2 shadow-md select-none touch-none transition-colors",
          fullscreen ? "max-w-3xl flex-1" : "max-w-2xl",
          editable && !isPlaying && tool === "ERASE"
            ? "border-destructive/60"
            : editable && !isPlaying && tool !== "SELECT"
              ? "border-primary/60"
              : "border-border"
        )}
      >
        <svg
          ref={svgRef}
          viewBox="0 0 1000 1000"
          className={cn(
            "block h-auto w-full aspect-square",
            editable && !isPlaying && tool !== "SELECT" && tool !== "ERASE"
              ? "cursor-crosshair"
              : ""
          )}
          data-testid="handball-tactics-svg"
          onPointerDown={handleBoardPointerDown}
          onPointerMove={handleBoardPointerMove}
          onPointerUp={handleBoardPointerUp}
          onPointerCancel={handleBoardPointerUp}
        >
          <defs>
            <marker
              id="arrow-run"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#ffffff" />
            </marker>
            <marker
              id="arrow-pass"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#fef08a" />
            </marker>
            <marker
              id="arrow-shot"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#ef4444" />
            </marker>
          </defs>

          <HandballCourtBackground courtMode={courtMode} />

          {/* Geisterbild der Positionen aus dem vorherigen Schritt */}
          {editable && !isPlaying && showGhost && previousFrame && (
            <PreviousStepGhostLayer
              previousTokens={previousFrame.tokens}
              currentTokens={currentFrame.tokens}
            />
          )}

          {/* Ebene 1: Zonen (liegen unter Pfeilen & Figuren, damit Spieler immer greifbar bleiben) */}
          {zoneDrawings.map((d) => (
            <DrawingElement
              key={d.id}
              drawing={d}
              isSelected={selectedDrawing?.id === d.id}
              interactiveMode={svgInteractiveMode}
              onPointerDown={(e) => handleDrawingPointerDown(d, e)}
            />
          ))}

          {/* Ebene 2: Laufwege, Pässe, Sperren & Würfe */}
          {lineDrawings.map((d) => (
            <DrawingElement
              key={d.id}
              drawing={d}
              isSelected={selectedDrawing?.id === d.id}
              interactiveMode={svgInteractiveMode}
              onPointerDown={(e) => handleDrawingPointerDown(d, e)}
            />
          ))}

          {/* Live-Zeichnungsvorschau */}
          {draftDrawing && <DrawingElement drawing={draftDrawing} isPreview />}

          {/* Ebene 3: Spieler, Torwart, Ball & Hütchen */}
          {displayedTokens.map((token) => (
            <TokenElement
              key={token.id}
              token={token}
              isSelected={selectedToken?.id === token.id}
              interactiveMode={svgInteractiveMode}
              onPointerDown={(e) => handleTokenPointerDown(token, e)}
            />
          ))}

          {/* Ebene 4: Ziehbare Eck-/Endpunkt-Anfasser für die ausgewählte Zone/Linie */}
          {editable && !isPlaying && tool === "SELECT" && selectedDrawing && (
            <DrawingHandlesOverlay
              drawing={selectedDrawing}
              onHandlePointerDown={(handle, e) =>
                handleDrawingHandlePointerDown(selectedDrawing, handle, e)
              }
            />
          )}
        </svg>
      </div>

      {/* Animations-Steuerung & Schritt-Leiste */}
      <div className="rounded-xl border border-border bg-card p-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          {/* Playback Controls */}
          <div className="flex flex-wrap items-center gap-1.5">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                setIsPlaying(false);
                setAnimatedTokens(null);
                setActiveFrameIdx((i) => Math.max(0, i - 1));
              }}
              disabled={safeIdx === 0 && !isPlaying}
              aria-label="Vorheriger Schritt"
            >
              <SkipBack className="h-4 w-4" />
            </Button>

            <Button
              type="button"
              size="sm"
              variant={editable ? "secondary" : "default"}
              onClick={() => {
                if (isPlaying) {
                  setIsPlaying(false);
                  setAnimatedTokens(null);
                } else if (boardData.keyframes.length >= 2) {
                  setSelectedItem(null);
                  setIsPlaying(true);
                }
              }}
              disabled={boardData.keyframes.length < 2}
              data-testid="tactic-play-button"
            >
              {isPlaying ? (
                <>
                  <Pause className="h-4 w-4" />
                  Pause
                </>
              ) : (
                <>
                  <Play className="h-4 w-4" />
                  Abspielen
                </>
              )}
            </Button>

            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                setIsPlaying(false);
                setAnimatedTokens(null);
                setActiveFrameIdx((i) =>
                  Math.min(boardData.keyframes.length - 1, i + 1)
                );
              }}
              disabled={safeIdx >= boardData.keyframes.length - 1 && !isPlaying}
              aria-label="Nächster Schritt"
            >
              <SkipForward className="h-4 w-4" />
            </Button>

            <Button
              type="button"
              size="sm"
              variant={loop ? "secondary" : "ghost"}
              onClick={() => setLoop((l) => !l)}
              title="Endlosschleife ein-/ausschalten"
              aria-label="Endlosschleife umschalten"
              className="px-2.5 text-xs"
            >
              <Repeat className="h-3.5 w-3.5" />
            </Button>

            <button
              type="button"
              onClick={() =>
                setSpeed((s) => (s === 0.5 ? 1 : s === 1 ? 1.5 : 0.5))
              }
              className="min-h-9 rounded-md border border-border px-2.5 py-1 text-xs font-mono font-bold hover:bg-muted cursor-pointer"
              title="Tempo umschalten (0.5× / 1× / 1.5×)"
            >
              {speed}×
            </button>
          </div>

          {/* Schritt-Aktionen für Trainer */}
          {editable && (
            <div className="flex flex-wrap items-center gap-1.5">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={handleInsertStep}
                disabled={boardData.keyframes.length >= 16}
              >
                <CopyPlus className="h-3.5 w-3.5" />
                Nächster Schritt
              </Button>
              {boardData.keyframes.length > 1 && (
                <>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="px-2"
                    onClick={() => handleMoveCurrentStep(-1)}
                    disabled={safeIdx === 0}
                    aria-label="Schritt nach links verschieben"
                    title="Schritt nach vorne schieben"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="px-2"
                    onClick={() => handleMoveCurrentStep(1)}
                    disabled={safeIdx >= boardData.keyframes.length - 1}
                    aria-label="Schritt nach rechts verschieben"
                    title="Schritt nach hinten schieben"
                  >
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="px-2 text-destructive hover:text-destructive hover:bg-destructive/10"
                    onClick={handleDeleteCurrentStep}
                    aria-label="Aktuellen Schritt löschen"
                    title="Aktuellen Schritt entfernen (kann rückgängig gemacht werden)"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </>
              )}
            </div>
          )}
        </div>

        {/* Verständlicher Tipp bei nur 1 Schritt */}
        {editable && boardData.keyframes.length === 1 && (
          <p className="text-xs text-muted-foreground">
            Tipp: Klicke auf <strong>Nächster Schritt</strong> und verschiebe
            die Figuren – dann lässt sich der Spielzug animiert abspielen.
          </p>
        )}

        {/* Schritt-Pills */}
        <div className="flex flex-wrap gap-1.5">
          {boardData.keyframes.map((kf, idx) => {
            const active = isPlaying
              ? idx === animSegmentIdx
              : idx === safeIdx;
            return (
              <button
                key={kf.id}
                type="button"
                onClick={() => {
                  setIsPlaying(false);
                  setAnimatedTokens(null);
                  setSelectedItem(null);
                  setActiveFrameIdx(idx);
                }}
                className={cn(
                  "min-h-9 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer",
                  active
                    ? "border-primary bg-primary/15 text-primary"
                    : "border-border bg-background text-muted-foreground hover:bg-muted"
                )}
              >
                <span className="opacity-70 mr-1">{idx + 1}.</span>
                {kf.label}
              </button>
            );
          })}
        </div>

        {/* Coaching-Notiz zum aktuellen Schritt */}
        {editable ? (
          <div className="grid gap-2.5 sm:grid-cols-3 pt-1">
            <div className="space-y-1">
              <Label htmlFor="tactic-step-title" className="text-[11px] text-muted-foreground">
                Schritt-Name
              </Label>
              <Input
                id="tactic-step-title"
                value={currentFrame.label}
                onFocus={() =>
                  beginTextEdit(currentFrame.label, "Schritt umbenannt")
                }
                onBlur={(e) => finishTextEdit(e.target.value)}
                onChange={(e) =>
                  updateCurrentFrameDirect((f) => ({
                    ...f,
                    label: e.target.value,
                  }))
                }
                placeholder="z. B. Kreuzung links"
                className="h-9 text-xs font-semibold"
              />
            </div>
            <div className="space-y-1 sm:col-span-2">
              <Label htmlFor="tactic-step-notes" className="text-[11px] text-muted-foreground">
                Hinweis für die Mannschaft zu diesem Schritt
              </Label>
              <Input
                id="tactic-step-notes"
                value={currentFrame.notes ?? ""}
                onFocus={() =>
                  beginTextEdit(currentFrame.notes ?? "", "Schritt-Hinweis geändert")
                }
                onBlur={(e) => finishTextEdit(e.target.value)}
                onChange={(e) =>
                  updateCurrentFrameDirect((f) => ({
                    ...f,
                    notes: e.target.value,
                  }))
                }
                placeholder="z. B. RL zieht nach innen und bindet Abwehrspieler 2…"
                className="h-9 text-xs"
              />
            </div>
          </div>
        ) : (
          displayedFrame.notes && (
            <div className="flex items-start gap-2 rounded-lg bg-muted/40 p-2.5 text-xs">
              <Badge variant="secondary" className="shrink-0">
                <Crosshair className="h-3 w-3 mr-1" />
                {displayedFrame.label}
              </Badge>
              <p className="text-foreground">{displayedFrame.notes}</p>
            </div>
          )
        )}
      </div>

      {/* Schutz-Dialog beim Laden einer Vorlage über bestehende Arbeit */}
      <ConfirmDialog
        open={pendingPreset !== null}
        onOpenChange={(open) => {
          if (!open) setPendingPreset(null);
        }}
        title="Vorlage laden?"
        description={
          pendingPresetMeta
            ? `Die Vorlage „${pendingPresetMeta.label}“ ersetzt die aktuelle Aufstellung und alle Zeichnungen auf dieser Tafel. Du kannst den Wechsel danach jederzeit mit „Rückgängig“ rückgängig machen.`
            : undefined
        }
        confirmLabel="Vorlage laden"
        destructive={false}
        onConfirm={() => {
          if (pendingPreset) {
            applyPresetConfirmed(pendingPreset);
            setPendingPreset(null);
          }
        }}
      />

      {/* Kurzanleitung für Einsteiger */}
      <TacticHelpDialog open={helpOpen} onOpenChange={setHelpOpen} />
    </div>
  );
}
