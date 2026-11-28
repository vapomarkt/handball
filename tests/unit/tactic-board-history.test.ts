import { describe, expect, it } from "vitest";
import type { TacticBoardData, TacticDrawing } from "@/domain/schemas/tactic";
import {
  MAX_BOARD_HISTORY,
  addTokenToFrame,
  clearDrawingsInFrame,
  createInitialHistory,
  createPlayBaselineSignature,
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
  type BoardSnapshot,
} from "@/domain/services/tactic-board-history";
import {
  createFormationPreset,
  HANDBALL_PRESET_OPTIONS,
} from "@/domain/services/tactic-presets";

function makeSampleSnapshot(): BoardSnapshot {
  const preset = createFormationPreset("6_0");
  const drawings: TacticDrawing[] = [
    { id: "zone-1", kind: "ZONE", x1: 200, y1: 250, x2: 450, y2: 420, color: "#facc15" },
    { id: "run-1", kind: "RUN", x1: 255, y1: 610, x2: 460, y2: 460 },
    { id: "zone-2", kind: "ZONE", x1: 520, y1: 260, x2: 740, y2: 430, color: "#ef4444" },
  ];
  return {
    courtMode: preset.courtMode,
    activeFrameIdx: 0,
    boardData: {
      version: 1,
      keyframes: [
        {
          ...preset.boardData.keyframes[0],
          drawings,
        },
      ],
    },
  };
}

describe("Taktikboard: Gezieltes Korrigieren & Entfernen (Zonen, Pfeile, Figuren)", () => {
  it("entfernt eine gezielte Zone inmitten mehrerer Zeichnungen, ohne andere Elemente zu verlieren", () => {
    const snap = makeSampleSnapshot();
    const afterRemove = removeDrawingFromFrame(snap.boardData, 0, "zone-1");

    expect(afterRemove.keyframes[0].drawings.map((d) => d.id)).toEqual([
      "run-1",
      "zone-2",
    ]);
    // Original bleibt unverändert (immutable)
    expect(snap.boardData.keyframes[0].drawings).toHaveLength(3);
  });

  it("aktualisiert Farbe, Größe und Typ einer einzelnen Zeichnung", () => {
    const snap = makeSampleSnapshot();

    const recolored = updateDrawingInFrame(
      snap.boardData,
      0,
      "zone-1",
      (d) => ({ ...d, color: "#22c55e", x2: 500, y2: 480 })
    );
    const updatedZone = recolored.keyframes[0].drawings.find(
      (d) => d.id === "zone-1"
    );
    expect(updatedZone).toMatchObject({
      color: "#22c55e",
      x2: 500,
      y2: 480,
    });

    const converted = updateDrawingInFrame(
      recolored,
      0,
      "run-1",
      (d) => ({ ...d, kind: "PASS" })
    );
    expect(
      converted.keyframes[0].drawings.find((d) => d.id === "run-1")?.kind
    ).toBe("PASS");
  });

  it("entfernt und benennt beliebige Figuren (Spieler, Hütchen, Ball) um", () => {
    const snap = makeSampleSnapshot();
    const withCone = addTokenToFrame(snap.boardData, 0, {
      id: "cone-1",
      kind: "CONE",
      label: "",
      x: 420,
      y: 520,
    });
    expect(withCone.keyframes[0].tokens.some((t) => t.id === "cone-1")).toBe(true);

    const renamed = updateTokenInFrame(withCone, 0, "rl", (t) => ({
      ...t,
      label: "14",
    }));
    expect(
      renamed.keyframes[0].tokens.find((t) => t.id === "rl")?.label
    ).toBe("14");

    const withoutCone = removeTokenFromFrame(renamed, 0, "cone-1");
    expect(withoutCone.keyframes[0].tokens.some((t) => t.id === "cone-1")).toBe(
      false
    );
  });

  it("platziert neu hinzugefügte Figuren kollisionsfrei, statt sie exakt zu stapeln", () => {
    const existing = [
      { id: "a1", kind: "ATTACKER" as const, label: "A1", x: 500, y: 520 },
      { id: "a2", kind: "ATTACKER" as const, label: "A2", x: 558, y: 520 },
    ];
    const pos = findFreeTokenPosition(existing, 500, 520);
    for (const token of existing) {
      expect(Math.hypot(pos.x - token.x, pos.y - token.y)).toBeGreaterThanOrEqual(
        50
      );
    }
  });
});

