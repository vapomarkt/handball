"use client";

import React from "react";
import type {
  CourtMode,
  TacticDrawing,
  TacticToken,
} from "@/domain/schemas/tactic";

export type SvgInteractiveMode = "NONE" | "SELECT" | "ERASE";
export type DrawingHandleKind = "start" | "end" | "nw" | "ne" | "sw" | "se";

export const ZONE_COLOR_OPTIONS = [
  { value: "#facc15", label: "Gelb", hint: "Fokus / Lücke" },
  { value: "#ef4444", label: "Rot", hint: "Gefahrenzone" },
  { value: "#22c55e", label: "Grün", hint: "Freiraum" },
  { value: "#38bdf8", label: "Blau", hint: "Abwehrzone" },
] as const;

export const DEFAULT_ZONE_COLOR = ZONE_COLOR_OPTIONS[0].value;

/**
 * Maßstabsgetreues Handballfeld-SVG (Halbfeld & Ganzfeld)
 * mit 6m-Torraum, 4m-TW-Linie, 7m-Linie, 9m-Freiwurflinie und Mittellinie.
 */
export function HandballCourtBackground({
  courtMode,
}: {
  courtMode: CourtMode;
}) {
  if (courtMode === "FULL_COURT") {
    return (
      <g style={{ pointerEvents: "none" }}>
        {/* Hallenboden */}
        <rect x="0" y="0" width="1000" height="1000" fill="#134e6f" />
        <rect
          x="35"
          y="40"
          width="930"
          height="920"
          fill="#1b6b93"
          stroke="#ffffff"
          strokeWidth="4"
        />

        {/* Mittellinie & Anwurfpunkt */}
        <line
          x1="500"
          y1="40"
          x2="500"
          y2="960"
          stroke="#ffffff"
          strokeWidth="3.5"
        />
        <circle cx="500" cy="500" r="8" fill="#ffffff" />

        {/* Linker 6m-Torraum */}
        <path
          d="M 35 280 A 185 185 0 0 1 220 465 L 220 535 A 185 185 0 0 1 35 720 Z"
          fill="#d95d24"
          fillOpacity="0.88"
          stroke="#ffffff"
          strokeWidth="3.5"
        />
        {/* Linke 9m-Freiwurflinie (gestrichelt) */}
        <path
          d="M 35 190 A 275 275 0 0 1 310 465 L 310 535 A 275 275 0 0 1 35 810"
          fill="none"
          stroke="#ffffff"
          strokeWidth="3"
          strokeDasharray="14 10"
        />
        {/* Linke 7m-Linie & 4m-TW-Linie */}
        <line x1="255" y1="478" x2="255" y2="522" stroke="#ffffff" strokeWidth="4" />
        <line x1="155" y1="490" x2="155" y2="510" stroke="#ffffff" strokeWidth="3" />
        {/* Linkes Tor */}
        <rect
          x="12"
          y="440"
          width="23"
          height="120"
          fill="#0f172a"
          fillOpacity="0.55"
          stroke="#ffffff"
          strokeWidth="4"
        />

        {/* Rechter 6m-Torraum */}
        <path
          d="M 965 280 A 185 185 0 0 0 780 465 L 780 535 A 185 185 0 0 0 965 720 Z"
          fill="#d95d24"
          fillOpacity="0.88"
          stroke="#ffffff"
          strokeWidth="3.5"
        />
        {/* Rechte 9m-Freiwurflinie */}
        <path
          d="M 965 190 A 275 275 0 0 0 690 465 L 690 535 A 275 275 0 0 0 965 810"
          fill="none"
          stroke="#ffffff"
          strokeWidth="3"
          strokeDasharray="14 10"
        />
        {/* Rechte 7m-Linie & 4m-TW-Linie */}
        <line x1="745" y1="478" x2="745" y2="522" stroke="#ffffff" strokeWidth="4" />
        <line x1="845" y1="490" x2="845" y2="510" stroke="#ffffff" strokeWidth="3" />
        {/* Rechtes Tor */}
        <rect
          x="965"
          y="440"
          width="23"
          height="120"
          fill="#0f172a"
          fillOpacity="0.55"
          stroke="#ffffff"
          strokeWidth="4"
        />
      </g>
    );
  }

  // HALF_COURT (Angriff/Abwehr – Tor oben, Mittellinie unten)
  return (
    <g style={{ pointerEvents: "none" }}>
      {/* Außenbereich & Spielfeld */}
      <rect x="0" y="0" width="1000" height="1000" fill="#134e6f" />
      <rect
        x="40"
        y="70"
        width="920"
        height="870"
        fill="#1b6b93"
        stroke="#ffffff"
        strokeWidth="4.5"
      />

      {/* 9m-Freiwurflinie (gestrichelt) */}
      <path
        d="M 105 70 A 355 355 0 0 0 430 425 L 570 425 A 355 355 0 0 0 895 70"
        fill="none"
        stroke="#ffffff"
        strokeWidth="3.5"
        strokeDasharray="18 12"
      />

      {/* 6m-Torraum (ausgefüllt in Hallen-Terracotta) */}
      <path
        d="M 210 70 A 240 240 0 0 0 430 310 L 570 310 A 240 240 0 0 0 790 70 Z"
        fill="#d95d24"
        fillOpacity="0.9"
        stroke="#ffffff"
        strokeWidth="4.5"
      />

      {/* 4m-Torwartgrenzlinie */}
      <line
        x1="482"
        y1="220"
        x2="518"
        y2="220"
        stroke="#ffffff"
        strokeWidth="3.5"
      />

      {/* 7m-Strafwurflinie */}
      <line
        x1="470"
        y1="355"
        x2="530"
        y2="355"
        stroke="#ffffff"
        strokeWidth="5"
      />

      {/* Tor oben (3m skaliert) mit Netzstruktur */}
      <rect
        x="430"
        y="34"
        width="140"
        height="36"
        fill="#0f172a"
        fillOpacity="0.65"
        stroke="#ffffff"
        strokeWidth="5"
      />
      <line
        x1="430"
        y1="52"
        x2="570"
        y2="52"
        stroke="#ffffff"
        strokeOpacity="0.35"
        strokeWidth="1.5"
      />
      <line
        x1="465"
        y1="34"
        x2="465"
        y2="70"
        stroke="#ffffff"
        strokeOpacity="0.35"
        strokeWidth="1.5"
      />
      <line
        x1="500"
        y1="34"
        x2="500"
        y2="70"
        stroke="#ffffff"
        strokeOpacity="0.35"
        strokeWidth="1.5"
      />
      <line
        x1="535"
        y1="34"
        x2="535"
        y2="70"
        stroke="#ffffff"
        strokeOpacity="0.35"
        strokeWidth="1.5"
      />

      {/* Mittellinie & Anwurfpunkt unten */}
      <line
        x1="40"
        y1="940"
        x2="960"
        y2="940"
        stroke="#ffffff"
        strokeWidth="4.5"
      />
      <circle cx="500" cy="940" r="8" fill="#ffffff" />

      {/* Dezente Abstands-Beschriftung */}
      <text
        x="500"
        y="300"
        textAnchor="middle"
        fill="#ffffff"
        fillOpacity="0.6"
        fontSize="18"
        fontWeight="700"
      >
        6m
      </text>
      <text
        x="500"
        y="416"
        textAnchor="middle"
        fill="#ffffff"
        fillOpacity="0.55"
        fontSize="18"
        fontWeight="700"
      >
        9m
      </text>
    </g>
  );
}

