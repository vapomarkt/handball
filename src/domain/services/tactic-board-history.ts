import type {
  CourtMode,
  TacticBoardData,
  TacticCategory,
  TacticDrawing,
  TacticKeyframe,
  TacticToken,
} from "../schemas/tactic";

export const MAX_BOARD_HISTORY = 50;
export const MAX_BOARD_KEYFRAMES = 16;

export interface BoardSnapshot {
  courtMode: CourtMode;
  boardData: TacticBoardData;
  activeFrameIdx: number;
}

export interface HistoryEntry {
  snapshot: BoardSnapshot;
  label: string;
}

export interface BoardHistoryState {
  past: HistoryEntry[];
  future: HistoryEntry[];
}

export interface HistoryTransitionResult {
  history: BoardHistoryState;
  restored: BoardSnapshot;
  label: string;
}

export function clampBoardCoord(val: number): number {
  return Math.max(15, Math.min(985, Math.round(val)));
}

export function cloneBoardData(boardData: TacticBoardData): TacticBoardData {
  return {
    version: boardData.version,
    keyframes: boardData.keyframes.map((kf) => ({
      ...kf,
      tokens: kf.tokens.map((t) => ({ ...t })),
      drawings: kf.drawings.map((d) => ({ ...d })),
    })),
  };
}

export function cloneSnapshot(snapshot: BoardSnapshot): BoardSnapshot {
  const maxIdx = Math.max(0, snapshot.boardData.keyframes.length - 1);
  return {
    courtMode: snapshot.courtMode,
    boardData: cloneBoardData(snapshot.boardData),
    activeFrameIdx: Math.max(0, Math.min(snapshot.activeFrameIdx, maxIdx)),
  };
}

export function createInitialHistory(): BoardHistoryState {
  return { past: [], future: [] };
}

/**
 * Speichert den Zustand VOR einer Aktion im Rückgängig-Verlauf
 * und leert den Wiederholen-Verlauf.
 */
export function pushHistorySnapshot(
  history: BoardHistoryState,
  previousSnapshot: BoardSnapshot,
  label: string
): BoardHistoryState {
  const nextPast = [
    ...history.past,
    { snapshot: cloneSnapshot(previousSnapshot), label },
  ];
  return {
    past:
      nextPast.length > MAX_BOARD_HISTORY
        ? nextPast.slice(nextPast.length - MAX_BOARD_HISTORY)
        : nextPast,
    future: [],
  };
}

/**
 * Stellt den letzten Zustand aus dem Verlauf wieder her.
 */
export function undoHistory(
  history: BoardHistoryState,
  currentSnapshot: BoardSnapshot
): HistoryTransitionResult | null {
  if (history.past.length === 0) return null;
  const entry = history.past[history.past.length - 1];
  const nextPast = history.past.slice(0, -1);
  const nextFuture = [
    ...history.future,
    { snapshot: cloneSnapshot(currentSnapshot), label: entry.label },
  ];
  return {
    history: {
      past: nextPast,
      future:
        nextFuture.length > MAX_BOARD_HISTORY
          ? nextFuture.slice(nextFuture.length - MAX_BOARD_HISTORY)
          : nextFuture,
    },
    restored: cloneSnapshot(entry.snapshot),
    label: entry.label,
  };
}

/**
 * Stellt eine zuvor rückgängig gemachte Aktion wieder her.
 */
export function redoHistory(
  history: BoardHistoryState,
  currentSnapshot: BoardSnapshot
): HistoryTransitionResult | null {
  if (history.future.length === 0) return null;
  const entry = history.future[history.future.length - 1];
  const nextFuture = history.future.slice(0, -1);
  const nextPast = [
    ...history.past,
    { snapshot: cloneSnapshot(currentSnapshot), label: entry.label },
  ];
  return {
    history: {
      past:
        nextPast.length > MAX_BOARD_HISTORY
          ? nextPast.slice(nextPast.length - MAX_BOARD_HISTORY)
          : nextPast,
      future: nextFuture,
    },
    restored: cloneSnapshot(entry.snapshot),
    label: entry.label,
  };
}

function updateFrameAt(
  boardData: TacticBoardData,
  frameIdx: number,
  updater: (frame: TacticKeyframe) => TacticKeyframe
): TacticBoardData {
  const safeIdx = Math.max(0, Math.min(frameIdx, boardData.keyframes.length - 1));
  return {
    ...boardData,
    keyframes: boardData.keyframes.map((frame, idx) =>
      idx === safeIdx ? updater(frame) : frame
    ),
  };
}

export function removeDrawingFromFrame(
  boardData: TacticBoardData,
  frameIdx: number,
  drawingId: string
): TacticBoardData {
  return updateFrameAt(boardData, frameIdx, (frame) => ({
    ...frame,
    drawings: frame.drawings.filter((d) => d.id !== drawingId),
  }));
}

export function updateDrawingInFrame(
  boardData: TacticBoardData,
  frameIdx: number,
  drawingId: string,
  updater: (drawing: TacticDrawing) => TacticDrawing
): TacticBoardData {
  return updateFrameAt(boardData, frameIdx, (frame) => ({
    ...frame,
    drawings: frame.drawings.map((d) => (d.id === drawingId ? updater(d) : d)),
  }));
}

export function clearDrawingsInFrame(
  boardData: TacticBoardData,
  frameIdx: number
): TacticBoardData {
  return updateFrameAt(boardData, frameIdx, (frame) => ({
    ...frame,
    drawings: [],
  }));
}

export function removeTokenFromFrame(
  boardData: TacticBoardData,
  frameIdx: number,
  tokenId: string
): TacticBoardData {
  return updateFrameAt(boardData, frameIdx, (frame) => ({
    ...frame,
    tokens: frame.tokens.filter((t) => t.id !== tokenId),
  }));
}