describe("Taktikboard: Vollständiger Undo-/Redo-Verlauf", () => {
  it("macht gemischte Aktionen (Zone löschen, Figur verschieben, Vorlage laden) sauber rückgängig und wiederholbar", () => {
    let history = createInitialHistory();
    let current = makeSampleSnapshot();

    // 1. Zone entfernen
    history = pushHistorySnapshot(history, current, "Zone entfernt");
    current = {
      ...current,
      boardData: removeDrawingFromFrame(current.boardData, 0, "zone-1"),
    };
    expect(current.boardData.keyframes[0].drawings).toHaveLength(2);

    // 2. Spieler verschieben
    history = pushHistorySnapshot(history, current, "Figur verschoben");
    current = {
      ...current,
      boardData: updateTokenInFrame(current.boardData, 0, "rm", (t) => ({
        ...t,
        x: 640,
        y: 510,
      })),
    };

    // 3. Versehentlich Ganzfeld-Vorlage laden
    history = pushHistorySnapshot(history, current, "Vorlage geladen");
    const fastBreak = createFormationPreset("FAST_BREAK");
    current = {
      courtMode: fastBreak.courtMode,
      boardData: fastBreak.boardData,
      activeFrameIdx: 0,
    };
    expect(current.courtMode).toBe("FULL_COURT");

    // Undo 1: Vorlage zurücknehmen
    const u1 = undoHistory(history, current);
    expect(u1).not.toBeNull();
    history = u1!.history;
    current = u1!.restored;
    expect(u1!.label).toBe("Vorlage geladen");
    expect(current.courtMode).toBe("HALF_COURT");
    expect(current.boardData.keyframes[0].tokens.find((t) => t.id === "rm")).toMatchObject({
      x: 640,
      y: 510,
    });

    // Undo 2: Spielerbewegung zurücknehmen
    const u2 = undoHistory(history, current);
    expect(u2).not.toBeNull();
    history = u2!.history;
    current = u2!.restored;
    expect(current.boardData.keyframes[0].tokens.find((t) => t.id === "rm")).toMatchObject({
      x: 500,
      y: 695,
    });

    // Undo 3: Gelöschte Zone wieder da!
    const u3 = undoHistory(history, current);
    expect(u3).not.toBeNull();
    history = u3!.history;
    current = u3!.restored;
    expect(current.boardData.keyframes[0].drawings.map((d) => d.id)).toContain(
      "zone-1"
    );
    expect(undoHistory(history, current)).toBeNull();

    // Redo 1: Zone wieder entfernen
    const r1 = redoHistory(history, current);
    expect(r1).not.toBeNull();
    history = r1!.history;
    current = r1!.restored;
    expect(current.boardData.keyframes[0].drawings.map((d) => d.id)).not.toContain(
      "zone-1"
    );

    // Neue Aktion nach Undo leert den Redo-Stack
    history = pushHistorySnapshot(history, current, "Alle Zeichnungen entfernt");
    current = {
      ...current,
      boardData: clearDrawingsInFrame(current.boardData, 0),
    };
    expect(history.future).toHaveLength(0);
    expect(redoHistory(history, current)).toBeNull();
  });

  it("begrenzt den Verlauf auf MAX_BOARD_HISTORY Einträge", () => {
    let history = createInitialHistory();
    const snap = makeSampleSnapshot();

    for (let i = 0; i < MAX_BOARD_HISTORY + 15; i++) {
      history = pushHistorySnapshot(history, snap, `Aktion ${i}`);
    }

    expect(history.past).toHaveLength(MAX_BOARD_HISTORY);
    expect(history.past[history.past.length - 1].label).toBe(
      `Aktion ${MAX_BOARD_HISTORY + 14}`
    );
  });
});