/**
 * Dezentes Geisterbild der Positionen aus dem vorherigen Schritt,
 * damit Trainer ab Schritt 2 sofort sehen, wohin sich Figuren bewegen.
 */
export function PreviousStepGhostLayer({
  previousTokens,
  currentTokens,
}: {
  previousTokens: TacticToken[];
  currentTokens: TacticToken[];
}) {
  const currentById = new Map(currentTokens.map((t) => [t.id, t]));

  return (
    <g style={{ pointerEvents: "none" }} aria-hidden="true">
      {previousTokens.map((prev) => {
        const curr = currentById.get(prev.id);
        if (!curr) return null;
        const dist = Math.hypot(curr.x - prev.x, curr.y - prev.y);
        if (dist < 10) return null;

        const r = prev.kind === "BALL" ? 13 : prev.kind === "CONE" ? 14 : 22;
        return (
          <g key={`ghost-${prev.id}`} opacity="0.38">
            <line
              x1={prev.x}
              y1={prev.y}
              x2={curr.x}
              y2={curr.y}
              stroke="#ffffff"
              strokeWidth="3"
              strokeDasharray="6 8"
              strokeLinecap="round"
            />
            <circle
              cx={prev.x}
              cy={prev.y}
              r={r}
              fill="#ffffff"
              fillOpacity="0.14"
              stroke="#ffffff"
              strokeWidth="2.5"
              strokeDasharray="5 5"
            />
            {prev.label && (
              <text
                x={prev.x}
                y={prev.y}
                textAnchor="middle"
                dominantBaseline="central"
                fill="#ffffff"
                fontSize="14"
                fontWeight="700"
              >
                {prev.label}
              </text>
            )}
          </g>
        );
      })}
    </g>
  );
}

