"use client";

import { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  BookmarkPlus,
  Clock,
  Dumbbell,
  Layers,
  Loader2,
  Lock,
  MoreHorizontal,
  Package,
  Plus,
  Search,
  Share2,
  Trash2,
  Users,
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SelectNative } from "@/components/ui/select-native";
import {
  computeLibraryBlockSummary,
  filterLibraryBlocks,
  filterLibraryDrills,
  libraryBlockToPlanBlock,
  libraryDrillToExerciseItem,
} from "@/domain/data/handball-library";
import { formatGermanDate, formatGermanTime } from "@/domain/date-time";
import type { EventDTO } from "@/domain/schemas/event";
import { isCoachingStaffMember } from "@/domain/schemas/handball";
import type { TeamMemberResponseDTO } from "@/domain/schemas/member";
import type { TacticPlayDTO } from "@/domain/schemas/tactic";
import {
  HALL_SPACE_LABELS,
  HANDBALL_DRILL_TAGS,
  TRAINING_INTENSITY_LABELS,
  TRAINING_NOTE_CATEGORY_LABELS,
  TRAINING_PHASE_LABELS,
  TRAINING_PHASE_ORDER,
  TRAINING_SCOPE_LABELS,
  type CarryOverNoteDTO,
  type DrillDTO,
  type HallSpace,
  type TrainingBlockDTO,
  type TrainingExerciseItem,
  type TrainingIntensity,
  type TrainingPhaseType,
  type TrainingPlanBlock,
  type TrainingPlanDTO,
  type TrainingScope,
} from "@/domain/schemas/training";
import {
  LIBRARY_METHODOLOGY_SHORT_LABELS,
  type LibraryBlock,
  type LibraryDrill,
} from "@/domain/schemas/training-library";
import {
  aggregateTrainingEquipment,
  computeBlocksTotalMinutes,
  computeTrainingSchedule,
  createExerciseItemFromDrill,
  createPlanBlockFromLibraryBlock,
  evaluatePlayerCountFit,
} from "@/domain/services/training-helpers";

interface TrainingPlanBuilderDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  teamId: string;
  /** Bestehender Plan zum Bearbeiten (oder null für Neu) */
  plan?: TrainingPlanDTO | null;
  /** Konkreter Termin (bei neuer Einheit für einen Trainingstermin) */
  targetEvent?: EventDTO | null;
  /** Modus für Neuanlage */
  mode: "template" | "session";
  drills: DrillDTO[];
  libraryBlocks: TrainingBlockDTO[];
  plays?: TacticPlayDTO[];
  roster?: TeamMemberResponseDTO[];
  carryOverNotes?: CarryOverNoteDTO[];
  onSaved: (plan: TrainingPlanDTO) => void;
  onLibraryChanged?: () => void;
}

const HALL_SPACES = Object.keys(HALL_SPACE_LABELS) as HallSpace[];
const INTENSITIES = Object.keys(
  TRAINING_INTENSITY_LABELS
) as TrainingIntensity[];

function createDefaultBlocks(): TrainingPlanBlock[] {
  const ts = Date.now();
  return [
    {
      id: `blk-${ts}-1`,
      title: "Aufwärmen & Aktivierung",
      phase: "WARMUP",
      sourceBlockId: null,
      assignedCoachMemberId: null,
      assignedCoachName: null,
      stationLabel: null,
      coachNotes: null,
      exercises: [
        {
          id: `ex-${ts}-1`,
          title: "Einlaufen, Mobilisation & Pass-Warmup",
          phase: "WARMUP",
          durationMinutes: 15,
          tags: [],
        },
      ],
    },
    {
      id: `blk-${ts}-2`,
      title: "Hauptteil",
      phase: "TACTICS",
      sourceBlockId: null,
      assignedCoachMemberId: null,
      assignedCoachName: null,
      stationLabel: null,
      coachNotes: null,
      exercises: [
        {
          id: `ex-${ts}-2`,
          title: "Schwerpunkt-Übung",
          phase: "TACTICS",
          durationMinutes: 30,
          tags: [],
        },
      ],
    },
    {
      id: `blk-${ts}-3`,
      title: "Spielform & Cool-down",
      phase: "GAME_FORM",
      sourceBlockId: null,
      assignedCoachMemberId: null,
      assignedCoachName: null,
      stationLabel: null,
      coachNotes: null,
      exercises: [
        {
          id: `ex-${ts}-3`,
          title: "Abschlussspiel mit Schwerpunkt-Regel",
          phase: "GAME_FORM",
          durationMinutes: 35,
          tags: [],
        },
        {
          id: `ex-${ts}-4`,
          title: "Auslaufen & Dehnen",
          phase: "COOLDOWN",
          durationMinutes: 10,
          tags: [],
        },
      ],
    },
  ];
}

function defaultEventDuration(ev?: EventDTO | null): number {
  if (!ev?.endAt) return 90;
  const diff = Math.round(
    (new Date(ev.endAt).getTime() - new Date(ev.startAt).getTime()) / 60_000
  );
  return diff >= 15 && diff <= 240 ? diff : 90;
}

