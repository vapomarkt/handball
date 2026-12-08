"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  BookOpen,
  Calendar,
  CheckCircle2,
  Clock,
  Copy,
  Dumbbell,
  Eye,
  EyeOff,
  FileText,
  Layers,
  Loader2,
  MessageSquare,
  MoreHorizontal,
  Package,
  Pencil,
  Plus,
  Printer,
  Search,
  Sparkles,
  Trash2,
  Users,
  Waypoints,
} from "lucide-react";
import { useAppContext } from "@/components/providers/app-context";
import { ApplyTemplateDialog } from "@/components/training/apply-template-dialog";
import { DrillDiagramViewer } from "@/components/training/drill-diagram-viewer";
import { DrillFormDialog } from "@/components/training/drill-form-dialog";
import { EventTrainingSection } from "@/components/training/event-training-section";
import { TrainingBalanceCard } from "@/components/training/training-balance-card";
import { TrainingBlockDialog } from "@/components/training/training-block-dialog";
import { TrainingPlanBuilderDialog } from "@/components/training/training-plan-builder-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  CARD_ACTION_LAYER_CLASS,
  CARD_OVERLAY_TRIGGER_CLASS,
  Card,
  CardContent,
} from "@/components/ui/card";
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
import { CardListSkeleton, EmptyState } from "@/components/ui/empty-state";
import { FilterChips } from "@/components/ui/filter-chips";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { SelectNative } from "@/components/ui/select-native";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatGermanDate, formatGermanTime } from "@/domain/date-time";
import type { EventDTO } from "@/domain/schemas/event";
import { isCoachingStaffMember } from "@/domain/schemas/handball";
import type { TeamMemberResponseDTO } from "@/domain/schemas/member";
import type { TacticPlayDTO } from "@/domain/schemas/tactic";
import {
  HALL_SPACE_LABELS,
  HANDBALL_DRILL_TAGS,
  TRAINING_NOTE_CATEGORY_LABELS,
  TRAINING_PHASE_LABELS,
  TRAINING_PHASE_ORDER,
  TRAINING_SESSION_STATUS_LABELS,
  type CarryOverNoteDTO,
  type DrillDTO,
  type TrainingBlockDTO,
  type TrainingPhaseType,
  type TrainingPlanDTO,
} from "@/domain/schemas/training";
import { computeTrainingBalance } from "@/domain/services/training-helpers";
import { cn } from "@/lib/utils";

type ActiveTab = "sessions" | "templates" | "blocks" | "drills";
type SessionFilter = "UPCOMING" | "PAST" | "ALL";
type ScopeFilter = "ALL" | "TEAM" | "CLUB";