/**
 * Wiederverwendbare Pfeilspitzen-Definitionen für Handballfeld-SVGs.
 * Mit eindeutigem `prefix` kollidieren mehrere Diagramme auf derselben Seite nie.
 */
export function CourtArrowMarkerDefs({ prefix = "" }: { prefix?: string }) {
  return (
    <defs>
      <marker
        id={`${prefix}arrow-run`}
        viewBox="0 0 10 10"
        refX="7"
        refY="5"
        markerWidth="6"
        markerHeight="6"
        orient="auto-start-reverse"
      >
        <path d="M 0 1 L 10 5 L 0 9 z" fill="#ffffff" />
      </marker>
      <marker
        id={`${prefix}arrow-pass`}
        viewBox="0 0 10 10"
        refX="7"
        refY="5"
        markerWidth="6"
        markerHeight="6"
        orient="auto-start-reverse"
      >
        <path d="M 0 1 L 10 5 L 0 9 z" fill="#fef08a" />
      </marker>
      <marker
        id={`${prefix}arrow-shot`}
        viewBox="0 0 10 10"
        refX="7"
        refY="5"
        markerWidth="6"
        markerHeight="6"
        orient="auto-start-reverse"
      >
        <path d="M 0 1 L 10 5 L 0 9 z" fill="#ef4444" />
      </marker>
    </defs>
  );
}

/**
 * Zeichnet Laufwege, Passwege, Sperren (T-Symbol), Würfe und Zonen
 * inkl. großzügiger Touch-Hit-Areas, Auswahlrahmen und Radiergummi-Hervorhebung.
 */
