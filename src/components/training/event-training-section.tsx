"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  BookmarkPlus,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Dumbbell,
  ExternalLink,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  MoreHorizontal,
  Package,
  Pencil,
  Plus,
  Printer,
  Share2,
  Trash2,
  Users,
  Waypoints,
} from "lucide-react";
import { DrillDiagramViewer } from "@/components/training/drill-diagram-viewer";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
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
import { ExternalAnchor } from "@/components/ui/external-link";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SelectNative } from "@/components/ui/select-native";
import { formatGermanDate } from "@/domain/date-time";
import type { EventDTO } from "@/domain/schemas/event";
import type { TeamMemberResponseDTO } from "@/domain/schemas/member";
import type { TacticPlayDTO } from "@/domain/schemas/tactic";
import {
  HALL_SPACE_LABELS,
  TRAINING_INTENSITY_LABELS,
  TRAINING_NOTE_CATEGORY_LABELS,
  TRAINING_PHASE_LABELS,
  TRAINING_SCOPE_LABELS,
  TRAINING_SESSION_STATUS_LABELS,
  type CarryOverNoteDTO,
  type DrillDTO,
  type TrainingBlockDTO,
  type TrainingPlanDTO,
  type TrainingScope,
} from "@/domain/schemas/training";
import {
  computeTrainingSchedule,
  evaluatePlayerCountFit,
} from "@/domain/services/training-helpers";
import { TrainingNotesPanel } from "./training-notes-panel";
import { TrainingPlanBuilderDialog } from "./training-plan-builder-dialog";

interface EventTrainingSectionProps {
  teamId: string;
  event: EventDTO;
  roster: TeamMemberResponseDTO[];
  isCoachingStaff: boolean;
  onChanged?: () => void;
}