export function TrainingPlanBuilderDialog({
  open,
  onOpenChange,
  teamId,
  plan,
  targetEvent,
  mode,
  drills,
  libraryBlocks,
  plays = [],
  roster = [],
  carryOverNotes = [],
  onSaved,
  onLibraryChanged,
}: TrainingPlanBuilderDialogProps) {
  const isEditing = Boolean(plan);
  const isTemplate = plan ? plan.isTemplate : mode === "template";
  const effectiveEventStartAt =
    targetEvent?.startAt ?? plan?.event?.startAt ?? null;

  const coaches = useMemo(
    () => roster.filter((m) => isCoachingStaffMember(m)),
    [roster]
  );

  const acceptedPlayersInfo = useMemo(() => {
    if (!targetEvent) return null;
    const acceptedIds = new Set(
      targetEvent.attendances
        .filter((a) => a.status === "ACCEPTED")
        .map((a) => a.memberId)
    );
    const goalkeepers = targetEvent.attendances.filter(
      (a) => a.status === "ACCEPTED" && a.memberPrimaryPosition === "TW"
    ).length;
    return {
      accepted: acceptedIds.size,
      goalkeepers,
      field: Math.max(0, acceptedIds.size - goalkeepers),
      maybe: targetEvent.summary.maybe,
    };
  }, [targetEvent]);

  const [title, setTitle] = useState(
    plan?.title ?? (targetEvent ? targetEvent.title : "")
  );
  const [focus, setFocus] = useState(plan?.focus ?? "");
  const [targetDuration, setTargetDuration] = useState(
    String(plan?.targetDurationMinutes ?? defaultEventDuration(targetEvent))
  );
  const [scope, setScope] = useState<TrainingScope>(plan?.scope ?? "TEAM");
  const [intensity, setIntensity] = useState<TrainingIntensity>(
    plan?.intensity ?? "MEDIUM"
  );
  const [hallSpace, setHallSpace] = useState<HallSpace | "">(
    plan?.hallSpace ?? ""
  );
  const [tags, setTags] = useState<string[]>(plan?.tags ?? []);
  const [blocks, setBlocks] = useState<TrainingPlanBlock[]>(() =>
    plan?.blocks?.length ? plan.blocks : createDefaultBlocks()
  );
  const [coachPrepNotes, setCoachPrepNotes] = useState(
    plan?.coachPrepNotes ?? ""
  );
  const [isShared, setIsShared] = useState(plan?.isSharedWithTeam ?? false);
  const [teamNotice, setTeamNotice] = useState(plan?.teamNotice ?? "");

  // Picker & inline helpers
  const [blockPickerOpen, setBlockPickerOpen] = useState(false);
  const [blockPickerSource, setBlockPickerSource] = useState<"own" | "catalog">(
    libraryBlocks.length > 0 ? "own" : "catalog"
  );
  const [blockSearch, setBlockSearch] = useState("");
  const [drillPickerBlockId, setDrillPickerBlockId] = useState<string | null>(
    null
  );
  const [drillPickerSource, setDrillPickerSource] = useState<"own" | "catalog">(
    drills.length > 0 ? "own" : "catalog"
  );
  const [drillSearch, setDrillSearch] = useState("");
  const [expandedExerciseId, setExpandedExerciseId] = useState<string | null>(
    null
  );

  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const totalMinutes = useMemo(
    () => computeBlocksTotalMinutes(blocks),
    [blocks]
  );
  const targetNum = Number(targetDuration) || 90;

  const schedule = useMemo(
    () => computeTrainingSchedule(blocks, effectiveEventStartAt),
    [blocks, effectiveEventStartAt]
  );

  const equipmentList = useMemo(
    () => aggregateTrainingEquipment(blocks),
    [blocks]
  );

  const playerWarnings = useMemo(
    () =>
      acceptedPlayersInfo
        ? evaluatePlayerCountFit(blocks, acceptedPlayersInfo.accepted)
        : [],
    [blocks, acceptedPlayersInfo]
  );

  const filteredLibraryBlocks = useMemo(() => {
    const q = blockSearch.trim().toLowerCase();
    if (!q) return libraryBlocks;
    return libraryBlocks.filter(
      (b) =>
        b.title.toLowerCase().includes(q) ||
        b.tags.some((t) => t.toLowerCase().includes(q))
    );
  }, [libraryBlocks, blockSearch]);

  const filteredCatalogBlocks = useMemo(
    () => filterLibraryBlocks({ query: blockSearch }),
    [blockSearch]
  );

  const filteredDrills = useMemo(() => {
    const q = drillSearch.trim().toLowerCase();
    if (!q) return drills;
    return drills.filter(
      (d) =>
        d.title.toLowerCase().includes(q) ||
        d.tags.some((t) => t.toLowerCase().includes(q)) ||
        (d.equipment ?? "").toLowerCase().includes(q)
    );
  }, [drills, drillSearch]);

  const filteredCatalogDrills = useMemo(
    () => filterLibraryDrills({ query: drillSearch }),
    [drillSearch]
  );

  function toggleTag(tag: string) {
    setTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  }

  function addEmptyBlock() {
    const ts = Date.now();
    setBlocks((prev) => [
      ...prev,
      {
        id: `blk-${ts}`,
        title: `Block ${prev.length + 1}`,
        phase: "TECHNIQUE",
        sourceBlockId: null,
        assignedCoachMemberId: null,
        assignedCoachName: null,
        stationLabel: null,
        coachNotes: null,
        exercises: [
          {
            id: `ex-${ts}-0`,
            title: "Neue Übung",
            phase: "TECHNIQUE",
            durationMinutes: 15,
            tags: [],
          },
        ],
      },
    ]);
  }

  function insertLibraryBlock(libBlock: TrainingBlockDTO) {
    setBlocks((prev) => [
      ...prev,
      createPlanBlockFromLibraryBlock(libBlock, `${Date.now()}-${prev.length}`),
    ]);
    setBlockPickerOpen(false);
    setFeedback(`Block „${libBlock.title}“ eingefügt.`);
  }

  function insertCatalogBlock(catBlock: LibraryBlock) {
    setBlocks((prev) => [
      ...prev,
      libraryBlockToPlanBlock(catBlock, `${Date.now()}-${prev.length}`),
    ]);
    setBlockPickerOpen(false);
    setFeedback(`Praxis-Block „${catBlock.title}“ direkt eingefügt.`);
  }

  function moveBlock(index: number, delta: -1 | 1) {
    const target = index + delta;
    if (target < 0 || target >= blocks.length) return;
    setBlocks((prev) => {
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      next.splice(target, 0, moved);
      return next;
    });
  }

  function updateBlock(
    blockId: string,
    updater: (b: TrainingPlanBlock) => TrainingPlanBlock
  ) {
    setBlocks((prev) => prev.map((b) => (b.id === blockId ? updater(b) : b)));
  }

  function removeBlock(blockId: string) {
    setBlocks((prev) => prev.filter((b) => b.id !== blockId));
  }

  function addExerciseToBlock(blockId: string, drill?: DrillDTO) {
    updateBlock(blockId, (b) => {
      const item: TrainingExerciseItem = drill
        ? createExerciseItemFromDrill(
            drill,
            `${Date.now()}-${b.exercises.length}`
          )
        : {
            id: `ex-${Date.now()}-${b.exercises.length}`,
            title: "Neue Übung",
            phase: b.phase,
            durationMinutes: 15,
            tags: [],
          };
      return { ...b, exercises: [...b.exercises, item] };
    });
    if (drill) {
      setDrillPickerBlockId(null);
    }
  }

  function addCatalogExerciseToBlock(blockId: string, drill: LibraryDrill) {
    updateBlock(blockId, (b) => ({
      ...b,
      exercises: [
        ...b.exercises,
        libraryDrillToExerciseItem(drill, `${Date.now()}-${b.exercises.length}`),
      ],
    }));
    setDrillPickerBlockId(null);
  }

  function moveExercise(blockId: string, exIdx: number, delta: -1 | 1) {
    updateBlock(blockId, (b) => {
      const target = exIdx + delta;
      if (target < 0 || target >= b.exercises.length) return b;
      const nextEx = [...b.exercises];
      const [moved] = nextEx.splice(exIdx, 1);
      nextEx.splice(target, 0, moved);
      return { ...b, exercises: nextEx };
    });
  }

  function updateExercise(
    blockId: string,
    exerciseId: string,
    patch: Partial<TrainingExerciseItem>
  ) {
    updateBlock(blockId, (b) => ({
      ...b,
      exercises: b.exercises.map((ex) =>
        ex.id === exerciseId ? { ...ex, ...patch } : ex
      ),
    }));
  }

  function removeExercise(blockId: string, exerciseId: string) {
    updateBlock(blockId, (b) => ({
      ...b,
      exercises: b.exercises.filter((ex) => ex.id !== exerciseId),
    }));
  }

  async function saveBlockToLibrary(
    block: TrainingPlanBlock,
    targetScope: TrainingScope
  ) {
    if (block.exercises.length === 0) return;
    setFeedback(null);
    setError(null);
    const res = await fetch(
      `/api/v1/teams/${encodeURIComponent(teamId)}/training-blocks`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: block.title,
          phase: block.phase,
          items: block.exercises,
          scope: targetScope,
          teamScope: targetScope,
          tags: [],
        }),
      }
    );
    if (res.ok) {
      setFeedback(
        `Block „${block.title}“ in der ${targetScope === "CLUB" ? "Vereins-" : "Team-"}Bibliothek gespeichert.`
      );
      onLibraryChanged?.();
    } else {
      const data = await res.json();
      setError(data?.error?.message || "Block konnte nicht gespeichert werden.");
    }
  }

  async function saveExerciseToLibrary(
    ex: TrainingExerciseItem,
    targetScope: TrainingScope
  ) {
    setFeedback(null);
    setError(null);
    const res = await fetch(
      `/api/v1/teams/${encodeURIComponent(teamId)}/drills`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: ex.title,
          phase: ex.phase,
          durationMinutes: ex.durationMinutes,
          description: ex.description ?? ex.notes ?? null,
          coachingPoints: ex.coachingPoints ?? null,
          variations: ex.variations ?? null,
          equipment: ex.equipment ?? null,
          minPlayers: ex.minPlayers ?? null,
          maxPlayers: ex.maxPlayers ?? null,
          hallSpace: ex.hallSpace ?? null,
          intensity: ex.intensity ?? "MEDIUM",
          tacticPlayId: ex.tacticPlayId ?? null,
          referenceUrl: ex.referenceUrl ?? null,
          tags: ex.tags ?? [],
          scope: targetScope,
          teamScope: targetScope,
        }),
      }
    );
    if (res.ok) {
      setFeedback(
        `Übung „${ex.title}“ in der ${targetScope === "CLUB" ? "Vereins-" : "Team-"}Bibliothek gespeichert.`
      );
      onLibraryChanged?.();
    } else {
      const data = await res.json();
      setError(data?.error?.message || "Übung konnte nicht gespeichert werden.");
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const payload = {
        title,
        focus: focus || null,
        eventId: isTemplate ? null : (plan?.eventId ?? targetEvent?.id ?? null),
        isTemplate,
        scope: isTemplate ? scope : "TEAM",
        tags,
        intensity,
        hallSpace: hallSpace || null,
        targetDurationMinutes: targetNum,
        blocks,
        isSharedWithTeam: isTemplate ? false : isShared,
        teamNotice: teamNotice || null,
        coachPrepNotes: coachPrepNotes || null,
      };

      const url = plan
        ? `/api/v1/teams/${encodeURIComponent(teamId)}/training-plans/${encodeURIComponent(plan.id)}`
        : `/api/v1/teams/${encodeURIComponent(teamId)}/training-plans`;

      const res = await fetch(url, {
        method: plan ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(
          data?.error?.message || "Trainingsprogramm konnte nicht gespeichert werden."
        );
        return;
      }
      onSaved(data.plan);
      onOpenChange(false);
    } catch {
      setError("Netzwerkfehler beim Speichern.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Dumbbell className="h-4 w-4 text-primary" />
            {isEditing
              ? isTemplate
                ? "Trainingsvorlage bearbeiten"
                : "Trainingsprogramm bearbeiten"
              : isTemplate
                ? "Neue Trainingsvorlage"
                : "Trainingsprogramm planen"}
          </DialogTitle>
          <DialogDescription>
            {targetEvent
              ? `${formatGermanDate(targetEvent.startAt, { includeWeekday: true })} · ${formatGermanTime(targetEvent.startAt)}${targetEvent.endAt ? `–${formatGermanTime(targetEvent.endAt)}` : ""} Uhr`
              : "Stelle Blöcke & Übungen flexibel zusammen und behalte Zeitbudget und Material im Blick."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Praxis-Kontext: RSVP + Offene Mitnahme-Notizen beim Planen einer konkreten Einheit */}
          {!isTemplate &&
            (acceptedPlayersInfo || carryOverNotes.length > 0) && (
              <div className="rounded-xl border border-border bg-muted/25 p-3 space-y-2 text-xs">
                {acceptedPlayersInfo && (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-foreground">
                      <Users className="h-3.5 w-3.5 text-primary" />
                      Aktuelle Zusagen: {acceptedPlayersInfo.accepted} Spieler
                      {acceptedPlayersInfo.goalkeepers > 0
                        ? ` (${acceptedPlayersInfo.goalkeepers} TW · ${acceptedPlayersInfo.field} Feld)`
                        : ""}
                    </span>
                    {acceptedPlayersInfo.maybe > 0 && (
                      <span className="text-muted-foreground">
                        + {acceptedPlayersInfo.maybe} vielleicht
                      </span>
                    )}
                  </div>
                )}

                {playerWarnings.length > 0 && (
                  <div className="flex items-start gap-1.5 text-amber-800 dark:text-amber-300">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                    <span>
                      Spielerzahl-Hinweis:{" "}
                      {playerWarnings
                        .map(
                          (w) =>
                            `„${w.exerciseTitle}“ benötigt mind. ${w.minPlayers}`
                        )
                        .join(" · ")}
                    </span>
                  </div>
                )}

                {carryOverNotes.length > 0 && (
                  <div className="border-t border-border/70 pt-2 space-y-1">
                    <p className="font-semibold text-muted-foreground">
                      Mitnahme aus letzten Trainings:
                    </p>
                    {carryOverNotes.slice(0, 3).map((n) => (
                      <p key={n.id} className="text-foreground">
                        • <strong>{TRAINING_NOTE_CATEGORY_LABELS[n.category]}:</strong>{" "}
                        {n.content}
                      </p>
                    ))}
                  </div>
                )}
              </div>
            )}

          {/* Kopfdaten */}
          <div className="grid gap-3 sm:grid-cols-12">
            <div className="space-y-1 sm:col-span-6">
              <Label htmlFor="tpb-title">Titel *</Label>
              <Input
                id="tpb-title"
                required
                placeholder="z. B. Dienstagstraining – 6:0-Abwehr & Tempo"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </div>
            <div className="space-y-1 sm:col-span-3">
              <Label htmlFor="tpb-dur">Zeitbudget (Min.)</Label>
              <Input
                id="tpb-dur"
                type="number"
                min={15}
                max={240}
                required
                value={targetDuration}
                onChange={(e) => setTargetDuration(e.target.value)}
              />
            </div>
            {isTemplate ? (
              <div className="space-y-1 sm:col-span-3">
                <Label htmlFor="tpb-scope">Sichtbarkeit</Label>
                <SelectNative
                  id="tpb-scope"
                  value={scope}
                  onChange={(e) => setScope(e.target.value as TrainingScope)}
                >
                  <option value="TEAM">{TRAINING_SCOPE_LABELS.TEAM}</option>
                  <option value="CLUB">{TRAINING_SCOPE_LABELS.CLUB}</option>
                </SelectNative>
              </div>
            ) : (
              <div className="space-y-1 sm:col-span-3">
                <Label htmlFor="tpb-int">Intensität</Label>
                <SelectNative
                  id="tpb-int"
                  value={intensity}
                  onChange={(e) =>
                    setIntensity(e.target.value as TrainingIntensity)
                  }
                >
                  {INTENSITIES.map((i) => (
                    <option key={i} value={i}>
                      {TRAINING_INTENSITY_LABELS[i]}
                    </option>
                  ))}
                </SelectNative>
              </div>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1 sm:col-span-2">
              <Label htmlFor="tpb-focus">Schwerpunkt</Label>
              <Input
                id="tpb-focus"
                placeholder="z. B. Aktive 6:0-Abwehr & schnelles Umschalten"
                value={focus}
                onChange={(e) => setFocus(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="tpb-hall">Hallenfläche</Label>
              <SelectNative
                id="tpb-hall"
                value={hallSpace}
                onChange={(e) =>
                  setHallSpace(e.target.value as HallSpace | "")
                }
              >
                <option value="">Flexibel</option>
                {HALL_SPACES.map((h) => (
                  <option key={h} value={h}>
                    {HALL_SPACE_LABELS[h]}
                  </option>
                ))}
              </SelectNative>
            </div>
          </div>

          {/* Blöcke & Übungen Header */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Label>Blöcke &amp; Ablauf</Label>
                <Badge
                  variant={totalMinutes <= targetNum ? "fit" : "unavailable"}
                  className="font-mono gap-1"
                >
                  <Clock className="h-3 w-3" />
                  {totalMinutes} / {targetNum} Min.
                </Badge>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setBlockPickerOpen((v) => !v)}
                >
                  <Layers className="h-3.5 w-3.5 text-primary" />
                  Block aus Bibliothek
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={addEmptyBlock}
                >
                  <Plus className="h-3.5 w-3.5" />
                  Neuer Block
                </Button>
              </div>
            </div>

            {/* Bibliotheks-Block-Picker (Eigene & Praxis-Bibliothek) */}
            {blockPickerOpen && (
              <div className="rounded-xl border border-primary/30 bg-primary/5 p-3 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="inline-flex rounded-lg border border-border bg-muted/70 p-0.5 text-[11px] font-semibold">
                    <button
                      type="button"
                      onClick={() => setBlockPickerSource("own")}
                      className={`rounded-md px-2 py-1 transition-colors cursor-pointer ${
                        blockPickerSource === "own"
                          ? "bg-card text-foreground shadow-xs"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      Eigene ({libraryBlocks.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setBlockPickerSource("catalog")}
                      className={`rounded-md px-2 py-1 transition-colors cursor-pointer ${
                        blockPickerSource === "catalog"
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
                      value={blockSearch}
                      onChange={(e) => setBlockSearch(e.target.value)}
                      placeholder={
                        blockPickerSource === "own"
                          ? "Gespeicherten Block suchen…"
                          : "Praxis-Block suchen…"
                      }
                      className="h-8 pl-8 text-xs bg-background"
                    />
                  </div>
                </div>
                <div className="grid gap-1.5 sm:grid-cols-2 max-h-44 overflow-y-auto">
                  {blockPickerSource === "own" ? (
                    filteredLibraryBlocks.length > 0 ? (
                      filteredLibraryBlocks.map((lb) => (
                        <button
                          key={lb.id}
                          type="button"
                          onClick={() => insertLibraryBlock(lb)}
                          className="rounded-lg border border-border bg-card p-2 text-left hover:border-primary transition-colors cursor-pointer"
                        >
                          <div className="flex items-center justify-between gap-1 text-xs font-semibold">
                            <span className="truncate">{lb.title}</span>
                            <span className="font-mono text-muted-foreground shrink-0">
                              {lb.totalDurationMinutes}m
                            </span>
                          </div>
                          <p className="text-[11px] text-muted-foreground truncate">
                            {lb.items.length} Übungen ·{" "}
                            {TRAINING_PHASE_LABELS[lb.phase]}
                          </p>
                        </button>
                      ))
                    ) : (
                      <p className="text-xs text-muted-foreground sm:col-span-2">
                        {libraryBlocks.length === 0
                          ? "Noch keine eigenen Blöcke – wechsle auf „Praxis-Bibliothek“."
                          : "Kein passender eigener Block gefunden."}
                      </p>
                    )
                  ) : filteredCatalogBlocks.length > 0 ? (
                    filteredCatalogBlocks.map((cb) => {
                      const summary = computeLibraryBlockSummary(cb);
                      return (
                        <button
                          key={cb.catalogKey}
                          type="button"
                          onClick={() => insertCatalogBlock(cb)}
                          className="rounded-lg border border-border bg-card p-2 text-left hover:border-primary transition-colors cursor-pointer"
                        >
                          <div className="flex items-center justify-between gap-1 text-xs font-semibold">
                            <span className="truncate">{cb.title}</span>
                            <span className="font-mono text-muted-foreground shrink-0">
                              {summary.totalDurationMinutes}m
                            </span>
                          </div>
                          <p className="text-[11px] text-muted-foreground truncate">
                            {LIBRARY_METHODOLOGY_SHORT_LABELS[cb.methodology]} ·{" "}
                            {summary.exerciseCount} Übungen
                          </p>
                        </button>
                      );
                    })
                  ) : (
                    <p className="text-xs text-muted-foreground sm:col-span-2">
                      Kein passender Block in der Praxis-Bibliothek gefunden.
                    </p>
                  )}
                </div>
              </div>
            )}

            {feedback && (
              <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                {feedback}
              </p>
            )}

            {/* Block-Liste */}
            <div className="space-y-3 max-h-[380px] overflow-y-auto pr-1">
              {blocks.map((block, bIdx) => {
                const slot = schedule[bIdx];
                return (
                  <div
                    key={block.id}
                    className="rounded-xl border border-border bg-card p-3 space-y-2.5"
                  >
                    {/* Block-Kopfzeile */}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5 flex-1 min-w-[200px]">
                        <span className="font-mono text-xs font-bold text-muted-foreground">
                          {slot?.clockRange ?? `Block ${bIdx + 1}`}
                        </span>
                        <Input
                          aria-label={`Block ${bIdx + 1} Name`}
                          value={block.title}
                          onChange={(e) =>
                            updateBlock(block.id, (b) => ({
                              ...b,
                              title: e.target.value,
                            }))
                          }
                          className="h-8 text-xs font-bold flex-1 min-w-[140px]"
                        />
                        <SelectNative
                          aria-label={`Block ${bIdx + 1} Phase`}
                          value={block.phase}
                          onChange={(e) =>
                            updateBlock(block.id, (b) => ({
                              ...b,
                              phase: e.target.value as TrainingPhaseType,
                            }))
                          }
                          className="h-8 text-xs w-auto"
                        >
                          {TRAINING_PHASE_ORDER.map((p) => (
                            <option key={p} value={p}>
                              {TRAINING_PHASE_LABELS[p]}
                            </option>
                          ))}
                        </SelectNative>
                      </div>

                      <div className="flex items-center gap-0.5 shrink-0">
                        <Badge variant="outline" className="font-mono mr-1">
                          {slot?.durationMinutes ?? 0}m
                        </Badge>
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7"
                          disabled={bIdx === 0}
                          onClick={() => moveBlock(bIdx, -1)}
                          aria-label="Block nach oben"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7"
                          disabled={bIdx === blocks.length - 1}
                          onClick={() => moveBlock(bIdx, 1)}
                          aria-label="Block nach unten"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </Button>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button
                              type="button"
                              size="icon"
                              variant="ghost"
                              className="h-7 w-7"
                              aria-label={`Aktionen für Block ${block.title}`}
                            >
                              <MoreHorizontal className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem
                              onSelect={() =>
                                void saveBlockToLibrary(block, "TEAM")
                              }
                            >
                              <BookmarkPlus className="h-4 w-4 text-primary" />
                              <span>Als Team-Block speichern</span>
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onSelect={() =>
                                void saveBlockToLibrary(block, "CLUB")
                              }
                            >
                              <BookmarkPlus className="h-4 w-4 text-muted-foreground" />
                              <span>Als Vereins-Block speichern</span>
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem
                              destructive
                              onSelect={() => removeBlock(block.id)}
                            >
                              <Trash2 className="h-4 w-4" />
                              <span>Block entfernen</span>
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    </div>

                    {/* Co-Trainer-Zuständigkeit & Station */}
                    <div className="grid gap-2 sm:grid-cols-2">
                      {coaches.length > 0 && (
                        <SelectNative
                          aria-label={`Zuständiger Trainer für Block ${block.title}`}
                          value={block.assignedCoachMemberId ?? ""}
                          onChange={(e) => {
                            const id = e.target.value || null;
                            const chosen = coaches.find((c) => c.id === id);
                            updateBlock(block.id, (b) => ({
                              ...b,
                              assignedCoachMemberId: id,
                              assignedCoachName: chosen
                                ? `${chosen.firstName} ${chosen.lastName}`
                                : null,
                            }));
                          }}
                          className="h-8 text-xs"
                        >
                          <option value="">Leitung: Gemeinsam / offen</option>
                          {coaches.map((c) => (
                            <option key={c.id} value={c.id}>
                              Leitung: {c.firstName} {c.lastName}
                            </option>
                          ))}
                        </SelectNative>
                      )}
                      <Input
                        aria-label={`Station oder Hallenteil für Block ${block.title}`}
                        placeholder="Optional: Station / Gruppe (z. B. TW-Gruppe, Halbfeld links)"
                        value={block.stationLabel ?? ""}
                        onChange={(e) =>
                          updateBlock(block.id, (b) => ({
                            ...b,
                            stationLabel: e.target.value || null,
                          }))
                        }
                        className="h-8 text-xs"
                      />
                    </div>

                    {/* Übungen innerhalb des Blocks */}
                    <div className="space-y-1.5 pl-2 border-l-2 border-border">
                      {block.exercises.map((ex, exIdx) => {
                        const exSlot = slot?.exercises[exIdx];
                        const isDetailsOpen = expandedExerciseId === ex.id;
                        const tooFewPlayers =
                          acceptedPlayersInfo != null &&
                          ex.minPlayers != null &&
                          ex.minPlayers > acceptedPlayersInfo.accepted;
                        return (
                          <div
                            key={ex.id}
                            className="rounded-lg border border-border/80 bg-muted/20 p-2 space-y-1.5"
                          >
                            <div className="grid gap-1.5 sm:grid-cols-12 items-center">
                              <div className="sm:col-span-6 flex items-center gap-1.5">
                                {exSlot?.clockRange && (
                                  <span className="font-mono text-[11px] text-muted-foreground shrink-0">
                                    {exSlot.clockRange}
                                  </span>
                                )}
                                <Input
                                  aria-label={`Übung ${exIdx + 1} Titel`}
                                  value={ex.title}
                                  onChange={(e) =>
                                    updateExercise(block.id, ex.id, {
                                      title: e.target.value,
                                    })
                                  }
                                  className="h-8 text-xs font-medium bg-background"
                                />
                              </div>
                              <Input
                                aria-label={`Übung ${exIdx + 1} Dauer`}
                                type="number"
                                min={1}
                                max={120}
                                value={ex.durationMinutes}
                                onChange={(e) =>
                                  updateExercise(block.id, ex.id, {
                                    durationMinutes: Math.max(
                                      1,
                                      Number(e.target.value) || 1
                                    ),
                                  })
                                }
                                className="h-8 text-xs font-mono bg-background sm:col-span-2"
                              />
                              <Input
                                aria-label={`Übung ${exIdx + 1} Material`}
                                placeholder="Material"
                                value={ex.equipment ?? ""}
                                onChange={(e) =>
                                  updateExercise(block.id, ex.id, {
                                    equipment: e.target.value || null,
                                  })
                                }
                                className="h-8 text-xs bg-background sm:col-span-2"
                              />
                              <div className="flex items-center justify-end gap-0.5 sm:col-span-2">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedExerciseId(
                                      isDetailsOpen ? null : ex.id
                                    )
                                  }
                                  className="rounded px-1.5 py-1 text-[11px] font-medium text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer"
                                >
                                  {isDetailsOpen ? "Weniger" : "Details"}
                                </button>
                                <DropdownMenu>
                                  <DropdownMenuTrigger asChild>
                                    <Button
                                      type="button"
                                      size="icon"
                                      variant="ghost"
                                      className="h-7 w-7"
                                      aria-label={`Aktionen für Übung ${ex.title}`}
                                    >
                                      <MoreHorizontal className="h-3.5 w-3.5" />
                                    </Button>
                                  </DropdownMenuTrigger>
                                  <DropdownMenuContent align="end">
                                    <DropdownMenuItem
                                      disabled={exIdx === 0}
                                      onSelect={() =>
                                        moveExercise(block.id, exIdx, -1)
                                      }
                                    >
                                      <ArrowUp className="h-3.5 w-3.5" />
                                      <span>Nach oben</span>
                                    </DropdownMenuItem>
                                    <DropdownMenuItem
                                      disabled={
                                        exIdx === block.exercises.length - 1
                                      }
                                      onSelect={() =>
                                        moveExercise(block.id, exIdx, 1)
                                      }
                                    >
                                      <ArrowDown className="h-3.5 w-3.5" />
                                      <span>Nach unten</span>
                                    </DropdownMenuItem>
                                    <DropdownMenuSeparator />
                                    <DropdownMenuItem
                                      onSelect={() =>
                                        void saveExerciseToLibrary(ex, "TEAM")
                                      }
                                    >
                                      <BookmarkPlus className="h-3.5 w-3.5 text-primary" />
                                      <span>Als Team-Übung speichern</span>
                                    </DropdownMenuItem>
                                    <DropdownMenuItem
                                      onSelect={() =>
                                        void saveExerciseToLibrary(ex, "CLUB")
                                      }
                                    >
                                      <BookmarkPlus className="h-3.5 w-3.5 text-muted-foreground" />
                                      <span>Als Vereins-Übung speichern</span>
                                    </DropdownMenuItem>
                                    <DropdownMenuSeparator />
                                    <DropdownMenuItem
                                      destructive
                                      onSelect={() =>
                                        removeExercise(block.id, ex.id)
                                      }
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                      <span>Entfernen</span>
                                    </DropdownMenuItem>
                                  </DropdownMenuContent>
                                </DropdownMenu>
                              </div>
                            </div>

                            {tooFewPlayers && (
                              <p className="text-[11px] text-amber-700 dark:text-amber-300">
                                Hinweis: Übung ab {ex.minPlayers} Spielern
                                empfohlen ({acceptedPlayersInfo.accepted}{" "}
                                zugesagt).
                              </p>
                            )}

                            {isDetailsOpen && (
                              <div className="grid gap-2 pt-1.5 border-t border-border/60">
                                <Input
                                  placeholder="Ablauf (auch fürs Team sichtbar, wenn freigegeben)…"
                                  value={ex.description ?? ex.notes ?? ""}
                                  onChange={(e) =>
                                    updateExercise(block.id, ex.id, {
                                      description: e.target.value || null,
                                    })
                                  }
                                  className="h-8 text-xs bg-background"
                                />
                                <Input
                                  placeholder="🔒 Coaching-Punkte / Trainer-Notiz (nur Trainer-Team)…"
                                  value={ex.coachingPoints ?? ""}
                                  onChange={(e) =>
                                    updateExercise(block.id, ex.id, {
                                      coachingPoints: e.target.value || null,
                                    })
                                  }
                                  className="h-8 text-xs bg-background"
                                />
                                {plays.length > 0 && (
                                  <SelectNative
                                    value={ex.tacticPlayId ?? ""}
                                    onChange={(e) => {
                                      const pid = e.target.value || null;
                                      const found = plays.find(
                                        (p) => p.id === pid
                                      );
                                      updateExercise(block.id, ex.id, {
                                        tacticPlayId: pid,
                                        tacticPlayTitle: found?.title ?? null,
                                      });
                                    }}
                                    className="h-8 text-xs bg-background"
                                  >
                                    <option value="">
                                      Playbook-Spielzug verknüpfen (optional)…
                                    </option>
                                    {plays.map((p) => (
                                      <option key={p.id} value={p.id}>
                                        {p.title}
                                      </option>
                                    ))}
                                  </SelectNative>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}

                      {/* Übung hinzufügen (Eigene, Praxis-Bibliothek oder ad-hoc) */}
                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          className="h-7 text-xs px-2"
                          onClick={() =>
                            setDrillPickerBlockId(
                              drillPickerBlockId === block.id ? null : block.id
                            )
                          }
                        >
                          <Search className="h-3 w-3 text-primary" />
                          Aus Bibliothek
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          className="h-7 text-xs px-2"
                          onClick={() => addExerciseToBlock(block.id)}
                        >
                          <Plus className="h-3 w-3" />
                          Eigene Übung
                        </Button>
                      </div>

                      {drillPickerBlockId === block.id && (
                        <div className="rounded-lg border border-primary/30 bg-background p-2 space-y-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <div className="inline-flex rounded-lg border border-border bg-muted/60 p-0.5 text-[11px] font-semibold">
                              <button
                                type="button"
                                onClick={() => setDrillPickerSource("own")}
                                className={`rounded-md px-2 py-0.5 transition-colors cursor-pointer ${
                                  drillPickerSource === "own"
                                    ? "bg-card text-foreground shadow-xs"
                                    : "text-muted-foreground hover:text-foreground"
                                }`}
                              >
                                Eigene ({drills.length})
                              </button>
                              <button
                                type="button"
                                onClick={() => setDrillPickerSource("catalog")}
                                className={`rounded-md px-2 py-0.5 transition-colors cursor-pointer ${
                                  drillPickerSource === "catalog"
                                    ? "bg-card text-foreground shadow-xs"
                                    : "text-muted-foreground hover:text-foreground"
                                }`}
                              >
                                Praxis-Bibliothek
                              </button>
                            </div>
                            <Input
                              value={drillSearch}
                              onChange={(e) => setDrillSearch(e.target.value)}
                              placeholder={
                                drillPickerSource === "own"
                                  ? "Eigene Übung suchen…"
                                  : "Praxis-Bibliothek durchsuchen…"
                              }
                              className="h-8 text-xs flex-1 min-w-[150px]"
                            />
                          </div>
                          <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto">
                            {drillPickerSource === "own" ? (
                              filteredDrills.length > 0 ? (
                                filteredDrills.slice(0, 12).map((d) => {
                                  const warn =
                                    acceptedPlayersInfo != null &&
                                    d.minPlayers != null &&
                                    d.minPlayers > acceptedPlayersInfo.accepted;
                                  return (
                                    <button
                                      key={d.id}
                                      type="button"
                                      onClick={() =>
                                        addExerciseToBlock(block.id, d)
                                      }
                                      className={`rounded-md border px-2 py-1 text-xs cursor-pointer transition-colors ${
                                        warn
                                          ? "border-amber-300 bg-amber-50/70 text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200"
                                          : "border-border bg-muted/40 hover:border-primary"
                                      }`}
                                    >
                                      + {d.title} ({d.durationMinutes}m)
                                      {warn ? ` ⚠ ab ${d.minPlayers}` : ""}
                                    </button>
                                  );
                                })
                              ) : (
                                <span className="text-xs text-muted-foreground">
                                  {drills.length === 0
                                    ? "Noch keine eigenen Übungen – wechsle auf „Praxis-Bibliothek“."
                                    : "Keine passende eigene Übung gefunden."}
                                </span>
                              )
                            ) : filteredCatalogDrills.length > 0 ? (
                              filteredCatalogDrills.slice(0, 12).map((d) => {
                                const warn =
                                  acceptedPlayersInfo != null &&
                                  d.minPlayers > acceptedPlayersInfo.accepted;
                                return (
                                  <button
                                    key={d.catalogKey}
                                    type="button"
                                    onClick={() =>
                                      addCatalogExerciseToBlock(block.id, d)
                                    }
                                    className={`rounded-md border px-2 py-1 text-xs cursor-pointer transition-colors ${
                                      warn
                                        ? "border-amber-300 bg-amber-50/70 text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200"
                                        : "border-border bg-muted/40 hover:border-primary"
                                    }`}
                                  >
                                    + {d.title} ({d.durationMinutes}m ·{" "}
                                    {
                                      LIBRARY_METHODOLOGY_SHORT_LABELS[
                                        d.methodology
                                      ]
                                    }
                                    ){warn ? ` ⚠ ab ${d.minPlayers}` : ""}
                                  </button>
                                );
                              })
                            ) : (
                              <span className="text-xs text-muted-foreground">
                                Keine passende Übung in der Praxis-Bibliothek.
                              </span>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {equipmentList.length > 0 && (
              <p className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                <Package className="h-3.5 w-3.5 text-primary shrink-0" />
                <span>
                  Automatische Material-Checkliste:{" "}
                  <strong className="text-foreground">
                    {equipmentList.join(" · ")}
                  </strong>
                </span>
              </p>
            )}
          </div>

          {/* Tags für Themen-Balance */}
          <div className="space-y-1.5">
            <Label className="text-xs">Schwerpunkt-Tags (für Themen-Balance)</Label>
            <div className="flex flex-wrap gap-1.5">
              {HANDBALL_DRILL_TAGS.slice(0, 14).map((tag) => {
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

          {/* Co-Trainer-Absprache (immer privat!) */}
          <div className="rounded-xl border border-border bg-muted/20 p-3 space-y-1.5">
            <Label
              htmlFor="tpb-coach-notes"
              className="flex items-center gap-1.5 text-xs font-semibold"
            >
              <Lock className="h-3.5 w-3.5 text-primary" />
              Interne Trainer- &amp; Co-Trainer-Notizen (nie fürs Team sichtbar)
            </Label>
            <textarea
              id="tpb-coach-notes"
              rows={2}
              value={coachPrepNotes}
              onChange={(e) => setCoachPrepNotes(e.target.value)}
              placeholder="z. B. Absprachen zum Aufbau, Rücksicht auf Rückkehrer nach Verletzung, Stations-Aufteilung…"
              className="w-full rounded-lg border border-input bg-background px-3 py-1.5 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </div>

          {/* Team-Veröffentlichung (bewusste Entscheidung, nur bei konkretem Training) */}
          {!isTemplate && (
            <div className="rounded-xl border border-border p-3 space-y-2.5">
              <label className="flex items-center gap-2 text-sm font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={isShared}
                  onChange={(e) => setIsShared(e.target.checked)}
                  className="h-4 w-4 accent-primary"
                />
                <Share2 className="h-4 w-4 text-primary" />
                <span>Trainingsinhalte fürs Team veröffentlichen</span>
              </label>
              <p className="text-xs text-muted-foreground">
                Wenn aktiviert, sehen Spieler und Eltern am Trainingstermin
                Schwerpunkt, Zeitplan und Übungsablauf. Interne Trainer-Notizen,
                Coaching-Punkte und Nachbereitungen bleiben immer verborgen.
              </p>
              {isShared && (
                <div className="space-y-1 pt-1">
                  <Label htmlFor="tpb-team-notice" className="text-xs">
                    Optionaler Hinweis fürs Team (z. B. Ausrüstung)
                  </Label>
                  <Input
                    id="tpb-team-notice"
                    placeholder="z. B. Bitte Laufschuhe für 15 Min. draußen mitbringen!"
                    value={teamNotice}
                    onChange={(e) => setTeamNotice(e.target.value)}
                    className="h-9 text-xs"
                  />
                </div>
              )}
            </div>
          )}

          {plan?.updatedByName && (
            <p className="text-[11px] text-muted-foreground">
              Zuletzt bearbeitet von <strong>{plan.updatedByName}</strong>
            </p>
          )}

          {error && (
            <p role="alert" className="text-xs font-medium text-destructive">
              {error}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Abbrechen
            </Button>
            <Button type="submit" disabled={saving}>
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              {isTemplate
                ? isEditing
                  ? "Vorlage speichern"
                  : "Vorlage erstellen"
                : isEditing
                  ? "Änderungen speichern"
                  : "Programm speichern"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