export function DrawingElement({
  drawing,
  isPreview = false,
  isSelected = false,
  interactiveMode = "NONE",
  markerIdPrefix = "",
  onPointerDown,
}: {
  drawing: TacticDrawing;
  isPreview?: boolean;
  isSelected?: boolean;
  interactiveMode?: SvgInteractiveMode;
  markerIdPrefix?: string;
  onPointerDown?: (e: React.PointerEvent<SVGGElement>) => void;
}) {
  const opacity = isPreview ? 0.65 : 0.95;
  const interactive = !isPreview && interactiveMode !== "NONE";
  const isErase = interactiveMode === "ERASE";

  const cursorClass = !interactive
    ? ""
    : isErase
      ? "cursor-pointer group"
      : isSelected
        ? "cursor-move group"
        : "cursor-pointer group";

  if (drawing.kind === "ZONE") {
    const x = Math.min(drawing.x1, drawing.x2);
    const y = Math.min(drawing.y1, drawing.y2);
    const w = Math.max(12, Math.abs(drawing.x2 - drawing.x1));
    const h = Math.max(12, Math.abs(drawing.y2 - drawing.y1));
    const zoneColor = drawing.color || DEFAULT_ZONE_COLOR;

    return (
      <g
        data-testid={`tactic-drawing-${drawing.id}`}
        className={cursorClass}
        style={{ pointerEvents: interactive ? "all" : "none" }}
        onPointerDown={interactive ? onPointerDown : undefined}
      >
        <rect
          x={x}
          y={y}
          width={w}
          height={h}
          rx="14"
          fill={zoneColor}
          fillOpacity={isPreview ? 0.2 : isSelected ? 0.36 : 0.28}
          stroke={isSelected ? "#ffffff" : zoneColor}
          strokeWidth={isSelected ? "5" : "3.5"}
          strokeDasharray={isSelected ? "12 6" : "10 6"}
          className={
            isErase
              ? "transition-colors group-hover:fill-red-500/35 group-hover:stroke-red-500"
              : "transition-opacity"
          }
        />
        {isSelected && !isPreview && (
          <rect
            x={x - 4}
            y={y - 4}
            width={w + 8}
            height={h + 8}
            rx="16"
            fill="none"
            stroke="#0f172a"
            strokeOpacity="0.65"
            strokeWidth="2.5"
            style={{ pointerEvents: "none" }}
          />
        )}
      </g>
    );
  }

  const renderShape = () => {
    if (drawing.kind === "SCREEN") {
      const dx = drawing.x2 - drawing.x1;
      const dy = drawing.y2 - drawing.y1;
      const len = Math.hypot(dx, dy) || 1;
      const ux = -dy / len;
      const uy = dx / len;
      const barHalf = 22;
      return (
        <g opacity={opacity}>
          <line
            x1={drawing.x1}
            y1={drawing.y1}
            x2={drawing.x2}
            y2={drawing.y2}
            stroke="#fde047"
            strokeWidth="6"
            strokeLinecap="round"
          />
          <line
            x1={drawing.x2 - ux * barHalf}
            y1={drawing.y2 - uy * barHalf}
            x2={drawing.x2 + ux * barHalf}
            y2={drawing.y2 + uy * barHalf}
            stroke="#fde047"
            strokeWidth="8"
            strokeLinecap="round"
          />
        </g>
      );
    }

    if (drawing.kind === "PASS") {
      return (
        <line
          x1={drawing.x1}
          y1={drawing.y1}
          x2={drawing.x2}
          y2={drawing.y2}
          stroke="#fef08a"
          strokeWidth="5"
          strokeDasharray="14 10"
          strokeLinecap="round"
          markerEnd={`url(#${markerIdPrefix}arrow-pass)`}
          opacity={opacity}
        />
      );
    }

    if (drawing.kind === "SHOT") {
      return (
        <line
          x1={drawing.x1}
          y1={drawing.y1}
          x2={drawing.x2}
          y2={drawing.y2}
          stroke="#ef4444"
          strokeWidth="8"
          strokeLinecap="round"
          markerEnd={`url(#${markerIdPrefix}arrow-shot)`}
          opacity={opacity}
        />
      );
    }

    return (
      <line
        x1={drawing.x1}
        y1={drawing.y1}
        x2={drawing.x2}
        y2={drawing.y2}
        stroke="#ffffff"
        strokeWidth="6"
        strokeLinecap="round"
        markerEnd={`url(#${markerIdPrefix}arrow-run)`}
        opacity={opacity}
      />
    );
  };

  return (
    <g
      data-testid={`tactic-drawing-${drawing.id}`}
      className={cursorClass}
      style={{ pointerEvents: interactive ? "stroke" : "none" }}
      onPointerDown={interactive ? onPointerDown : undefined}
    >
      {/* Auswahl-Halo */}
      {isSelected && !isPreview && (
        <line
          x1={drawing.x1}
          y1={drawing.y1}
          x2={drawing.x2}
          y2={drawing.y2}
          stroke="#ffffff"
          strokeOpacity="0.48"
          strokeWidth="18"
          strokeLinecap="round"
          style={{ pointerEvents: "none" }}
        />
      )}

      {/* Radiergummi-Hover-Halo */}
      {isErase && !isPreview && (
        <line
          x1={drawing.x1}
          y1={drawing.y1}
          x2={drawing.x2}
          y2={drawing.y2}
          stroke="#ef4444"
          strokeWidth="22"
          strokeLinecap="round"
          className="opacity-0 transition-opacity group-hover:opacity-55"
          style={{ pointerEvents: "none" }}
        />
      )}

      {renderShape()}

      {/* Unsichtbare breite Touch-Trefferfläche */}
      {interactive && (
        <line
          x1={drawing.x1}
          y1={drawing.y1}
          x2={drawing.x2}
          y2={drawing.y2}
          stroke="transparent"
          strokeWidth="38"
          strokeLinecap="round"
        />
      )}
    </g>
  );
}

/**
 * Ziehbare Eck- bzw. Endpunkt-Anfasser für die aktuell ausgewählte Zone oder Linie.
 */
