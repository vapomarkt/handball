import type {
  TacticBoardData,
  TacticDrawing,
  TacticKeyframe,
  TacticToken,
} from "../../schemas/tactic";

/**
 * Kompakte, typsichere Helfer für maßstabsgetreue Handballfeld-Aufbauskizzen.
 *
 * Koordinatensystem (0..1000 x 0..1000):
 * - HALF_COURT: Tor oben (x=430..570, y=70), 6m-Kreis bis y=310, 9m-Linie ~y=425,
 *               Mittellinie y=940, Seitenlinien x=40..960.
 * - FULL_COURT: Linkes Tor (x=35, y=500), Mittellinie x=500, Rechtes Tor (x=965, y=500),
 *               Seitenlinien y=40..960.
 */

export const atk = (id: string, label: string, x: number, y: number): TacticToken => ({
  id,
  kind: "ATTACKER",
  label,
  x,
  y,
});

export const def = (id: string, label: string, x: number, y: number): TacticToken => ({
  id,
  kind: "DEFENDER",
  label,
  x,
  y,
});

export const gk = (id: string, x: number, y: number, label = "TW"): TacticToken => ({
  id,
  kind: "GOALKEEPER",
  label,
  x,
  y,
});

export const ball = (x: number, y: number, id = "ball"): TacticToken => ({
  id,
  kind: "BALL",
  label: "",
  x,
  y,
});

export const cone = (id: string, x: number, y: number): TacticToken => ({
  id,
  kind: "CONE",
  label: "",
  x,
  y,
});

export const run = (
  id: string,
  x1: number,
  y1: number,
  x2: number,
  y2: number
): TacticDrawing => ({
  id,
  kind: "RUN",
  x1,
  y1,
  x2,
  y2,
});

export const pass = (
  id: string,
  x1: number,
  y1: number,
  x2: number,
  y2: number
): TacticDrawing => ({
  id,
  kind: "PASS",
  x1,
  y1,
  x2,
  y2,
});

export const shot = (
  id: string,
  x1: number,
  y1: number,
  x2: number,
  y2: number
): TacticDrawing => ({
  id,
  kind: "SHOT",
  x1,
  y1,
  x2,
  y2,
});

export const screen = (
  id: string,
  x1: number,
  y1: number,
  x2: number,
  y2: number
): TacticDrawing => ({
  id,
  kind: "SCREEN",
  x1,
  y1,
  x2,
  y2,
});

export const zone = (
  id: string,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color = "#facc15"
): TacticDrawing => ({
  id,
  kind: "ZONE",
  x1,
  y1,
  x2,
  y2,
  color,
});

export function frame(
  id: string,
  label: string,
  notes: string,
  tokens: TacticToken[],
  drawings: TacticDrawing[] = [],
  durationMs = 1500
): TacticKeyframe {
  return { id, label, notes, durationMs, tokens, drawings };
}

export function board(...keyframes: TacticKeyframe[]): TacticBoardData {
  return { version: 1, keyframes };
}