export function updateTokenInFrame(
  boardData: TacticBoardData,
  frameIdx: number,
  tokenId: string,
  updater: (token: TacticToken) => TacticToken
): TacticBoardData {
  return updateFrameAt(boardData, frameIdx, (frame) => ({
    ...frame,
    tokens: frame.tokens.map((t) => (t.id === tokenId ? updater(t) : t)),
  }));
}

export function addTokenToFrame(
  boardData: TacticBoardData,
  frameIdx: number,
  token: TacticToken
): TacticBoardData {
  return updateFrameAt(boardData, frameIdx, (frame) => ({
    ...frame,
    tokens: [...frame.tokens, token],
  }));
}

/**
 * Findet eine gut sichtbare, nicht überlappende Position nahe (preferredX, preferredY),
 * damit neu hinzugefügte Figuren niemals exakt übereinander liegen.
 */
export function findFreeTokenPosition(
  tokens: TacticToken[],
  preferredX = 500,
  preferredY = 520
): { x: number; y: number } {
  const minDistance = 54;
  const isFree = (x: number, y: number) =>
    tokens.every((t) => Math.hypot(t.x - x, t.y - y) >= minDistance);

  const startX = clampBoardCoord(preferredX);
  const startY = clampBoardCoord(preferredY);
  if (isFree(startX, startY)) {
    return { x: startX, y: startY };
  }

  for (let ring = 1; ring <= 6; ring++) {
    const radius = ring * 58;
    const steps = ring * 8;
    for (let i = 0; i < steps; i++) {
      const angle = (i / steps) * Math.PI * 2;
      const cx = clampBoardCoord(startX + Math.cos(angle) * radius);
      const cy = clampBoardCoord(startY + Math.sin(angle) * radius);
      if (isFree(cx, cy)) {
        return { x: cx, y: cy };
      }
    }
  }

  return {
    x: clampBoardCoord(startX + ((tokens.length * 29) % 140) - 70),
    y: clampBoardCoord(startY + ((tokens.length * 37) % 140) - 70),
  };
}

/**
 * Fügt einen neuen Schritt direkt NACH dem aktuell ausgewählten Schritt ein
 * und übernimmt die aktuellen Figurenpositionen.
 */
export function insertStepAfter(
  boardData: TacticBoardData,
  frameIdx: number,
  newId?: string
): { boardData: TacticBoardData; nextFrameIdx: number } | null {
  if (boardData.keyframes.length >= MAX_BOARD_KEYFRAMES) return null;
  const safeIdx = Math.max(0, Math.min(frameIdx, boardData.keyframes.length - 1));
  const source = boardData.keyframes[safeIdx];
  const insertAt = safeIdx + 1;

  const cloned: TacticKeyframe = {
    id: newId ?? `kf-${Date.now()}`,
    label: `${boardData.keyframes.length + 1}. Schritt`,
    notes: "",
    durationMs: source.durationMs || 1400,
    tokens: source.tokens.map((t) => ({ ...t })),
    drawings: [],
  };

  const nextFrames = [
    ...boardData.keyframes.slice(0, insertAt),
    cloned,
    ...boardData.keyframes.slice(insertAt),
  ];

  return {
    boardData: { ...boardData, keyframes: nextFrames },
    nextFrameIdx: insertAt,
  };
}

export function deleteStepAt(
  boardData: TacticBoardData,
  frameIdx: number
): { boardData: TacticBoardData; nextFrameIdx: number } | null {
  if (boardData.keyframes.length <= 1) return null;
  const safeIdx = Math.max(0, Math.min(frameIdx, boardData.keyframes.length - 1));
  const nextFrames = boardData.keyframes.filter((_, idx) => idx !== safeIdx);
  return {
    boardData: { ...boardData, keyframes: nextFrames },
    nextFrameIdx: Math.max(0, Math.min(safeIdx, nextFrames.length - 1)),
  };
}

export function moveStep(
  boardData: TacticBoardData,
  frameIdx: number,
  direction: -1 | 1
): { boardData: TacticBoardData; nextFrameIdx: number } | null {
  const safeIdx = Math.max(0, Math.min(frameIdx, boardData.keyframes.length - 1));
  const targetIdx = safeIdx + direction;
  if (targetIdx < 0 || targetIdx >= boardData.keyframes.length) return null;

  const nextFrames = [...boardData.keyframes];
  const [moved] = nextFrames.splice(safeIdx, 1);
  nextFrames.splice(targetIdx, 0, moved);

  return {
    boardData: { ...boardData, keyframes: nextFrames },
    nextFrameIdx: targetIdx,
  };
}

/**
 * Prüft, ob das Board bereits eigene Zeichnungen oder mehrere Schritte enthält
 * (hilfreich als Schutzabfrage vor dem Überschreiben durch eine Vorlage).
 */
export function hasUserContentOnBoard(boardData: TacticBoardData): boolean {
  if (boardData.keyframes.length > 1) return true;
  return boardData.keyframes.some((kf) => kf.drawings.length > 0);
}

export interface PlayDraftComparable {
  title: string;
  description: string;
  category: TacticCategory;
  isSharedWithTeam: boolean;
  courtMode: CourtMode;
  boardData: TacticBoardData;
}

/**
 * Erzeugt eine stabile Vergleichs-Signatur für ungespeicherte Änderungen im Playbook-Editor.
 */
export function createPlayBaselineSignature(draft: PlayDraftComparable): string {
  return JSON.stringify({
    title: draft.title.trim(),
    description: draft.description.trim() || null,
    category: draft.category,
    isSharedWithTeam: draft.isSharedWithTeam,
    courtMode: draft.courtMode,
    boardData: draft.boardData,
  });
}