export function EventTrainingSection({
  teamId,
  event,
  roster,
  isCoachingStaff,
  onChanged,
}: EventTrainingSectionProps) {
  const [plan, setPlan] = useState<TrainingPlanDTO | null>(null);
  const [carryOverNotes, setCarryOverNotes] = useState<CarryOverNoteDTO[]>([]);
  const [templates, setTemplates] = useState<TrainingPlanDTO[]>([]);
  const [recentSessions, setRecentSessions] = useState<TrainingPlanDTO[]>([]);
  const [drills, setDrills] = useState<DrillDTO[]>([]);
  const [libraryBlocks, setLibraryBlocks] = useState<TrainingBlockDTO[]>([]);
  const [plays, setPlays] = useState<TacticPlayDTO[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Quick-Apply wenn noch kein Programm vorhanden
  const [selectedSourceId, setSelectedSourceId] = useState("");
  const [applyingQuick, setApplyingQuick] = useState(false);

  // Share-Dialog / Toggle
  const [shareDialogOpen, setShareDialogOpen] = useState(false);
  const [shareNoticeDraft, setShareNoticeDraft] = useState("");
  const [togglingShare, setTogglingShare] = useState(false);

  // Save-as-Template Dialog
  const [saveTplOpen, setSaveTplOpen] = useState(false);
  const [saveTplTitle, setSaveTplTitle] = useState("");
  const [saveTplScope, setSaveTplScope] = useState<TrainingScope>("TEAM");
  const [savingTpl, setSavingTpl] = useState(false);

  // Builder & Delete
  const [builderOpen, setBuilderOpen] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [openDiagramId, setOpenDiagramId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    try {
      const requests: Array<Promise<Response | null>> = [
        fetch(
          `/api/v1/teams/${encodeURIComponent(teamId)}/events/${encodeURIComponent(event.id)}/training`,
          { cache: "no-store" }
        ),
      ];
      if (isCoachingStaff) {
        requests.push(
          fetch(
            `/api/v1/teams/${encodeURIComponent(teamId)}/training-plans?mode=all`,
            { cache: "no-store" }
          ),
          fetch(`/api/v1/teams/${encodeURIComponent(teamId)}/drills`, {
            cache: "no-store",
          }),
          fetch(`/api/v1/teams/${encodeURIComponent(teamId)}/training-blocks`, {
            cache: "no-store",
          }),
          fetch(`/api/v1/teams/${encodeURIComponent(teamId)}/tactics`, {
            cache: "no-store",
          })
        );
      }

      const [evPlanRes, plansRes, drillsRes, blocksRes, playsRes] =
        await Promise.all(requests);

      if (evPlanRes?.ok) {
        const data = await evPlanRes.json();
        setPlan(data.plan ?? null);
        setCarryOverNotes(data.carryOverNotes ?? []);
      }
      if (plansRes?.ok) {
        const all: TrainingPlanDTO[] = (await plansRes.json()).plans ?? [];
        const tpls = all.filter((p) => p.isTemplate);
        const sessions = all
          .filter((p) => !p.isTemplate && p.eventId !== event.id)
          .slice(0, 6);
        setTemplates(tpls);
        setRecentSessions(sessions);
        if (!selectedSourceId) {
          const first = tpls[0] ?? sessions[0];
          if (first) setSelectedSourceId(first.id);
        }
      }
      if (drillsRes?.ok) {
        setDrills((await drillsRes.json()).drills ?? []);
      }
      if (blocksRes?.ok) {
        setLibraryBlocks((await blocksRes.json()).blocks ?? []);
      }
      if (playsRes?.ok) {
        setPlays((await playsRes.json()).plays ?? []);
      }
      setError(null);
    } catch {
      setError("Trainingsprogramm konnte nicht geladen werden.");
    } finally {
      setLoading(false);
    }
  }, [teamId, event.id, isCoachingStaff, selectedSourceId]);

  useEffect(() => {
    let active = true;
    const requests: Array<Promise<Response | null>> = [
      fetch(
        `/api/v1/teams/${encodeURIComponent(teamId)}/events/${encodeURIComponent(event.id)}/training`,
        { cache: "no-store" }
      ),
    ];
    if (isCoachingStaff) {
      requests.push(
        fetch(
          `/api/v1/teams/${encodeURIComponent(teamId)}/training-plans?mode=all`,
          { cache: "no-store" }
        ),
        fetch(`/api/v1/teams/${encodeURIComponent(teamId)}/drills`, {
          cache: "no-store",
        }),
        fetch(`/api/v1/teams/${encodeURIComponent(teamId)}/training-blocks`, {
          cache: "no-store",
        }),
        fetch(`/api/v1/teams/${encodeURIComponent(teamId)}/tactics`, {
          cache: "no-store",
        })
      );
    }

    Promise.all(requests)
      .then(async ([evPlanRes, plansRes, drillsRes, blocksRes, playsRes]) => {
        if (!active) return;
        if (evPlanRes?.ok) {
          const data = await evPlanRes.json();
          setPlan(data.plan ?? null);
          setCarryOverNotes(data.carryOverNotes ?? []);
        }
        if (plansRes?.ok) {
          const all: TrainingPlanDTO[] = (await plansRes.json()).plans ?? [];
          const tpls = all.filter((p) => p.isTemplate);
          const sessions = all
            .filter((p) => !p.isTemplate && p.eventId !== event.id)
            .slice(0, 6);
          setTemplates(tpls);
          setRecentSessions(sessions);
          setSelectedSourceId((prev) => prev || (tpls[0] ?? sessions[0])?.id || "");
        }
        if (drillsRes?.ok) {
          setDrills((await drillsRes.json()).drills ?? []);
        }
        if (blocksRes?.ok) {
          setLibraryBlocks((await blocksRes.json()).blocks ?? []);
        }
        if (playsRes?.ok) {
          setPlays((await playsRes.json()).plays ?? []);
        }
        setError(null);
      })
      .catch(() => {
        if (active) setError("Trainingsprogramm konnte nicht geladen werden.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [teamId, event.id, isCoachingStaff]);

  const schedule = useMemo(
    () => (plan ? computeTrainingSchedule(plan.blocks, event.startAt) : []),
    [plan, event.startAt]
  );

  const acceptedInfo = useMemo(() => {
    const accepted = event.attendances.filter((a) => a.status === "ACCEPTED");
    const goalkeepers = accepted.filter(
      (a) => a.memberPrimaryPosition === "TW"
    ).length;
    return {
      total: accepted.length,
      goalkeepers,
      field: Math.max(0, accepted.length - goalkeepers),
    };
  }, [event.attendances]);

  const playerWarnings = useMemo(
    () =>
      plan && isCoachingStaff
        ? evaluatePlayerCountFit(plan.blocks, acceptedInfo.total)
        : [],
    [plan, isCoachingStaff, acceptedInfo.total]
  );

  async function handleQuickApply() {
    if (!selectedSourceId) return;
    setApplyingQuick(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(
        `/api/v1/teams/${encodeURIComponent(teamId)}/training-plans/${encodeURIComponent(selectedSourceId)}/apply`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            eventId: event.id,
            replaceExisting: false,
            isSharedWithTeam: false,
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error?.message || "Vorlage konnte nicht angewendet werden.");
        return;
      }
      setPlan(data.plan);
      setNotice("Vorlage als Entwurf übernommen. Du kannst sie jetzt anpassen oder freigeben.");
      onChanged?.();
    } finally {
      setApplyingQuick(false);
    }
  }

  async function handlePublishOrHide(nextShared: boolean, customNotice?: string) {
    if (!plan) return;
    setTogglingShare(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(
        `/api/v1/teams/${encodeURIComponent(teamId)}/training-plans/${encodeURIComponent(plan.id)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            isSharedWithTeam: nextShared,
            ...(customNotice !== undefined
              ? { teamNotice: customNotice || null }
              : {}),
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error?.message || "Freigabe konnte nicht geändert werden.");
        return;
      }
      setPlan(data.plan);
      setShareDialogOpen(false);
      setNotice(
        nextShared
          ? "Trainingsprogramm ist jetzt fürs Team sichtbar."
          : "Trainingsprogramm ist wieder nur für das Trainer-Team sichtbar."
      );
      onChanged?.();
    } finally {
      setTogglingShare(false);
    }
  }

  async function handleSaveAsTemplate(e: React.FormEvent) {
    e.preventDefault();
    if (!plan) return;
    setSavingTpl(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/v1/teams/${encodeURIComponent(teamId)}/training-plans/${encodeURIComponent(plan.id)}/save-as-template`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: saveTplTitle,
            scope: saveTplScope,
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error?.message || "Vorlage konnte nicht gespeichert werden.");
        return;
      }
      setSaveTplOpen(false);
      setNotice(`Als Trainingsvorlage „${data.plan.title}“ gespeichert.`);
      await loadData();
    } finally {
      setSavingTpl(false);
    }
  }

  async function handleDeletePlan() {
    if (!plan) return;
    const res = await fetch(
      `/api/v1/teams/${encodeURIComponent(teamId)}/training-plans/${encodeURIComponent(plan.id)}`,
      { method: "DELETE" }
    );
    if (res.ok) {
      setPlan(null);
      setDeleteConfirmOpen(false);
      setNotice("Trainingsprogramm vom Termin entfernt.");
      onChanged?.();
    }
  }

  async function handleResolveCarryOver(note: CarryOverNoteDTO) {
    const res = await fetch(
      `/api/v1/teams/${encodeURIComponent(teamId)}/training-plans/${encodeURIComponent(note.trainingPlanId)}/notes/${encodeURIComponent(note.id)}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isResolved: true }),
      }
    );
    if (res.ok) {
      setCarryOverNotes((prev) => prev.filter((n) => n.id !== note.id));
    }
  }

  if (loading) {
    return (
      <div className="rounded-xl border border-border p-4 text-xs text-muted-foreground flex items-center gap-2">
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
        Lade Trainingsprogramm…
      </div>
    );
  }

  // Spieler / Eltern sehen nichts, solange kein Trainingsprogramm veröffentlicht wurde
  if (!isCoachingStaff && !plan) {
    return null;
  }

  return (
    <div
      className="rounded-xl border border-border p-4 space-y-4"
      data-testid="event-training-section"
    >
      {/* Kopfzeile */}
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-1 min-w-0">
          <h3 className="text-sm font-bold flex items-center gap-1.5">
            <Dumbbell className="h-4 w-4 text-primary shrink-0" />
            <span>Trainingsprogramm</span>
          </h3>
          {plan && (
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge
                variant={
                  plan.totalPlannedMinutes <= plan.targetDurationMinutes
                    ? "fit"
                    : "unavailable"
                }
                className="font-mono"
              >
                {plan.totalPlannedMinutes} / {plan.targetDurationMinutes} Min.
              </Badge>
              {isCoachingStaff && (
                <Badge variant={plan.isSharedWithTeam ? "fit" : "outline"}>
                  {plan.isSharedWithTeam ? "Veröffentlicht" : "Nur Trainer"}
                </Badge>
              )}
              {isCoachingStaff && plan.status === "COMPLETED" && (
                <Badge variant="secondary">
                  {TRAINING_SESSION_STATUS_LABELS.COMPLETED}
                </Badge>
              )}
            </div>
          )}
        </div>

        {isCoachingStaff && plan && (
          <div className="flex items-center gap-1.5 shrink-0">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={togglingShare}
              onClick={() => {
                if (plan.isSharedWithTeam) {
                  void handlePublishOrHide(false);
                } else {
                  setShareNoticeDraft(plan.teamNotice ?? "");
                  setShareDialogOpen(true);
                }
              }}
            >
              {plan.isSharedWithTeam ? (
                <>
                  <EyeOff className="h-3.5 w-3.5" />
                  Verbergen
                </>
              ) : (
                <>
                  <Eye className="h-3.5 w-3.5 text-primary" />
                  Freigeben
                </>
              )}
            </Button>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="h-8 w-8"
                  aria-label="Weitere Aktionen fürs Trainingsprogramm"
                >
                  <MoreHorizontal className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onSelect={() => setBuilderOpen(true)}>
                  <Pencil className="h-4 w-4 text-muted-foreground" />
                  <span>Programm bearbeiten</span>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link
                    href={`/druck/training/${encodeURIComponent(event.id)}?teamId=${encodeURIComponent(teamId)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <Printer className="h-4 w-4 text-muted-foreground" />
                    <span>Klemmbrett-Zettel drucken (A4)</span>
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem
                  onSelect={() => {
                    setSaveTplTitle(plan.title);
                    setSaveTplScope("TEAM");
                    setSaveTplOpen(true);
                  }}
                >
                  <BookmarkPlus className="h-4 w-4 text-primary" />
                  <span>Als Trainingsvorlage speichern</span>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  destructive
                  onSelect={() => setDeleteConfirmOpen(true)}
                >
                  <Trash2 className="h-4 w-4" />
                  <span>Programm entfernen</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        )}
      </div>

      {/* Offene Mitnahme-Hinweise aus letzten Trainings (nur Trainer-Team) */}
      {isCoachingStaff && carryOverNotes.length > 0 && (
        <div className="rounded-lg border border-sky-200 bg-sky-50/70 dark:border-sky-900/60 dark:bg-sky-950/35 p-3 space-y-1.5 text-xs">
          <p className="font-bold text-sky-900 dark:text-sky-200">
            Mitnahme aus vorherigen Trainings ({carryOverNotes.length})
          </p>
          {carryOverNotes.map((n) => (
            <div
              key={n.id}
              className="flex items-start justify-between gap-2 text-sky-950 dark:text-sky-100"
            >
              <p>
                <strong>{TRAINING_NOTE_CATEGORY_LABELS[n.category]}:</strong>{" "}
                {n.content}
                {n.eventStartAt ? (
                  <span className="text-sky-800/75 dark:text-sky-300/75">
                    {" "}
                    ({formatGermanDate(n.eventStartAt)})
                  </span>
                ) : null}
              </p>
              <button
                type="button"
                onClick={() => void handleResolveCarryOver(n)}
                className="inline-flex items-center gap-1 shrink-0 rounded px-1.5 py-0.5 text-[11px] font-semibold hover:bg-sky-200/60 dark:hover:bg-sky-900/60 cursor-pointer"
                title="Als erledigt abhaken"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                Erledigt
              </button>
            </div>
          ))}
        </div>
      )}

      {error && (
        <p role="alert" className="text-xs font-medium text-destructive">
          {error}
        </p>
      )}
      {notice && (
        <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
          {notice}
        </p>
      )}

      {/* Zustand A: Noch kein Trainingsprogramm (nur Staff erreicht diesen Zweig) */}
      {!plan ? (
        <div className="space-y-3">
          <p className="text-xs text-muted-foreground">
            Für dieses Training ist noch kein Programm hinterlegt. Wende eine
            gespeicherte Vorlage an oder stelle Blöcke &amp; Übungen neu
            zusammen.
          </p>

          {(templates.length > 0 || recentSessions.length > 0) && (
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <SelectNative
                aria-label="Vorlage oder früheres Training auswählen"
                value={selectedSourceId}
                onChange={(e) => setSelectedSourceId(e.target.value)}
                className="h-9 text-xs flex-1"
              >
                {templates.length > 0 && (
                  <optgroup label="Gespeicherte Trainingsvorlagen">
                    {templates.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.title} ({t.totalPlannedMinutes} Min.
                        {t.scope === "CLUB" ? " · Verein" : ""})
                      </option>
                    ))}
                  </optgroup>
                )}
                {recentSessions.length > 0 && (
                  <optgroup label="Vorherige Trainings kopieren">
                    {recentSessions.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.title}
                        {s.event?.startAt
                          ? ` (${formatGermanDate(s.event.startAt)})`
                          : ""}
                      </option>
                    ))}
                  </optgroup>
                )}
              </SelectNative>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={!selectedSourceId || applyingQuick}
                onClick={handleQuickApply}
              >
                {applyingQuick && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Vorlage anwenden
              </Button>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              onClick={() => setBuilderOpen(true)}
            >
              <Plus className="h-3.5 w-3.5" />
              Programm erstellen
            </Button>
            <Link
              href="/training"
              className="text-xs font-semibold text-primary hover:underline"
            >
              Zur Trainings-Bibliothek
            </Link>
          </div>
        </div>
      ) : (
        /* Zustand B: Trainingsprogramm vorhanden */
        <div className="space-y-3.5">
          {/* Titel, Schwerpunkt & Metazeile */}
          <div className="space-y-1">
            <p className="font-bold text-sm text-foreground">{plan.title}</p>
            {plan.focus && (
              <p className="text-xs text-muted-foreground">
                Schwerpunkt: <span className="text-foreground">{plan.focus}</span>
              </p>
            )}
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
              <span>{TRAINING_INTENSITY_LABELS[plan.intensity]}</span>
              {plan.hallSpace && (
                <span>· {HALL_SPACE_LABELS[plan.hallSpace]}</span>
              )}
              {isCoachingStaff && (
                <span className="inline-flex items-center gap-1">
                  · <Users className="h-3 w-3 text-primary" />
                  {acceptedInfo.total} zugesagt
                  {acceptedInfo.goalkeepers > 0
                    ? ` (${acceptedInfo.goalkeepers} TW)`
                    : ""}
                </span>
              )}
              {isCoachingStaff && plan.updatedByName && (
                <span>· Bearbeitet von {plan.updatedByName}</span>
              )}
            </div>
          </div>

          {/* Team-Hinweis (wenn vorhanden) */}
          {plan.teamNotice && (
            <div className="rounded-lg border border-primary/25 bg-primary/8 px-3 py-2 text-xs text-foreground">
              <strong className="text-primary">Hinweis vom Trainer: </strong>
              {plan.teamNotice}
            </div>
          )}

          {/* Spielerzahl-Warnung (nur Staff) */}
          {isCoachingStaff && playerWarnings.length > 0 && (
            <div className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50/80 dark:border-amber-800 dark:bg-amber-950/40 px-3 py-2 text-xs text-amber-900 dark:text-amber-200">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>
                Aktuell {acceptedInfo.total} Zusagen – prüfe Übungen mit höherer
                Mindestzahl:{" "}
                {playerWarnings
                  .map((w) => `${w.exerciseTitle} (ab ${w.minPlayers})`)
                  .join(", ")}
              </span>
            </div>
          )}

          {/* Interne Trainer-Absprache (STRIKT STAFF-ONLY) */}
          {isCoachingStaff && plan.coachPrepNotes && (
            <div
              className="rounded-lg border border-border bg-muted/30 px-3 py-2 text-xs space-y-0.5"
              data-testid="coach-prep-notes"
            >
              <p className="flex items-center gap-1 font-semibold text-muted-foreground">
                <Lock className="h-3 w-3 text-primary" />
                Interne Trainer-Absprache
              </p>
              <p className="text-foreground whitespace-pre-wrap">
                {plan.coachPrepNotes}
              </p>
            </div>
          )}

          {/* Automatische Material-Checkliste (nur Staff prominent) */}
          {isCoachingStaff && plan.aggregatedEquipment.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="inline-flex items-center gap-1 font-semibold text-muted-foreground">
                <Package className="h-3.5 w-3.5 text-primary" />
                Material:
              </span>
              {plan.aggregatedEquipment.map((item) => (
                <Badge key={item} variant="outline" className="font-normal">
                  {item}
                </Badge>
              ))}
            </div>
          )}

          {/* Ablauf nach Blöcken & Live-Uhrzeiten */}
          <div className="space-y-2.5">
            {schedule.map((slot) => (
              <div
                key={slot.block.id}
                className="rounded-lg border border-border bg-muted/15 p-3 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                    {slot.clockRange && (
                      <span className="font-mono text-xs font-bold text-primary">
                        {slot.clockRange}
                      </span>
                    )}
                    <span className="font-bold text-xs text-foreground">
                      {slot.block.title}
                    </span>
                    <Badge variant="secondary" className="text-[11px]">
                      {TRAINING_PHASE_LABELS[slot.block.phase]}
                    </Badge>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
                    {isCoachingStaff && slot.block.assignedCoachName && (
                      <span className="font-medium text-foreground">
                        Leitung: {slot.block.assignedCoachName}
                      </span>
                    )}
                    {slot.block.stationLabel && (
                      <span>· {slot.block.stationLabel}</span>
                    )}
                    <span className="font-mono">{slot.durationMinutes} Min.</span>
                  </div>
                </div>

                <div className="space-y-1.5">
                  {slot.exercises.map(({ exercise, clockRange }) => (
                    <div
                      key={exercise.id}
                      className="rounded-md border border-border/70 bg-card px-2.5 py-2 text-xs space-y-1"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="font-semibold text-foreground">
                          {clockRange && (
                            <span className="font-mono text-[11px] text-muted-foreground mr-1.5">
                              {clockRange}
                            </span>
                          )}
                          {exercise.title}
                        </div>
                        <span className="inline-flex items-center gap-0.5 font-mono text-[11px] text-muted-foreground shrink-0">
                          <Clock className="h-3 w-3" />
                          {exercise.durationMinutes}m
                        </span>
                      </div>

                      {(exercise.description || exercise.notes) && (
                        <p className="text-muted-foreground whitespace-pre-wrap">
                          {exercise.description ?? exercise.notes}
                        </p>
                      )}

                      {exercise.diagramData && exercise.courtMode && (
                        <div className="pt-0.5">
                          <button
                            type="button"
                            onClick={() =>
                              setOpenDiagramId(
                                openDiagramId === exercise.id
                                  ? null
                                  : exercise.id
                              )
                            }
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary hover:underline cursor-pointer"
                          >
                            {openDiagramId === exercise.id ? (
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
                          {openDiagramId === exercise.id && (
                            <div className="pt-2">
                              <DrillDiagramViewer
                                courtMode={exercise.courtMode}
                                diagramData={exercise.diagramData}
                                variant="interactive"
                                title={exercise.title}
                              />
                            </div>
                          )}
                        </div>
                      )}

                      {isCoachingStaff && exercise.coachingPoints && (
                        <p className="text-[11px] text-foreground bg-muted/40 rounded px-2 py-1">
                          <span className="font-semibold text-primary">
                            Coaching-Punkte:{" "}
                          </span>
                          {exercise.coachingPoints}
                        </p>
                      )}

                      {isCoachingStaff && exercise.variations && (
                        <p className="text-[11px] text-muted-foreground">
                          <strong>Variationen:</strong> {exercise.variations}
                        </p>
                      )}

                      {(exercise.tacticPlayId || exercise.referenceUrl) && (
                        <div className="flex flex-wrap items-center gap-3 pt-0.5">
                          {exercise.tacticPlayId && (
                            <Link
                              href={`/taktik?playId=${encodeURIComponent(exercise.tacticPlayId)}`}
                              className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary hover:underline"
                            >
                              <Waypoints className="h-3 w-3" />
                              Playbook:{" "}
                              {exercise.tacticPlayTitle || "Spielzug öffnen"}
                            </Link>
                          )}
                          {exercise.referenceUrl && (
                            <ExternalAnchor
                              href={exercise.referenceUrl}
                              className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary hover:underline"
                            >
                              <ExternalLink className="h-3 w-3" />
                              Video / Link
                            </ExternalAnchor>
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>

          {/* Nachbereitung & Anmerkungen (STRIKT STAFF-ONLY) */}
          {isCoachingStaff && (
            <TrainingNotesPanel
              teamId={teamId}
              plan={plan}
              onChanged={() => {
                void loadData();
                onChanged?.();
              }}
            />
          )}
        </div>
      )}

      {/* Builder-Dialog */}
      {isCoachingStaff && (
        <TrainingPlanBuilderDialog
          key={`ev-tpb-${plan?.id ?? "new"}-${builderOpen}`}
          open={builderOpen}
          onOpenChange={setBuilderOpen}
          teamId={teamId}
          plan={plan}
          targetEvent={event}
          mode="session"
          drills={drills}
          libraryBlocks={libraryBlocks}
          plays={plays}
          roster={roster}
          carryOverNotes={carryOverNotes}
          onSaved={(saved) => {
            setPlan(saved);
            setNotice("Trainingsprogramm gespeichert.");
            onChanged?.();
          }}
          onLibraryChanged={() => void loadData()}
        />
      )}

      {/* Bewusster Freigabe-Dialog (mit Team-Hinweis) */}
      <Dialog open={shareDialogOpen} onOpenChange={setShareDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Share2 className="h-4 w-4 text-primary" />
              Trainingsprogramm fürs Team veröffentlichen
            </DialogTitle>
            <DialogDescription>
              Spieler und Eltern sehen dann Schwerpunkt, Zeitplan und
              Übungsabläufe direkt am Termin. Interne Trainer-Notizen,
              Coaching-Punkte und Nachbereitungen bleiben immer verborgen.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1">
              <Label htmlFor="share-team-notice">
                Optionaler Hinweis fürs Team
              </Label>
              <Input
                id="share-team-notice"
                placeholder="z. B. Laufschuhe für 15 Min. draußen mitbringen!"
                value={shareNoticeDraft}
                onChange={(e) => setShareNoticeDraft(e.target.value)}
              />
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <Button
                type="button"
                variant="outline"
                onClick={() => setShareDialogOpen(false)}
              >
                Abbrechen
              </Button>
              <Button
                type="button"
                disabled={togglingShare}
                onClick={() => void handlePublishOrHide(true, shareNoticeDraft)}
              >
                {togglingShare && <Loader2 className="h-4 w-4 animate-spin" />}
                Jetzt veröffentlichen
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Als Vorlage speichern */}
      <Dialog open={saveTplOpen} onOpenChange={setSaveTplOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Als Trainingsvorlage speichern</DialogTitle>
            <DialogDescription>
              Speichere dieses gesamte Training wiederverwendbar (ohne
              Nachbereitungsnotizen).
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveAsTemplate} className="space-y-3">
            <div className="space-y-1">
              <Label htmlFor="save-tpl-title">Vorlagenname *</Label>
              <Input
                id="save-tpl-title"
                required
                value={saveTplTitle}
                onChange={(e) => setSaveTplTitle(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="save-tpl-scope">Sichtbarkeit</Label>
              <SelectNative
                id="save-tpl-scope"
                value={saveTplScope}
                onChange={(e) =>
                  setSaveTplScope(e.target.value as TrainingScope)
                }
              >
                <option value="TEAM">{TRAINING_SCOPE_LABELS.TEAM}</option>
                <option value="CLUB">{TRAINING_SCOPE_LABELS.CLUB}</option>
              </SelectNative>
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <Button
                type="button"
                variant="outline"
                onClick={() => setSaveTplOpen(false)}
              >
                Abbrechen
              </Button>
              <Button type="submit" disabled={savingTpl}>
                {savingTpl && <Loader2 className="h-4 w-4 animate-spin" />}
                Vorlage speichern
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* ConfirmDialog statt window.confirm */}
      <ConfirmDialog
        open={deleteConfirmOpen}
        onOpenChange={setDeleteConfirmOpen}
        title="Trainingsprogramm entfernen?"
        description="Das Trainingsprogramm inklusive zugehöriger Nachbereitungsnotizen wird von diesem Termin entfernt. Gespeicherte Vorlagen, Blöcke und Übungen bleiben erhalten."
        confirmLabel="Programm entfernen"
        onConfirm={handleDeletePlan}
      />
    </div>
  );
}