export function DrawingHandlesOverlay({
  drawing,
  onHandlePointerDown,
}: {
  drawing: TacticDrawing;
  onHandlePointerDown: (
    handle: DrawingHandleKind,
    e: React.PointerEvent<SVGGElement>
  ) => void;
}) {
  if (drawing.kind === "ZONE") {
    const minX = Math.min(drawing.x1, drawing.x2);
    const maxX = Math.max(drawing.x1, drawing.x2);
    const minY = Math.min(drawing.y1, drawing.y2);
    const maxY = Math.max(drawing.y1, drawing.y2);
    const corners: Array<{
      id: DrawingHandleKind;
      x: number;
      y: number;
      cursor: string;
    }> = [
      { id: "nw", x: minX, y: minY, cursor: "cursor-nwse-resize" },
      { id: "ne", x: maxX, y: minY, cursor: "cursor-nesw-resize" },
      { id: "sw", x: minX, y: maxY, cursor: "cursor-nesw-resize" },
      { id: "se", x: maxX, y: maxY, cursor: "cursor-nwse-resize" },
    ];

    return (
      <g>
        {corners.map((corner) => (
          <g
            key={corner.id}
            transform={`translate(${corner.x}, ${corner.y})`}
            className={corner.cursor}
            onPointerDown={(e) => onHandlePointerDown(corner.id, e)}
          >
            <circle r="30" fill="transparent" />
            <circle
              r="12"
              fill="#ffffff"
              stroke="#0f172a"
              strokeWidth="4"
            />
          </g>
        ))}
      </g>
    );
  }

  const endpoints: Array<{ id: DrawingHandleKind; x: number; y: number }> = [
    { id: "start", x: drawing.x1, y: drawing.y1 },
    { id: "end", x: drawing.x2, y: drawing.y2 },
  ];

  return (
    <g>
      {endpoints.map((ep) => (
        <g
          key={ep.id}
          transform={`translate(${ep.x}, ${ep.y})`}
          className="cursor-grab active:cursor-grabbing"
          onPointerDown={(e) => onHandlePointerDown(ep.id, e)}
        >
          <circle r="30" fill="transparent" />
          <circle r="13" fill="#ffffff" stroke="#0f172a" strokeWidth="4" />
        </g>
      ))}
    </g>
  );
}

/**
 * Einzelne Figur auf dem Feld (Spieler, Torwart, Ball oder Hütchen)
 * mit vergrößerter Touch-Fläche, Auswahlring und Radiergummi-Feedback.
 */
export function TokenElement({
  token,
  isSelected,
  interactiveMode,
  onPointerDown,
}: {
  token: TacticToken;
  isSelected: boolean;
  interactiveMode: SvgInteractiveMode;
  onPointerDown?: (e: React.PointerEvent<SVGGElement>) => void;
}) {
  const interactive = interactiveMode !== "NONE";
  const isErase = interactiveMode === "ERASE";
  const cursorClass = !interactive
    ? ""
    : isErase
      ? "cursor-pointer group"
      : "cursor-grab active:cursor-grabbing group";

  const selectionRadius = token.kind === "BALL" ? 23 : token.kind === "CONE" ? 25 : 34;

  return (
    <g
      transform={`translate(${token.x}, ${token.y})`}
      className={cursorClass}
      data-testid={`tactic-token-${token.id}`}
      style={{ pointerEvents: interactive ? "all" : "none" }}
      onPointerDown={interactive ? onPointerDown : undefined}
    >
      {/* Unsichtbare vergrößerte Touch-Trefferfläche */}
      {interactive && <circle r="36" fill="transparent" />}

      {/* Auswahl-Markierung */}
      {isSelected && (
        <circle
          r={selectionRadius}
          fill="none"
          stroke="#ffffff"
          strokeWidth="3.5"
          strokeDasharray="7 5"
          style={{ pointerEvents: "none" }}
        />
      )}

      {/* Radiergummi-Hover-Ring */}
      {isErase && (
        <circle
          r={selectionRadius + 2}
          fill="#ef4444"
          fillOpacity="0.22"
          stroke="#ef4444"
          strokeWidth="4"
          className="opacity-0 transition-opacity group-hover:opacity-100"
          style={{ pointerEvents: "none" }}
        />
      )}

      {token.kind === "BALL" ? (
        <>
          <circle
            r="15"
            fill="#facc15"
            stroke="#0f172a"
            strokeWidth="3.5"
          />
          <circle r="5" fill="#0f172a" fillOpacity="0.4" />
        </>
      ) : token.kind === "CONE" ? (
        <polygon
          points="0,-18 16,14 -16,14"
          fill="#fb923c"
          stroke="#ffffff"
          strokeWidth="3"
        />
      ) : (
        <>
          <circle
            r="26"
            fill={
              token.kind === "ATTACKER"
                ? "#d95d24"
                : token.kind === "GOALKEEPER"
                  ? "#0d9488"
                  : "#0f172a"
            }
            stroke="#ffffff"
            strokeWidth="4"
          />
          <text
            textAnchor="middle"
            dominantBaseline="central"
            fill="#ffffff"
            fontSize={token.label.length > 3 ? "15" : "19"}
            fontWeight="800"
            style={{ pointerEvents: "none" }}
          >
            {token.label}
          </text>
        </>
      )}
    </g>
  );
}