export default function TrainingPage() {
  const { me, activeTeam } = useAppContext();

  const [tab, setTab] = useState<ActiveTab>("sessions");
  const [sessionFilter, setSessionFilter] = useState<SessionFilter>("UPCOMING");
  const [scopeFilter, setScopeFilter] = useState<ScopeFilter>("ALL");
  const [phaseFilter, setPhaseFilter] = useState<"ALL" | TrainingPhaseType>(
    "ALL"
  );
  const [tagFilter, setTagFilter] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState("");

  const [events, setEvents] = useState<EventDTO[]>([]);
  const [plans, setPlans] = useState<TrainingPlanDTO[]>([]);
  const [blocks, setBlocks] = useState<TrainingBlockDTO[]>([]);
  const [drills, setDrills] = useState<DrillDTO[]>([]);
  const [plays, setPlays] = useState<TacticPlayDTO[]>([]);
  const [roster, setRoster] = useState<TeamMemberResponseDTO[]>([]);
  const [carryOverNotes, setCarryOverNotes] = useState<CarryOverNoteDTO[]>([]);

  const [loading, setLoading] = useState(true);
  const [importingStarter, setImportingStarter] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  // Dialogs
  const [selectedEventDetail, setSelectedEventDetail] =
    useState<EventDTO | null>(null);
  const [builderState, setBuilderState] = useState<{
    open: boolean;
    mode: "template" | "session";
    plan: TrainingPlanDTO | null;
    event: EventDTO | null;
  }>({ open: false, mode: "template", plan: null, event: null });

  const [applySourcePlan, setApplySourcePlan] =
    useState<TrainingPlanDTO | null>(null);
  const [blockDialogState, setBlockDialogState] = useState<{
    open: boolean;
    block: TrainingBlockDTO | null;
  }>({ open: false, block: null });
  const [drillDialogState, setDrillDialogState] = useState<{
    open: boolean;
    drill: DrillDTO | null;
  }>({ open: false, drill: null });

  // Confirm Dialogs
  const [deletePlanTarget, setDeletePlanTarget] =
    useState<TrainingPlanDTO | null>(null);
  const [deleteBlockTarget, setDeleteBlockTarget] =
    useState<TrainingBlockDTO | null>(null);
  const [deleteDrillTarget, setDeleteDrillTarget] = useState<DrillDTO | null>(
    null
  );

  const isCoachingStaff = isCoachingStaffMember(activeTeam);

  const loadAll = useCallback(async () => {
    if (!activeTeam || !isCoachingStaff) {
      setLoading(false);
      return;
    }
    const tid = encodeURIComponent(activeTeam.teamId);
    try {
      const [evRes, pRes, bRes, dRes, plRes, rRes, coRes] = await Promise.all([
        fetch(`/api/v1/teams/${tid}/events`, { cache: "no-store" }),
        fetch(`/api/v1/teams/${tid}/training-plans?mode=all`, {
          cache: "no-store",
        }),
        fetch(`/api/v1/teams/${tid}/training-blocks`, { cache: "no-store" }),
        fetch(`/api/v1/teams/${tid}/drills`, { cache: "no-store" }),
        fetch(`/api/v1/teams/${tid}/tactics`, { cache: "no-store" }),
        fetch(`/api/v1/teams/${tid}/members`, { cache: "no-store" }),
        fetch(`/api/v1/teams/${tid}/training-notes/carry-over`, {
          cache: "no-store",
        }),
      ]);

      if (evRes.ok) setEvents((await evRes.json()).events ?? []);
      if (pRes.ok) setPlans((await pRes.json()).plans ?? []);
      if (bRes.ok) setBlocks((await bRes.json()).blocks ?? []);
      if (dRes.ok) setDrills((await dRes.json()).drills ?? []);
      if (plRes.ok) setPlays((await plRes.json()).plays ?? []);
      if (rRes.ok) setRoster((await rRes.json()).members ?? []);
      if (coRes.ok) setCarryOverNotes((await coRes.json()).notes ?? []);
    } finally {
      setLoading(false);
    }
  }, [activeTeam, isCoachingStaff]);

  const [referenceNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (!activeTeam || !isCoachingStaff) return;
    let active = true;
    const tid = encodeURIComponent(activeTeam.teamId);
    Promise.all([
      fetch(`/api/v1/teams/${tid}/events`, { cache: "no-store" }),
      fetch(`/api/v1/teams/${tid}/training-plans?mode=all`, {
        cache: "no-store",
      }),
      fetch(`/api/v1/teams/${tid}/training-blocks`, { cache: "no-store" }),
      fetch(`/api/v1/teams/${tid}/drills`, { cache: "no-store" }),
      fetch(`/api/v1/teams/${tid}/tactics`, { cache: "no-store" }),
      fetch(`/api/v1/teams/${tid}/members`, { cache: "no-store" }),
      fetch(`/api/v1/teams/${tid}/training-notes/carry-over`, {
        cache: "no-store",
      }),
    ])
      .then(async ([evRes, pRes, bRes, dRes, plRes, rRes, coRes]) => {
        if (!active) return;
        if (evRes.ok) setEvents((await evRes.json()).events ?? []);
        if (pRes.ok) setPlans((await pRes.json()).plans ?? []);
        if (bRes.ok) setBlocks((await bRes.json()).blocks ?? []);
        if (dRes.ok) setDrills((await dRes.json()).drills ?? []);
        if (plRes.ok) setPlays((await plRes.json()).plays ?? []);
        if (rRes.ok) setRoster((await rRes.json()).members ?? []);
        if (coRes.ok) setCarryOverNotes((await coRes.json()).notes ?? []);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [activeTeam, isCoachingStaff]);

  const trainingEvents = useMemo(
    () => events.filter((e) => e.type === "TRAINING"),
    [events]
  );

  const planByEventId = useMemo(() => {
    const map = new Map<string, TrainingPlanDTO>();
    for (const p of plans) {
      if (!p.isTemplate && p.eventId) {
        map.set(p.eventId, p);
      }
    }
    return map;
  }, [plans]);

  const filteredSessions = useMemo(() => {
    const nowMs = referenceNowMs - 3 * 60 * 60 * 1000;
    const list = trainingEvents.filter((ev) => {
      const ts = new Date(ev.startAt).getTime();
      if (sessionFilter === "UPCOMING") return ts >= nowMs;
      if (sessionFilter === "PAST") return ts < nowMs;
      return true;
    });
    return list.sort((a, b) =>
      sessionFilter === "PAST"
        ? b.startAt.localeCompare(a.startAt)
        : a.startAt.localeCompare(b.startAt)
    );
  }, [trainingEvents, sessionFilter, referenceNowMs]);

  const templates = useMemo(
    () => plans.filter((p) => p.isTemplate),
    [plans]
  );

  const filteredTemplates = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return templates.filter((t) => {
      if (scopeFilter !== "ALL" && t.scope !== scopeFilter) return false;
      if (
        q &&
        !t.title.toLowerCase().includes(q) &&
        !(t.focus ?? "").toLowerCase().includes(q) &&
        !t.tags.some((tag) => tag.toLowerCase().includes(q))
      ) {
        return false;
      }
      return true;
    });
  }, [templates, scopeFilter, searchQuery]);

  const filteredBlocks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return blocks.filter((b) => {
      if (scopeFilter !== "ALL" && b.scope !== scopeFilter) return false;
      if (phaseFilter !== "ALL" && b.phase !== phaseFilter) return false;
      if (
        q &&
        !b.title.toLowerCase().includes(q) &&
        !(b.description ?? "").toLowerCase().includes(q) &&
        !b.tags.some((tag) => tag.toLowerCase().includes(q))
      ) {
        return false;
      }
      return true;
    });
  }, [blocks, scopeFilter, phaseFilter, searchQuery]);

  const filteredDrills = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return drills.filter((d) => {
      if (scopeFilter !== "ALL" && d.scope !== scopeFilter) return false;
      if (phaseFilter !== "ALL" && d.phase !== phaseFilter) return false;
      if (tagFilter !== "ALL" && !d.tags.includes(tagFilter)) return false;
      if (
        q &&
        !d.title.toLowerCase().includes(q) &&
        !(d.description ?? "").toLowerCase().includes(q) &&
        !(d.equipment ?? "").toLowerCase().includes(q) &&
        !d.tags.some((tag) => tag.toLowerCase().includes(q))
      ) {
        return false;
      }
      return true;
    });
  }, [drills, scopeFilter, phaseFilter, tagFilter, searchQuery]);

  const balance = useMemo(() => computeTrainingBalance(plans), [plans]);

  async function handleImportStarterPack() {
    if (!activeTeam) return;
    setImportingStarter(true);
    setStatusMessage(null);
    try {
      const res = await fetch(
        `/api/v1/teams/${encodeURIComponent(activeTeam.teamId)}/training-starter-pack`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ scope: "CLUB" }),
        }
      );
      if (res.ok) {
        const { result } = await res.json();
        const totalAdded =
          result.drillsCreated + result.blocksCreated + result.templatesCreated;
        setStatusMessage(
          totalAdded > 0
            ? `Starterpaket geladen: ${result.drillsCreated} Übungen, ${result.blocksCreated} Blöcke, ${result.templatesCreated} Vorlage.`
            : "Das Handball-Starterpaket ist bereits vollständig vorhanden."
        );
        await loadAll();
      }
    } finally {
      setImportingStarter(false);
    }
  }

  async function handleToggleShare(plan: TrainingPlanDTO) {
    if (!activeTeam) return;
    const res = await fetch(
      `/api/v1/teams/${encodeURIComponent(activeTeam.teamId)}/training-plans/${encodeURIComponent(plan.id)}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isSharedWithTeam: !plan.isSharedWithTeam }),
      }
    );
    if (res.ok) await loadAll();
  }

  async function handleResolveCarryOver(note: CarryOverNoteDTO) {
    if (!activeTeam) return;
    const res = await fetch(
      `/api/v1/teams/${encodeURIComponent(activeTeam.teamId)}/training-plans/${encodeURIComponent(note.trainingPlanId)}/notes/${encodeURIComponent(note.id)}`,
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

  async function handleDuplicateTemplate(plan: TrainingPlanDTO) {
    if (!activeTeam) return;
    const res = await fetch(
      `/api/v1/teams/${encodeURIComponent(activeTeam.teamId)}/training-plans/${encodeURIComponent(plan.id)}/save-as-template`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: `${plan.title} (Kopie)`,
          scope: "TEAM",
        }),
      }
    );
    if (res.ok) {
      setStatusMessage("Vorlage für dein Team kopiert.");
      await loadAll();
    }
  }

  async function confirmDeletePlan() {
    if (!activeTeam || !deletePlanTarget) return;
    const res = await fetch(
      `/api/v1/teams/${encodeURIComponent(activeTeam.teamId)}/training-plans/${encodeURIComponent(deletePlanTarget.id)}`,
      { method: "DELETE" }
    );
    if (res.ok) {
      setDeletePlanTarget(null);
      await loadAll();
    }
  }

  async function confirmDeleteBlock() {
    if (!activeTeam || !deleteBlockTarget) return;
    const res = await fetch(
      `/api/v1/teams/${encodeURIComponent(activeTeam.teamId)}/training-blocks/${encodeURIComponent(deleteBlockTarget.id)}`,
      { method: "DELETE" }
    );
    if (res.ok) {
      setDeleteBlockTarget(null);
      await loadAll();
    }
  }

  async function confirmDeleteDrill() {
    if (!activeTeam || !deleteDrillTarget) return;
    const res = await fetch(
      `/api/v1/teams/${encodeURIComponent(activeTeam.teamId)}/drills/${encodeURIComponent(deleteDrillTarget.id)}`,
      { method: "DELETE" }
    );
    if (res.ok) {
      setDeleteDrillTarget(null);
      await loadAll();
    }
  }

  if (!activeTeam || !me) return null;

  // Strikte Rollen-Adaptivität: Nicht-Trainer werden ruhig auf Termine verwiesen
  if (!isCoachingStaff) {
    return (
      <div className="space-y-5">
        <PageHeader title="Training" subtitle={activeTeam.teamName} />
        <EmptyState
          icon={<Dumbbell className="h-5 w-5" />}
          title="Trainingsplanung für das Trainer-Team"
          description="Veröffentlichte Trainingsinhalte findest du direkt am jeweiligen Trainingstermin unter Termine."
          action={
            <Button asChild size="sm">
              <Link href="/termine">Zu den Terminen</Link>
            </Button>
          }
        />
      </div>
    );
  }

  const nextUpcomingTraining = trainingEvents
    .filter(
      (e) =>
        !e.isCancelled &&
        new Date(e.startAt).getTime() >= referenceNowMs - 3 * 60 * 60 * 1000
    )
    .sort((a, b) => a.startAt.localeCompare(b.startAt))[0];

  function handlePrimaryCta() {
    if (tab === "drills") {
      setDrillDialogState({ open: true, drill: null });
    } else if (tab === "blocks") {
      setBlockDialogState({ open: true, block: null });
    } else if (tab === "templates") {
      setBuilderState({
        open: true,
        mode: "template",
        plan: null,
        event: null,
      });
    } else if (nextUpcomingTraining) {
      const existing = planByEventId.get(nextUpcomingTraining.id) ?? null;
      setBuilderState({
        open: true,
        mode: "session",
        plan: existing,
        event: nextUpcomingTraining,
      });
    } else {
      setBuilderState({
        open: true,
        mode: "template",
        plan: null,
        event: null,
      });
    }
  }

  const primaryCtaLabel =
    tab === "drills"
      ? "Neue Übung"
      : tab === "blocks"
        ? "Neuer Block"
        : tab === "templates"
          ? "Neue Vorlage"
          : nextUpcomingTraining
            ? "Nächstes Training planen"
            : "Neue Vorlage";

  return (
    <div className="space-y-5">
      {/* Kompakter Header: max. 2 Aktionen (1× Primary + Overflow) */}
      <PageHeader
        title="Training"
        subtitle={`${activeTeam.teamName} · Programme, Blöcke, Übungen & Nachbereitung`}
        actions={
          <>
            <Button onClick={handlePrimaryCta}>
              <Plus className="h-4 w-4" />
              {primaryCtaLabel}
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  size="icon"
                  variant="outline"
                  aria-label="Weitere Trainings-Aktionen"
                >
                  <MoreHorizontal className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem asChild>
                  <Link href="/training/bibliothek">
                    <BookOpen className="h-4 w-4 text-primary" />
                    <span>Handball Praxis-Bibliothek stöbern</span>
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem
                  disabled={importingStarter}
                  onSelect={() => void handleImportStarterPack()}
                >
                  {importingStarter ? (
                    <Loader2 className="h-4 w-4 animate-spin text-primary" />
                  ) : (
                    <Sparkles className="h-4 w-4 text-muted-foreground" />
                  )}
                  <span>Kompakt-Starterpaket laden</span>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild>
                  <Link href="/termine?action=new">
                    <Calendar className="h-4 w-4 text-muted-foreground" />
                    <span>Neuen Trainingstermin anlegen</span>
                  </Link>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </>
        }
      />

      {statusMessage && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/80 dark:border-emerald-900/60 dark:bg-emerald-950/40 px-3.5 py-2.5 text-xs font-medium text-emerald-900 dark:text-emerald-200">
          <span>{statusMessage}</span>
          <button
            type="button"
            onClick={() => setStatusMessage(null)}
            className="text-xs underline cursor-pointer"
          >
            OK
          </button>
        </div>
      )}

      {/* 4 ruhige Segmented Tabs + freiwilliger Zugang zur Praxis-Bibliothek */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Tabs value={tab} onValueChange={(v) => setTab(v as ActiveTab)}>
          <TabsList>
            <TabsTrigger value="sessions">
              <Calendar className="h-4 w-4" />
              Einheiten ({trainingEvents.length})
            </TabsTrigger>
            <TabsTrigger value="templates">
              <FileText className="h-4 w-4" />
              Vorlagen ({templates.length})
            </TabsTrigger>
            <TabsTrigger value="blocks">
              <Layers className="h-4 w-4" />
              Blöcke ({blocks.length})
            </TabsTrigger>
            <TabsTrigger value="drills">
              <BookOpen className="h-4 w-4" />
              Übungen ({drills.length})
            </TabsTrigger>
          </TabsList>
        </Tabs>

        <Button asChild size="sm" variant="outline">
          <Link
            href={
              tab === "templates"
                ? "/training/bibliothek?tab=templates"
                : tab === "blocks"
                  ? "/training/bibliothek?tab=blocks"
                  : "/training/bibliothek?tab=drills"
            }
          >
            <Sparkles className="h-4 w-4 text-primary" />
            Praxis-Bibliothek
          </Link>
        </Button>
      </div>

      {/* ================================================================ */}
      {/* TAB 1: KONKRETE TRAININGSEINHEITEN & NACHBEREITUNG               */}
      {/* ================================================================ */}
      {tab === "sessions" && (
        <div className="space-y-4">
          {/* Offene Mitnahme-Notizen (nur wenn vorhanden) */}
          {carryOverNotes.length > 0 && (
            <Card className="border-sky-200 bg-sky-50/50 dark:border-sky-900/60 dark:bg-sky-950/25">
              <CardContent className="p-3.5 space-y-2 text-xs">
                <p className="font-bold text-sky-900 dark:text-sky-200">
                  Offene Hinweise aus letzten Trainings ({carryOverNotes.length})
                </p>
                <div className="space-y-1.5">
                  {carryOverNotes.slice(0, 4).map((note) => (
                    <div
                      key={note.id}
                      className="flex items-start justify-between gap-2 text-sky-950 dark:text-sky-100"
                    >
                      <p>
                        <strong>
                          {TRAINING_NOTE_CATEGORY_LABELS[note.category]}:
                        </strong>{" "}
                        {note.content}
                        {note.eventStartAt ? (
                          <span className="text-sky-800/75 dark:text-sky-300/75">
                            {" "}
                            · {formatGermanDate(note.eventStartAt)}
                          </span>
                        ) : null}
                      </p>
                      <button
                        type="button"
                        onClick={() => void handleResolveCarryOver(note)}
                        className="inline-flex items-center gap-1 shrink-0 rounded px-1.5 py-0.5 font-semibold hover:bg-sky-200/60 dark:hover:bg-sky-900/60 cursor-pointer"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Erledigt
                      </button>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}

          {/* 6-Wochen-Themen-Balance */}
          <TrainingBalanceCard balance={balance} />

          <FilterChips<SessionFilter>
            ariaLabel="Trainingszeitraum filtern"
            value={sessionFilter}
            onChange={setSessionFilter}
            options={[
              { value: "UPCOMING", label: "Anstehend" },
              { value: "PAST", label: "Vergangen / Nachbereitung" },
              { value: "ALL", label: "Alle Trainings" },
            ]}
          />

          {loading ? (
            <CardListSkeleton count={3} />
          ) : filteredSessions.length === 0 ? (
            <EmptyState
              icon={<Calendar className="h-5 w-5" />}
              title="Keine Trainingstermine in dieser Ansicht"
              description="Lege unter Termine Einzel- oder Serientrainings an – anschließend kannst du hier direkt Programme zuweisen."
              action={
                <Button asChild size="sm">
                  <Link href="/termine?action=new">
                    <Plus className="h-4 w-4" />
                    Trainingstermin anlegen
                  </Link>
                </Button>
              }
            />
          ) : (
            <div className="space-y-3">
              {filteredSessions.map((ev) => {
                const plan = planByEventId.get(ev.id) ?? null;
                return (
                  <Card
                    key={ev.id}
                    interactive
                    data-testid={`training-session-card-${ev.id}`}
                    className={cn(ev.isCancelled && "opacity-70")}
                  >
                    <CardContent className="p-4">
                      <div className="flex items-start justify-between gap-2.5">
                        <div className="space-y-1.5 min-w-0">
                          {/* Max. 2–3 handlungsrelevante Badges */}
                          <div className="flex flex-wrap items-center gap-1.5">
                            {ev.isCancelled ? (
                              <Badge variant="injured">Abgesagt</Badge>
                            ) : plan ? (
                              <>
                                <Badge
                                  variant={
                                    plan.isSharedWithTeam ? "fit" : "outline"
                                  }
                                >
                                  {plan.isSharedWithTeam
                                    ? "Veröffentlicht"
                                    : "Nur Trainer"}
                                </Badge>
                                <Badge variant="secondary" className="font-mono">
                                  {plan.totalPlannedMinutes} /{" "}
                                  {plan.targetDurationMinutes} Min.
                                </Badge>
                                {plan.status === "COMPLETED" && (
                                  <Badge variant="fit">
                                    {TRAINING_SESSION_STATUS_LABELS.COMPLETED}
                                  </Badge>
                                )}
                              </>
                            ) : (
                              <Badge variant="unavailable">Ohne Programm</Badge>
                            )}
                          </div>

                          <h2 className="font-bold text-base leading-snug">
                            <button
                              type="button"
                              onClick={() => setSelectedEventDetail(ev)}
                              className={cn(
                                CARD_OVERLAY_TRIGGER_CLASS,
                                "transition-colors group-hover:text-primary"
                              )}
                            >
                              {plan ? plan.title : ev.title}
                            </button>
                          </h2>

                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                            <span className="inline-flex items-center gap-1 font-medium text-foreground">
                              <Clock className="h-3.5 w-3.5 text-primary" />
                              {formatGermanDate(ev.startAt, {
                                includeWeekday: true,
                              })}{" "}
                              · {formatGermanTime(ev.startAt)}
                              {ev.endAt ? `–${formatGermanTime(ev.endAt)}` : ""}{" "}
                              Uhr
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <Users className="h-3.5 w-3.5 text-emerald-600" />
                              {ev.summary.accepted} zugesagt
                            </span>
                            {plan && plan.sessionNotes.length > 0 && (
                              <span className="inline-flex items-center gap-1">
                                <MessageSquare className="h-3.5 w-3.5 text-primary" />
                                {plan.sessionNotes.length}{" "}
                                {plan.sessionNotes.length === 1
                                  ? "Notiz"
                                  : "Notizen"}
                              </span>
                            )}
                          </div>

                          {plan?.focus && (
                            <p className="text-xs text-muted-foreground truncate">
                              Schwerpunkt: {plan.focus}
                            </p>
                          )}
                        </div>

                        <div
                          className={cn(
                            CARD_ACTION_LAYER_CLASS,
                            "flex items-center gap-1 shrink-0"
                          )}
                        >
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              setBuilderState({
                                open: true,
                                mode: "session",
                                plan,
                                event: ev,
                              })
                            }
                          >
                            {plan ? "Bearbeiten" : "Planen"}
                          </Button>

                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button
                                type="button"
                                size="icon"
                                variant="ghost"
                                className="h-9 w-9 text-muted-foreground"
                                aria-label={`Aktionen für ${ev.title}`}
                              >
                                <MoreHorizontal className="h-4 w-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem
                                onSelect={() => setSelectedEventDetail(ev)}
                              >
                                <Dumbbell className="h-4 w-4 text-primary" />
                                <span>Ablauf &amp; Nachbereitung öffnen</span>
                              </DropdownMenuItem>
                              {plan && (
                                <>
                                  <DropdownMenuItem
                                    onSelect={() => void handleToggleShare(plan)}
                                  >
                                    {plan.isSharedWithTeam ? (
                                      <EyeOff className="h-4 w-4 text-muted-foreground" />
                                    ) : (
                                      <Eye className="h-4 w-4 text-primary" />
                                    )}
                                    <span>
                                      {plan.isSharedWithTeam
                                        ? "Fürs Team verbergen"
                                        : "Fürs Team veröffentlichen"}
                                    </span>
                                  </DropdownMenuItem>
                                  <DropdownMenuItem
                                    onSelect={() => setApplySourcePlan(plan)}
                                  >
                                    <Copy className="h-4 w-4 text-muted-foreground" />
                                    <span>Auf anderen Termin kopieren</span>
                                  </DropdownMenuItem>
                                  <DropdownMenuItem asChild>
                                    <Link
                                      href={`/druck/training/${encodeURIComponent(ev.id)}?teamId=${encodeURIComponent(activeTeam.teamId)}`}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                    >
                                      <Printer className="h-4 w-4 text-muted-foreground" />
                                      <span>Klemmbrett-Zettel drucken (A4)</span>
                                    </Link>
                                  </DropdownMenuItem>
                                  <DropdownMenuSeparator />
                                  <DropdownMenuItem
                                    destructive
                                    onSelect={() => setDeletePlanTarget(plan)}
                                  >
                                    <Trash2 className="h-4 w-4" />
                                    <span>Programm entfernen</span>
                                  </DropdownMenuItem>
                                </>
                              )}
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ================================================================ */}
      {/* TAB 2: GANZE TRAININGSVORLAGEN (Ebene 3)                         */}
      {/* ================================================================ */}
      {tab === "templates" && (
        <div className="space-y-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <FilterChips<ScopeFilter>
              ariaLabel="Sichtbarkeit filtern"
              value={scopeFilter}
              onChange={setScopeFilter}
              options={[
                { value: "ALL", label: "Alle" },
                { value: "TEAM", label: "Mein Team" },
                { value: "CLUB", label: "Vereinsweit" },
              ]}
            />
            <div className="relative sm:w-64">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Vorlage suchen…"
                className="h-9 pl-8 text-xs"
              />
            </div>
          </div>

          {loading ? (
            <CardListSkeleton count={3} />
          ) : filteredTemplates.length === 0 ? (
            <EmptyState
              icon={<FileText className="h-5 w-5" />}
              title="Noch keine Trainingsvorlagen"
              description="Speichere ganze Trainingseinheiten als Vorlage oder übernimm fertige 60–90-Minuten-Einheiten aus der Praxis-Bibliothek."
              action={
                <Button asChild size="sm" variant="outline">
                  <Link href="/training/bibliothek?tab=templates">
                    <Sparkles className="h-4 w-4 text-primary" />
                    Vorlagen in Praxis-Bibliothek stöbern
                  </Link>
                </Button>
              }
            />
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {filteredTemplates.map((tpl) => (
                <Card
                  key={tpl.id}
                  interactive
                  data-testid={`training-template-card-${tpl.id}`}
                >
                  <CardContent className="p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge variant="secondary" className="font-mono">
                            {tpl.totalPlannedMinutes} /{" "}
                            {tpl.targetDurationMinutes} Min.
                          </Badge>
                          {tpl.scope === "CLUB" && (
                            <Badge variant="outline">
                              Verein
                              {tpl.ownerTeamName
                                ? ` · ${tpl.ownerTeamName}`
                                : ""}
                            </Badge>
                          )}
                        </div>
                        <h2 className="font-bold text-sm leading-snug">
                          <button
                            type="button"
                            onClick={() =>
                              tpl.canEdit
                                ? setBuilderState({
                                    open: true,
                                    mode: "template",
                                    plan: tpl,
                                    event: null,
                                  })
                                : setApplySourcePlan(tpl)
                            }
                            className={cn(
                              CARD_OVERLAY_TRIGGER_CLASS,
                              "transition-colors group-hover:text-primary"
                            )}
                          >
                            {tpl.title}
                          </button>
                        </h2>
                      </div>

                      <div
                        className={cn(
                          CARD_ACTION_LAYER_CLASS,
                          "flex items-center gap-1 shrink-0"
                        )}
                      >
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => setApplySourcePlan(tpl)}
                        >
                          Anwenden
                        </Button>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button
                              type="button"
                              size="icon"
                              variant="ghost"
                              className="h-8 w-8"
                              aria-label={`Aktionen für Vorlage ${tpl.title}`}
                            >
                              <MoreHorizontal className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem
                              onSelect={() => setApplySourcePlan(tpl)}
                            >
                              <Calendar className="h-4 w-4 text-primary" />
                              <span>Auf Training anwenden</span>
                            </DropdownMenuItem>
                            {tpl.canEdit && (
                              <DropdownMenuItem
                                onSelect={() =>
                                  setBuilderState({
                                    open: true,
                                    mode: "template",
                                    plan: tpl,
                                    event: null,
                                  })
                                }
                              >
                                <Pencil className="h-4 w-4 text-muted-foreground" />
                                <span>Vorlage bearbeiten</span>
                              </DropdownMenuItem>
                            )}
                            <DropdownMenuItem
                              onSelect={() => void handleDuplicateTemplate(tpl)}
                            >
                              <Copy className="h-4 w-4 text-muted-foreground" />
                              <span>Für mein Team kopieren</span>
                            </DropdownMenuItem>
                            {tpl.canEdit && (
                              <>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem
                                  destructive
                                  onSelect={() => setDeletePlanTarget(tpl)}
                                >
                                  <Trash2 className="h-4 w-4" />
                                  <span>Vorlage löschen</span>
                                </DropdownMenuItem>
                              </>
                            )}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    </div>

                    {tpl.focus && (
                      <p className="text-xs text-muted-foreground line-clamp-2">
                        {tpl.focus}
                      </p>
                    )}

                    <p className="text-xs text-muted-foreground">
                      {tpl.blocks.length}{" "}
                      {tpl.blocks.length === 1 ? "Block" : "Blöcke"} ·{" "}
                      {tpl.phases.length}{" "}
                      {tpl.phases.length === 1 ? "Übung" : "Übungen"}
                      {tpl.tags.length > 0
                        ? ` · ${tpl.tags.slice(0, 3).join(", ")}`
                        : ""}
                    </p>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ================================================================ */}
      {/* TAB 3: WIEDERVERWENDBARE ÜBUNGSBLÖCKE (Ebene 2)                  */}
      {/* ================================================================ */}
      {tab === "blocks" && (
        <div className="space-y-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <FilterChips<"ALL" | TrainingPhaseType>
              ariaLabel="Block-Phase filtern"
              value={phaseFilter}
              onChange={setPhaseFilter}
              options={[
                { value: "ALL", label: "Alle Phasen" },
                ...TRAINING_PHASE_ORDER.map((p) => ({
                  value: p,
                  label: TRAINING_PHASE_LABELS[p],
                })),
              ]}
            />
            <div className="flex items-center gap-2 shrink-0">
              <SelectNative
                aria-label="Sichtbarkeit filtern"
                value={scopeFilter}
                onChange={(e) => setScopeFilter(e.target.value as ScopeFilter)}
                className="h-9 text-xs w-32"
              >
                <option value="ALL">Team &amp; Verein</option>
                <option value="TEAM">Nur Team</option>
                <option value="CLUB">Vereinsweit</option>
              </SelectNative>
              <div className="relative flex-1 sm:w-48">
                <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Block suchen…"
                  className="h-9 pl-8 text-xs"
                />
              </div>
            </div>
          </div>

          {loading ? (
            <CardListSkeleton count={3} />
          ) : filteredBlocks.length === 0 ? (
            <EmptyState
              icon={<Layers className="h-5 w-5" />}
              title="Noch keine Übungsblöcke"
              description="Speichere bewährte Kombinationen aus mehreren Übungen oder übernimm fertige Bausteine aus der Praxis-Bibliothek."
              action={
                <Button asChild size="sm" variant="outline">
                  <Link href="/training/bibliothek?tab=blocks">
                    <Sparkles className="h-4 w-4 text-primary" />
                    Blöcke in Praxis-Bibliothek stöbern
                  </Link>
                </Button>
              }
            />
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {filteredBlocks.map((blk) => (
                <Card
                  key={blk.id}
                  interactive
                  data-testid={`training-block-card-${blk.id}`}
                >
                  <CardContent className="p-4 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge variant="secondary">
                            {TRAINING_PHASE_LABELS[blk.phase]}
                          </Badge>
                          <Badge variant="outline" className="font-mono gap-1">
                            <Clock className="h-3 w-3" />
                            {blk.totalDurationMinutes} Min.
                          </Badge>
                          {blk.scope === "CLUB" && (
                            <Badge variant="outline">Verein</Badge>
                          )}
                        </div>
                        <h2 className="font-bold text-sm leading-snug">
                          <button
                            type="button"
                            onClick={() =>
                              setBlockDialogState({ open: true, block: blk })
                            }
                            className={cn(
                              CARD_OVERLAY_TRIGGER_CLASS,
                              "transition-colors group-hover:text-primary"
                            )}
                          >
                            {blk.title}
                          </button>
                        </h2>
                      </div>

                      <div className={CARD_ACTION_LAYER_CLASS}>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button
                              type="button"
                              size="icon"
                              variant="ghost"
                              className="h-8 w-8"
                              aria-label={`Aktionen für Block ${blk.title}`}
                            >
                              <MoreHorizontal className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem
                              onSelect={() =>
                                setBlockDialogState({ open: true, block: blk })
                              }
                            >
                              <Pencil className="h-4 w-4 text-muted-foreground" />
                              <span>Block bearbeiten</span>
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem
                              destructive
                              onSelect={() => setDeleteBlockTarget(blk)}
                            >
                              <Trash2 className="h-4 w-4" />
                              <span>Block löschen</span>
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    </div>

                    {blk.description && (
                      <p className="text-xs text-muted-foreground line-clamp-2">
                        {blk.description}
                      </p>
                    )}

                    <p className="text-xs text-muted-foreground">
                      {blk.items.length}{" "}
                      {blk.items.length === 1 ? "Übung" : "Übungen"}:{" "}
                      {blk.items.map((i) => i.title).join(" · ")}
                    </p>

                    {blk.aggregatedEquipment.length > 0 && (
                      <p className="flex items-center gap-1 text-[11px] text-muted-foreground truncate">
                        <Package className="h-3 w-3 text-primary shrink-0" />
                        <span>{blk.aggregatedEquipment.join(", ")}</span>
                      </p>
                    )}
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ================================================================ */}
      {/* TAB 4: EINZELNE ÜBUNGEN (Ebene 1)                                */}
      {/* ================================================================ */}
      {tab === "drills" && (
        <div className="space-y-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <FilterChips<"ALL" | TrainingPhaseType>
              ariaLabel="Übungsphase filtern"
              value={phaseFilter}
              onChange={setPhaseFilter}
              options={[
                { value: "ALL", label: "Alle Phasen" },
                ...TRAINING_PHASE_ORDER.map((p) => ({
                  value: p,
                  label: TRAINING_PHASE_LABELS[p],
                })),
              ]}
            />
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <SelectNative
                aria-label="Tag filtern"
                value={tagFilter}
                onChange={(e) => setTagFilter(e.target.value)}
                className="h-9 text-xs w-36"
              >
                <option value="ALL">Alle Tags</option>
                {HANDBALL_DRILL_TAGS.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </SelectNative>
              <div className="relative flex-1 sm:w-44">
                <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Übung suchen…"
                  className="h-9 pl-8 text-xs"
                />
              </div>
            </div>
          </div>

          {loading ? (
            <CardListSkeleton count={4} />
          ) : filteredDrills.length === 0 ? (
            <EmptyState
              icon={<BookOpen className="h-5 w-5" />}
              title="Keine Übungen gefunden"
              description="Lege eigene Übungen an oder bediene dich freiwillig aus der kuratierten Handball Praxis-Bibliothek (60 Übungen mit Aufbauskizzen)."
              action={
                drills.length === 0 ? (
                  <Button asChild size="sm" variant="outline">
                    <Link href="/training/bibliothek?tab=drills">
                      <Sparkles className="h-4 w-4 text-primary" />
                      Praxis-Bibliothek öffnen
                    </Link>
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {filteredDrills.map((d) => (
                <Card
                  key={d.id}
                  interactive
                  data-testid={`drill-card-${d.id}`}
                >
                  <CardContent className="p-4 space-y-2">
                    <div className="flex items-start justify-between gap-2.5">
                      {d.diagramData && d.courtMode && (
                        <DrillDiagramViewer
                          courtMode={d.courtMode}
                          diagramData={d.diagramData}
                          variant="thumbnail"
                          title={d.title}
                          className="w-16 h-16 shrink-0"
                        />
                      )}
                      <div className="space-y-1 min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge variant="secondary">
                            {TRAINING_PHASE_LABELS[d.phase]}
                          </Badge>
                          <Badge variant="outline" className="font-mono gap-1">
                            <Clock className="h-3 w-3" />
                            {d.durationMinutes} Min.
                          </Badge>
                          {d.scope === "TEAM" && (
                            <Badge variant="outline">Team</Badge>
                          )}
                        </div>
                        <h2 className="font-bold text-sm leading-snug">
                          <button
                            type="button"
                            onClick={() =>
                              setDrillDialogState({ open: true, drill: d })
                            }
                            className={cn(
                              CARD_OVERLAY_TRIGGER_CLASS,
                              "transition-colors group-hover:text-primary"
                            )}
                          >
                            {d.title}
                          </button>
                        </h2>
                      </div>

                      <div className={CARD_ACTION_LAYER_CLASS}>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button
                              type="button"
                              size="icon"
                              variant="ghost"
                              className="h-8 w-8"
                              aria-label={`Aktionen für Übung ${d.title}`}
                            >
                              <MoreHorizontal className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem
                              onSelect={() =>
                                setDrillDialogState({ open: true, drill: d })
                              }
                            >
                              <Pencil className="h-4 w-4 text-muted-foreground" />
                              <span>Übung bearbeiten</span>
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem
                              destructive
                              onSelect={() => setDeleteDrillTarget(d)}
                            >
                              <Trash2 className="h-4 w-4" />
                              <span>Übung löschen</span>
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    </div>

                    {d.description && (
                      <p className="text-xs text-muted-foreground line-clamp-2">
                        {d.description}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
                      {(d.minPlayers != null || d.maxPlayers != null) && (
                        <span>
                          {d.minPlayers ?? "?"}–{d.maxPlayers ?? "?"} Spieler
                        </span>
                      )}
                      {d.hallSpace && (
                        <span>· {HALL_SPACE_LABELS[d.hallSpace]}</span>
                      )}
                      {d.equipment && <span>· {d.equipment}</span>}
                      {d.tacticPlayTitle && (
                        <span className="inline-flex items-center gap-1 text-primary font-medium">
                          · <Waypoints className="h-3 w-3" />
                          {d.tacticPlayTitle}
                        </span>
                      )}
                    </div>

                    {d.tags.length > 0 && (
                      <p className="text-[11px] text-muted-foreground">
                        {d.tags.map((t) => `#${t}`).join("  ")}
                      </p>
                    )}
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Detail-Dialog für eine konkrete Trainingseinheit (Ablauf + Nachbereitung) */}
      <Dialog
        open={selectedEventDetail !== null}
        onOpenChange={(open) => {
          if (!open) setSelectedEventDetail(null);
        }}
      >
        <DialogContent className="max-w-2xl">
          {selectedEventDetail && (
            <>
              <DialogHeader>
                <DialogTitle>{selectedEventDetail.title}</DialogTitle>
                <DialogDescription>
                  {formatGermanDate(selectedEventDetail.startAt, {
                    includeWeekday: true,
                  })}{" "}
                  · {formatGermanTime(selectedEventDetail.startAt)}
                  {selectedEventDetail.endAt
                    ? `–${formatGermanTime(selectedEventDetail.endAt)}`
                    : ""}{" "}
                  Uhr
                  {selectedEventDetail.venue
                    ? ` · ${selectedEventDetail.venue.name}`
                    : ""}
                </DialogDescription>
              </DialogHeader>
              <EventTrainingSection
                teamId={activeTeam.teamId}
                event={selectedEventDetail}
                roster={roster}
                isCoachingStaff={isCoachingStaff}
                onChanged={() => void loadAll()}
              />
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Builder-Dialog */}
      <TrainingPlanBuilderDialog
        key={`tpb-${builderState.plan?.id ?? "new"}-${builderState.event?.id ?? "tpl"}-${builderState.open}`}
        open={builderState.open}
        onOpenChange={(open) => setBuilderState((s) => ({ ...s, open }))}
        teamId={activeTeam.teamId}
        plan={builderState.plan}
        targetEvent={builderState.event}
        mode={builderState.mode}
        drills={drills}
        libraryBlocks={blocks}
        plays={plays}
        roster={roster}
        carryOverNotes={carryOverNotes}
        onSaved={() => {
          setStatusMessage("Trainingsprogramm gespeichert.");
          void loadAll();
        }}
        onLibraryChanged={() => void loadAll()}
      />

      {/* Vorlage / Training auf Termin anwenden */}
      <ApplyTemplateDialog
        key={`apply-${applySourcePlan?.id ?? "none"}`}
        open={applySourcePlan !== null}
        onOpenChange={(open) => {
          if (!open) setApplySourcePlan(null);
        }}
        teamId={activeTeam.teamId}
        sourcePlan={applySourcePlan}
        trainingEvents={trainingEvents}
        onApplied={(applied) => {
          setStatusMessage(
            `Programm „${applied.title}“ auf Trainingstermin angewendet.`
          );
          setTab("sessions");
          void loadAll();
        }}
      />

      {/* Block-Editor Dialog */}
      <TrainingBlockDialog
        key={`blk-${blockDialogState.block?.id ?? "new"}-${blockDialogState.open}`}
        open={blockDialogState.open}
        onOpenChange={(open) => setBlockDialogState((s) => ({ ...s, open }))}
        teamId={activeTeam.teamId}
        block={blockDialogState.block}
        drills={drills}
        onSaved={() => {
          setStatusMessage("Übungsblock gespeichert.");
          void loadAll();
        }}
      />

      {/* Übungs-Editor Dialog */}
      <DrillFormDialog
        key={`drill-${drillDialogState.drill?.id ?? "new"}-${drillDialogState.open}`}
        open={drillDialogState.open}
        onOpenChange={(open) => setDrillDialogState((s) => ({ ...s, open }))}
        teamId={activeTeam.teamId}
        drill={drillDialogState.drill}
        plays={plays}
        onSaved={() => {
          setStatusMessage("Übung gespeichert.");
          void loadAll();
        }}
      />

      {/* Confirm-Dialoge */}
      <ConfirmDialog
        open={deletePlanTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDeletePlanTarget(null);
        }}
        title={
          deletePlanTarget?.isTemplate
            ? "Trainingsvorlage löschen?"
            : "Trainingsprogramm entfernen?"
        }
        description={
          deletePlanTarget
            ? `„${deletePlanTarget.title}“ wirklich endgültig löschen?`
            : undefined
        }
        confirmLabel="Löschen"
        onConfirm={confirmDeletePlan}
      />

      <ConfirmDialog
        open={deleteBlockTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteBlockTarget(null);
        }}
        title="Übungsblock löschen?"
        description={
          deleteBlockTarget
            ? `Übungsblock „${deleteBlockTarget.title}“ wirklich aus der Bibliothek löschen?`
            : undefined
        }
        confirmLabel="Block löschen"
        onConfirm={confirmDeleteBlock}
      />

      <ConfirmDialog
        open={deleteDrillTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteDrillTarget(null);
        }}
        title="Übung löschen?"
        description={
          deleteDrillTarget
            ? `Übung „${deleteDrillTarget.title}“ wirklich aus der Bibliothek löschen?`
            : undefined
        }
        confirmLabel="Übung löschen"
        onConfirm={confirmDeleteDrill}
      />
    </div>
  );
}