describe("Taktikboard: Schritte, Leerfeld-Vorlagen & Dirty-Erkennung", () => {
  it("fügt Schritte direkt nach dem aktiven Schritt ein, verschiebt und löscht sicher", () => {
    const start = createFormationPreset("6_0").boardData;
    expect(hasUserContentOnBoard(start)).toBe(false);

    // Schritt 2 einfügen
    const step2 = insertStepAfter(start, 0, "kf-2");
    expect(step2).not.toBeNull();
    expect(step2!.nextFrameIdx).toBe(1);
    expect(step2!.boardData.keyframes).toHaveLength(2);
    expect(hasUserContentOnBoard(step2!.boardData)).toBe(true);

    // Zwischenschritt zwischen 1 und 2 einfügen (ausgehend von Index 0)
    const stepMid = insertStepAfter(step2!.boardData, 0, "kf-mid");
    expect(stepMid!.nextFrameIdx).toBe(1);
    expect(stepMid!.boardData.keyframes.map((k) => k.id)).toEqual([
      "kf-1",
      "kf-mid",
      "kf-2",
    ]);

    // Reihenfolge verschieben
    const moved = moveStep(stepMid!.boardData, 1, 1);
    expect(moved!.nextFrameIdx).toBe(2);
    expect(moved!.boardData.keyframes.map((k) => k.id)).toEqual([
      "kf-1",
      "kf-2",
      "kf-mid",
    ]);

    // Löschen bis auf 1 Schritt erlaubt, letzten Schritt schützen
    const d1 = deleteStepAt(moved!.boardData, 2);
    const d2 = deleteStepAt(d1!.boardData, 1);
    expect(d2!.boardData.keyframes).toHaveLength(1);
    expect(deleteStepAt(d2!.boardData, 0)).toBeNull();
  });

  it("liefert leere Halbfeld- und Ganzfeld-Vorlagen inkl. Auswahl-Metadaten", () => {
    const emptyHalf = createFormationPreset("EMPTY_HALF");
    expect(emptyHalf.courtMode).toBe("HALF_COURT");
    expect(emptyHalf.boardData.keyframes[0].tokens).toHaveLength(1);
    expect(emptyHalf.boardData.keyframes[0].tokens[0].kind).toBe("BALL");

    const emptyFull = createFormationPreset("EMPTY_FULL");
    expect(emptyFull.courtMode).toBe("FULL_COURT");
    expect(emptyFull.boardData.keyframes[0].tokens).toHaveLength(1);

    expect(HANDBALL_PRESET_OPTIONS.map((o) => o.id)).toEqual(
      expect.arrayContaining(["6_0", "5_1", "3_2_1", "7_6", "FAST_BREAK", "EMPTY_HALF", "EMPTY_FULL"])
    );
  });

  it("erkennt ungespeicherte Änderungen zuverlässig über createPlayBaselineSignature", () => {
    const preset = createFormationPreset("6_0");
    const base = {
      title: "Kreuzung Links",
      description: "",
      category: "TRIGGER_PLAY" as const,
      isSharedWithTeam: false,
      courtMode: preset.courtMode,
      boardData: preset.boardData,
    };

    const sig1 = createPlayBaselineSignature(base);
    // Leerzeichen-Trimming soll keinen Fehlalarm auslösen
    const sigSame = createPlayBaselineSignature({
      ...base,
      title: "  Kreuzung Links  ",
      description: "   ",
    });
    expect(sigSame).toBe(sig1);

    // Echte Änderung am Board wird sofort erkannt
    const changedBoard: TacticBoardData = updateTokenInFrame(
      preset.boardData,
      0,
      "rm",
      (t) => ({ ...t, x: t.x + 20 })
    );
    const sigChanged = createPlayBaselineSignature({
      ...base,
      boardData: changedBoard,
    });
    expect(sigChanged).not.toBe(sig1);
  });
});
