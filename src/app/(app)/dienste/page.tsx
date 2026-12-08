"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowLeftRight,
  Award,
  CheckCircle2,
  ClipboardList,
  Clock,
  Layers,
  MoreHorizontal,
  Plus,
  Printer,
  ShieldCheck,
  Sparkles,
  Trash2,
  UtensilsCrossed,
} from "lucide-react";
import { BuffetCreateDialog } from "@/components/buffet/buffet-create-dialog";
import { BuffetSection } from "@/components/buffet/buffet-section";
import { BuffetTemplateDialog } from "@/components/buffet/buffet-template-dialog";
import { DutyFormDialog } from "@/components/duties/duty-form-dialog";
import { useAppContext } from "@/components/providers/app-context";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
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
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { CardListSkeleton, EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { UserAvatar } from "@/components/ui/user-avatar";
import { formatGermanDateTime } from "@/domain/date-time";
import type {
  BuffetTemplateDTO,
  EventBuffetDTO,
} from "@/domain/schemas/buffet";
import {
  DUTY_ASSIGNMENT_STATUS_LABELS,
  DUTY_CATEGORY_LABELS,
  DUTY_SCOPE_LABELS,
  type MatchdayDTO,
  type TeamWorkHoursSummaryDTO,
  type WorkDutyDTO,
} from "@/domain/schemas/duty";
import type { EventDTO } from "@/domain/schemas/event";
import {
  isBuffetManagerMember,
  isStaffMember,
} from "@/domain/schemas/handball";
import {
  JERSEY_CONDITION_LABELS,
  type JerseySetDTO,
} from "@/domain/schemas/jersey-set";
import { formatCentsEur } from "@/domain/services/cashbox-service";

type ActiveTab = "duties" | "buffet" | "hours";

function DienstePageContent() {
  const { me, activeTeam, selectableTeams } = useAppContext();
  const searchParams = useSearchParams();
  const initialTabParam = searchParams.get("tab");
  const initialTab: ActiveTab =
    initialTabParam === "buffet"
      ? "buffet"
      : initialTabParam === "hours"
        ? "hours"
        : "duties";

  const [tab, setTab] = useState<ActiveTab>(initialTab);
  const [matchdays, setMatchdays] = useState<MatchdayDTO[]>([]);
  const [duties, setDuties] = useState<WorkDutyDTO[]>([]);
  const [jerseySets, setJerseySets] = useState<JerseySetDTO[]>([]);
  const [workHours, setWorkHours] = useState<TeamWorkHoursSummaryDTO | null>(
    null
  );
  const [buffets, setBuffets] = useState<EventBuffetDTO[]>([]);
  const [buffetTemplates, setBuffetTemplates] = useState<BuffetTemplateDTO[]>(
    []
  );
  const [events, setEvents] = useState<EventDTO[]>([]);
  const [showPastBuffets, setShowPastBuffets] = useState(false);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dutyDialogOpen, setDutyDialogOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<WorkDutyDTO | null>(null);

  // Buffet dialogs
  const [templateDialogOpen, setTemplateDialogOpen] = useState(false);
  const [createBuffetOpen, setCreateBuffetOpen] = useState(false);
  const [createBuffetEventId, setCreateBuffetEventId] = useState<
    string | undefined
  >(undefined);
  const [selectedBuffetEventId, setSelectedBuffetEventId] = useState<
    string | null
  >(null);

  const isStaff = isStaffMember(activeTeam);
  const canManageBuffet = isBuffetManagerMember(activeTeam);

  const myMemberInTeam =
    me?.memberships.find((m) => m.team.id === activeTeam?.teamId) ??
    me?.memberships.find((m) => m.club.id === activeTeam?.clubId) ??
    null;

  const clubTeams = selectableTeams
    .filter((t) => t.clubId === activeTeam?.clubId)
    .map((t) => ({ id: t.teamId, name: t.teamName }));

  const loadAll = useCallback(async () => {
    if (!activeTeam) return;
    try {
      const [mdRes, dRes, whRes, jsRes, bRes, btRes, evRes] = await Promise.all([
        fetch(
          `/api/v1/clubs/${encodeURIComponent(activeTeam.clubId)}/matchdays`,
          { cache: "no-store" }
        ),
        fetch(
          `/api/v1/clubs/${encodeURIComponent(activeTeam.clubId)}/duties?teamId=${encodeURIComponent(activeTeam.teamId)}`,
          { cache: "no-store" }
        ),
        fetch(
          `/api/v1/teams/${encodeURIComponent(activeTeam.teamId)}/work-hours`,
          { cache: "no-store" }
        ),
        fetch(
          `/api/v1/clubs/${encodeURIComponent(activeTeam.clubId)}/jersey-sets?teamId=${encodeURIComponent(activeTeam.teamId)}`,
          { cache: "no-store" }
        ),
        fetch(
          `/api/v1/teams/${encodeURIComponent(activeTeam.teamId)}/buffets`,
          { cache: "no-store" }
        ),
        fetch(
          `/api/v1/teams/${encodeURIComponent(activeTeam.teamId)}/buffet-templates`,
          { cache: "no-store" }
        ),
        fetch(`/api/v1/teams/${encodeURIComponent(activeTeam.teamId)}/events`, {
          cache: "no-store",
        }),
      ]);
      if (mdRes.ok) setMatchdays((await mdRes.json()).matchdays ?? []);
      if (dRes.ok) setDuties((await dRes.json()).duties ?? []);
      if (whRes.ok) setWorkHours((await whRes.json()).summary ?? null);
      if (jsRes.ok) setJerseySets((await jsRes.json()).jerseySets ?? []);
      if (bRes.ok) setBuffets((await bRes.json()).buffets ?? []);
      if (btRes.ok) setBuffetTemplates((await btRes.json()).templates ?? []);
      if (evRes.ok) setEvents((await evRes.json()).events ?? []);
      setError(null);
    } catch {
      setError("Dienste konnten nicht geladen werden.");
    } finally {
      setLoading(false);
    }
  }, [activeTeam]);

  useEffect(() => {
    if (!activeTeam) return;
    let active = true;
    Promise.all([
      fetch(
        `/api/v1/clubs/${encodeURIComponent(activeTeam.clubId)}/matchdays`,
        { cache: "no-store" }
      ),
      fetch(
        `/api/v1/clubs/${encodeURIComponent(activeTeam.clubId)}/duties?teamId=${encodeURIComponent(activeTeam.teamId)}`,
        { cache: "no-store" }
      ),
      fetch(
        `/api/v1/teams/${encodeURIComponent(activeTeam.teamId)}/work-hours`,
        { cache: "no-store" }
      ),
      fetch(
        `/api/v1/clubs/${encodeURIComponent(activeTeam.clubId)}/jersey-sets?teamId=${encodeURIComponent(activeTeam.teamId)}`,
        { cache: "no-store" }
      ),
      fetch(
        `/api/v1/teams/${encodeURIComponent(activeTeam.teamId)}/buffets`,
        { cache: "no-store" }
      ),
      fetch(
        `/api/v1/teams/${encodeURIComponent(activeTeam.teamId)}/buffet-templates`,
        { cache: "no-store" }
      ),
      fetch(`/api/v1/teams/${encodeURIComponent(activeTeam.teamId)}/events`, {
        cache: "no-store",
      }),
    ])
      .then(async ([mdRes, dRes, whRes, jsRes, bRes, btRes, evRes]) => {
        if (!active) return;
        if (mdRes.ok) setMatchdays((await mdRes.json()).matchdays ?? []);
        if (dRes.ok) setDuties((await dRes.json()).duties ?? []);
        if (whRes.ok) setWorkHours((await whRes.json()).summary ?? null);
        if (jsRes.ok) setJerseySets((await jsRes.json()).jerseySets ?? []);
        if (bRes.ok) setBuffets((await bRes.json()).buffets ?? []);
        if (btRes.ok) setBuffetTemplates((await btRes.json()).templates ?? []);
        if (evRes.ok) setEvents((await evRes.json()).events ?? []);
        setError(null);
      })
      .catch(() => {
        if (active) setError("Dienste konnten nicht geladen werden.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [activeTeam]);

  const [nowMs] = useState(() => Date.now());
  const cutoffMs = nowMs - 4 * 60 * 60 * 1000;

  const buffetEventIds = useMemo(
    () => new Set(buffets.map((b) => b.eventId)),
    [buffets]
  );

  const eligibleEventsWithoutBuffet = useMemo(() => {
    return events
      .filter((e) => {
        if (e.isCancelled) return false;
        if (buffetEventIds.has(e.id)) return false;
        if (Date.parse(e.startAt) < cutoffMs) return false;
        if (e.type === "MATCH") return Boolean(e.matchDetails?.isHome);
        return e.type === "TOURNAMENT" || e.type === "CLUB_EVENT";
      })
      .sort((a, b) => Date.parse(a.startAt) - Date.parse(b.startAt));
  }, [events, buffetEventIds, cutoffMs]);

  const upcomingBuffets = useMemo(
    () => buffets.filter((b) => Date.parse(b.eventStartAt) >= cutoffMs),
    [buffets, cutoffMs]
  );
  const pastBuffets = useMemo(
    () =>
      buffets
        .filter((b) => Date.parse(b.eventStartAt) < cutoffMs)
        .slice()
        .reverse(),
    [buffets, cutoffMs]
  );

  const displayedBuffets = showPastBuffets ? pastBuffets : upcomingBuffets;
  const selectedBuffet =
    buffets.find((b) => b.eventId === selectedBuffetEventId) ?? null;

  async function handleClaim(dutyId: string) {
    if (!activeTeam || !myMemberInTeam) return;
    setError(null);
    const res = await fetch(
      `/api/v1/clubs/${encodeURIComponent(activeTeam.clubId)}/duties/${encodeURIComponent(dutyId)}/claim`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ memberId: myMemberInTeam.memberId }),
      }
    );
    const data = await res.json();
    if (!res.ok) {
      setError(data?.error?.message || "Dienst konnte nicht übernommen werden.");
      return;
    }
    await loadAll();
  }

  async function handleSwap(
    dutyId: string,
    assignmentId: string,
    action: "REQUEST_SWAP" | "ACCEPT_SWAP" | "CANCEL_SWAP"
  ) {
    if (!activeTeam) return;
    setError(null);
    const res = await fetch(
      `/api/v1/clubs/${encodeURIComponent(activeTeam.clubId)}/duties/${encodeURIComponent(dutyId)}/assignments/${encodeURIComponent(assignmentId)}/swap`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          ...(action === "ACCEPT_SWAP" && myMemberInTeam
            ? { replacementMemberId: myMemberInTeam.memberId }
            : {}),
          ...(action === "REQUEST_SWAP"
            ? { swapNote: "Suche Tauschpartner über die Tauschbörse." }
            : {}),
        }),
      }
    );
    const data = await res.json();
    if (!res.ok) {
      setError(data?.error?.message || "Tausch-Aktion fehlgeschlagen.");
      return;
    }
    await loadAll();
  }

  async function handleComplete(dutyId: string, assignmentId: string) {
    if (!activeTeam) return;
    setError(null);
    const res = await fetch(
      `/api/v1/clubs/${encodeURIComponent(activeTeam.clubId)}/duties/${encodeURIComponent(dutyId)}/assignments/${encodeURIComponent(assignmentId)}/complete`,
      { method: "PATCH" }
    );
    if (res.ok) await loadAll();
  }

  async function confirmDeleteDuty() {
    if (!activeTeam || !deleteTarget) return;
    const res = await fetch(
      `/api/v1/clubs/${encodeURIComponent(activeTeam.clubId)}/duties/${encodeURIComponent(deleteTarget.id)}`,
      { method: "DELETE" }
    );
    if (res.ok) await loadAll();
  }

  if (!activeTeam || !me) return null;

  return (
    <div className="space-y-5">
      {/* Kompakter Header (streng max. 2 Aktionen je aktivem Tab) */}
      <PageHeader
        title="Dienste"
        subtitle={`${activeTeam.teamName} · Heimspieltag, Buffet & Arbeitsstunden`}
        actions={
          tab === "duties" && isStaff ? (
            <Button onClick={() => setDutyDialogOpen(true)}>
              <Plus className="h-4 w-4" />
              Dienst anlegen
            </Button>
          ) : tab === "buffet" && canManageBuffet ? (
            <>
              <Button
                size="sm"
                variant="outline"
                onClick={() => setTemplateDialogOpen(true)}
              >
                <Layers className="h-4 w-4" />
                Vorlagen ({buffetTemplates.length})
              </Button>
              <Button
                size="sm"
                onClick={() => {
                  setCreateBuffetEventId(eligibleEventsWithoutBuffet[0]?.id);
                  setCreateBuffetOpen(true);
                }}
              >
                <Plus className="h-4 w-4" />
                Buffet anlegen
              </Button>
            </>
          ) : undefined
        }
      />

      {/* Ruhige Segmented Tabs (3 Tabs ≤ Budget 4) */}
      <Tabs value={tab} onValueChange={(v) => setTab(v as ActiveTab)}>
        <TabsList>
          <TabsTrigger value="duties">
            <ClipboardList className="h-4 w-4" />
            Dienste ({duties.length})
          </TabsTrigger>
          <TabsTrigger value="buffet" data-testid="tab-buffet">
            <UtensilsCrossed className="h-4 w-4" />
            Buffet ({upcomingBuffets.length})
          </TabsTrigger>
          <TabsTrigger value="hours">
            <Clock className="h-4 w-4" />
            Arbeitsstunden
          </TabsTrigger>
        </TabsList>
      </Tabs>

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 p-3.5 text-sm text-red-800 dark:border-red-900/60 dark:bg-red-950/60 dark:text-red-200"
        >
          {error}
        </div>
      )}

      {/* TAB 1: DIENSTE & TAUSCHBÖRSE */}
      {tab === "duties" && (
        <div className="space-y-3">
          {loading ? (
            <CardListSkeleton count={3} />
          ) : duties.length === 0 ? (
            <EmptyState
              icon={<ClipboardList className="h-5 w-5" />}
              title="Aktuell keine Dienste"
              description="Sobald Spieltags- oder Teamdienste angelegt werden, kannst du sie hier übernehmen oder tauschen."
              action={
                isStaff ? (
                  <Button size="sm" onClick={() => setDutyDialogOpen(true)}>
                    <Plus className="h-4 w-4" />
                    Dienst anlegen
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <div className="grid gap-3">
              {duties.map((duty) => {
                const linkedChildIds = new Set(
                  me.guardianLinks.map((g) => g.childMemberId)
                );
                const isAssignedToMe = duty.assignments.some(
                  (a) =>
                    a.status !== "COMPLETED" &&
                    a.status !== "OPEN" &&
                    (a.assignedMemberUserId === me.user.id ||
                      a.assignedMemberId === myMemberInTeam?.memberId ||
                      (a.assignedMemberId !== null &&
                        linkedChildIds.has(a.assignedMemberId)))
                );

                const metaLine = [
                  DUTY_SCOPE_LABELS[duty.scope],
                  duty.matchdayTitle,
                  duty.assignedTeamName
                    ? `Team: ${duty.assignedTeamName}`
                    : null,
                  duty.jerseySet
                    ? `${duty.jerseySet.name} (${duty.jerseySet.colors})`
                    : null,
                ]
                  .filter(Boolean)
                  .join(" · ");

                return (
                  <Card key={duty.id} data-testid={`duty-card-${duty.id}`}>
                    <CardContent className="p-4 space-y-3">
                      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-start sm:justify-between">
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Badge variant="secondary">
                              {DUTY_CATEGORY_LABELS[duty.category]}
                            </Badge>
                            <Badge variant="outline" className="font-mono">
                              +{duty.hoursCredit} Std.
                            </Badge>
                            {duty.requiresLicense && (
                              <Badge variant="unavailable" className="gap-1">
                                <Award className="h-3 w-3" />
                                Z/S-Lizenz
                              </Badge>
                            )}
                          </div>

                          <h2 className="text-base font-bold text-foreground">
                            {duty.title}
                          </h2>
                          {metaLine && (
                            <p className="text-xs text-muted-foreground">
                              {metaLine}
                            </p>
                          )}
                          {duty.description && (
                            <p className="text-xs text-muted-foreground">
                              {duty.description}
                            </p>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {duty.openSlots > 0 && myMemberInTeam && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleClaim(duty.id)}
                            >
                              <ShieldCheck className="h-3.5 w-3.5 text-primary" />
                              Slot übernehmen ({duty.openSlots} offen)
                            </Button>
                          )}
                          {isStaff && (
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button
                                  size="icon"
                                  variant="ghost"
                                  className="h-9 w-9 text-muted-foreground"
                                  aria-label={`Aktionen für Dienst ${duty.title}`}
                                >
                                  <MoreHorizontal className="h-4 w-4" />
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end">
                                <DropdownMenuItem
                                  destructive
                                  onSelect={() => setDeleteTarget(duty)}
                                >
                                  <Trash2 className="h-4 w-4" />
                                  <span>Dienst löschen</span>
                                </DropdownMenuItem>
                              </DropdownMenuContent>
                            </DropdownMenu>
                          )}
                        </div>
                      </div>

                      {duty.jerseySet &&
                        (duty.jerseySet.careInstructions ||
                          duty.jerseySet.conditionNote) && (
                          <div
                            data-testid={`laundry-care-${duty.id}`}
                            className={
                              isAssignedToMe
                                ? "rounded-xl border border-sky-400 bg-sky-50 p-3 text-xs space-y-1 dark:border-sky-700 dark:bg-sky-950/45"
                                : "rounded-lg border border-sky-200/80 bg-sky-50/50 p-3 text-xs space-y-1 dark:border-sky-900/60 dark:bg-sky-950/25"
                            }
                          >
                            <p className="font-bold text-sky-900 dark:text-sky-200 flex items-center gap-1.5">
                              <Sparkles className="h-3.5 w-3.5 shrink-0" />
                              {isAssignedToMe
                                ? `Deine Trikotwäsche (${duty.jerseySet.name}) – Pflegehinweise`
                                : `Pflegehinweise · ${duty.jerseySet.name}`}
                            </p>
                            {duty.jerseySet.careInstructions && (
                              <p className="text-sky-950/90 dark:text-sky-100/90 whitespace-pre-line">
                                {duty.jerseySet.careInstructions}
                              </p>
                            )}
                            {duty.jerseySet.conditionNote && (
                              <p className="text-muted-foreground">
                                Zustand (
                                {
                                  JERSEY_CONDITION_LABELS[
                                    duty.jerseySet.condition
                                  ]
                                }
                                ): {duty.jerseySet.conditionNote}
                              </p>
                            )}
                          </div>
                        )}

                      {duty.assignments.length > 0 && (
                        <div className="border-t border-border pt-2.5 space-y-2">
                          {duty.assignments.map((a) => {
                            const isMine =
                              a.assignedMemberUserId === me.user.id ||
                              a.assignedMemberId === myMemberInTeam?.memberId;
                            return (
                              <div
                                key={a.id}
                                className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between rounded-lg border border-border bg-muted/25 p-2.5 text-xs"
                              >
                                <div className="space-y-0.5 min-w-0">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <UserAvatar
                                      src={a.assignedMemberAvatarUrl}
                                      firstName={a.assignedMemberFirstName}
                                      lastName={a.assignedMemberLastName}
                                      size="xs"
                                      decorative
                                    />
                                    <span className="font-semibold text-sm">
                                      {a.assignedMemberFirstName}{" "}
                                      {a.assignedMemberLastName}
                                    </span>
                                    {a.assignedMemberTeamName && (
                                      <span className="text-muted-foreground">
                                        ({a.assignedMemberTeamName})
                                      </span>
                                    )}
                                    <Badge
                                      variant={
                                        a.status === "COMPLETED"
                                          ? "fit"
                                          : a.status === "SWAP_REQUESTED"
                                            ? "unavailable"
                                            : "secondary"
                                      }
                                    >
                                      {DUTY_ASSIGNMENT_STATUS_LABELS[a.status]}
                                    </Badge>
                                  </div>
                                  {a.swapNote && (
                                    <p className="text-amber-700 dark:text-amber-300">
                                      Tauschbörse: {a.swapNote}
                                    </p>
                                  )}
                                </div>

                                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                                  {a.status === "ASSIGNED" &&
                                    (isMine || isStaff) && (
                                      <Button
                                        size="sm"
                                        variant="outline"
                                        className="h-8 text-xs"
                                        onClick={() =>
                                          handleSwap(
                                            duty.id,
                                            a.id,
                                            "REQUEST_SWAP"
                                          )
                                        }
                                      >
                                        <ArrowLeftRight className="h-3 w-3" />
                                        Tausch anfragen
                                      </Button>
                                    )}
                                  {a.status === "SWAP_REQUESTED" &&
                                    !isMine &&
                                    myMemberInTeam && (
                                      <Button
                                        size="sm"
                                        variant="outline"
                                        className="h-8 text-xs"
                                        onClick={() =>
                                          handleSwap(
                                            duty.id,
                                            a.id,
                                            "ACCEPT_SWAP"
                                          )
                                        }
                                      >
                                        <ArrowLeftRight className="h-3 w-3 text-primary" />
                                        Tausch übernehmen
                                      </Button>
                                    )}
                                  {a.status === "SWAP_REQUESTED" &&
                                    (isMine || isStaff) && (
                                      <Button
                                        size="sm"
                                        variant="ghost"
                                        className="h-8 text-xs"
                                        onClick={() =>
                                          handleSwap(
                                            duty.id,
                                            a.id,
                                            "CANCEL_SWAP"
                                          )
                                        }
                                      >
                                        Abbrechen
                                      </Button>
                                    )}
                                  {isStaff && a.status !== "COMPLETED" && (
                                    <Button
                                      size="sm"
                                      variant="ghost"
                                      className="h-8 text-xs"
                                      onClick={() =>
                                        handleComplete(duty.id, a.id)
                                      }
                                    >
                                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                                      Erledigt
                                    </Button>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: HEIMSPIEL-BUFFET & VORLAGEN */}
      {tab === "buffet" && (
        <div className="space-y-4">
          {/* Schnelleinstieg für nächstes Heimspiel ohne Buffet */}
          {!loading &&
            canManageBuffet &&
            eligibleEventsWithoutBuffet.length > 0 && (
              <Card className="border-dashed bg-muted/20">
                <CardContent className="p-3.5 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-foreground">
                      Nächstes Heimspiel noch ohne Buffet:{" "}
                      <span className="text-primary">
                        {eligibleEventsWithoutBuffet[0].title}
                      </span>
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {formatGermanDateTime(
                        eligibleEventsWithoutBuffet[0].startAt,
                        { includeWeekday: true, includeUhr: true }
                      )}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    className="shrink-0"
                    onClick={() => {
                      setCreateBuffetEventId(
                        eligibleEventsWithoutBuffet[0].id
                      );
                      setCreateBuffetOpen(true);
                    }}
                  >
                    <Sparkles className="h-3.5 w-3.5 text-primary" />
                    Aus Vorlage starten
                  </Button>
                </CardContent>
              </Card>
            )}

          {pastBuffets.length > 0 && (
            <div className="flex items-center justify-end">
              <button
                type="button"
                onClick={() => setShowPastBuffets((prev) => !prev)}
                className="text-xs font-medium text-muted-foreground hover:text-foreground cursor-pointer"
              >
                {showPastBuffets
                  ? `Kommende Buffets anzeigen (${upcomingBuffets.length})`
                  : `Vergangene Buffets anzeigen (${pastBuffets.length})`}
              </button>
            </div>
          )}

          {loading ? (
            <CardListSkeleton count={2} />
          ) : displayedBuffets.length === 0 ? (
            <EmptyState
              icon={<UtensilsCrossed className="h-5 w-5" />}
              title={
                showPastBuffets
                  ? "Keine vergangenen Buffets"
                  : "Aktuell kein Heimspiel-Buffet geplant"
              }
              description="Lege einmalig eure Standard-Vorlage an und starte für jedes Heimspiel in 1 Klick die Mitbringliste samt druckbarer Preisliste."
              action={
                canManageBuffet && !showPastBuffets ? (
                  <Button
                    size="sm"
                    onClick={() => {
                      if (eligibleEventsWithoutBuffet.length > 0) {
                        setCreateBuffetEventId(
                          eligibleEventsWithoutBuffet[0].id
                        );
                        setCreateBuffetOpen(true);
                      } else {
                        setTemplateDialogOpen(true);
                      }
                    }}
                  >
                    <Plus className="h-4 w-4" />
                    {eligibleEventsWithoutBuffet.length > 0
                      ? "Buffet anlegen"
                      : "Vorlage anlegen"}
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <div className="grid gap-3">
              {displayedBuffets.map((buffet) => {
                const progressPercent =
                  buffet.summary.neededItemCount > 0
                    ? Math.round(
                        (buffet.summary.coveredItemCount /
                          buffet.summary.neededItemCount) *
                          100
                      )
                    : 100;
                const printHref = `/druck/buffet/${encodeURIComponent(buffet.eventId)}?teamId=${encodeURIComponent(activeTeam.teamId)}`;

                return (
                  <Card
                    key={buffet.id}
                    interactive
                    data-testid={`buffet-card-${buffet.id}`}
                    onClick={() => setSelectedBuffetEventId(buffet.eventId)}
                  >
                    <CardContent className="p-4 space-y-3">
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {buffet.summary.openItemCount > 0 ? (
                              <Badge variant="unavailable">
                                Noch {buffet.summary.openItemCount} offen
                              </Badge>
                            ) : (
                              <Badge variant="fit">Vollständig</Badge>
                            )}
                            {buffet.settledAt &&
                              buffet.revenueCents !== null && (
                                <Badge variant="secondary" className="font-mono">
                                  In Kasse:{" "}
                                  {formatCentsEur(
                                    buffet.revenueCents -
                                      (buffet.expensesCents ?? 0)
                                  )}
                                </Badge>
                              )}
                          </div>

                          <h2 className="text-base font-bold text-foreground truncate">
                            {buffet.title}
                          </h2>
                          <p className="text-xs text-muted-foreground">
                            {formatGermanDateTime(buffet.eventStartAt, {
                              includeWeekday: true,
                              includeUhr: true,
                            })}
                            {buffet.eventVenueName
                              ? ` · ${buffet.eventVenueName}`
                              : ""}
                            {buffet.summary.myContributionCount > 0
                              ? ` · Du bringst ${buffet.summary.myContributionCount}× mit`
                              : ""}
                          </p>
                        </div>

                        <div
                          className="flex items-center gap-1.5 shrink-0"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <Button asChild size="sm" variant="outline">
                            <Link
                              href={printHref}
                              target="_blank"
                              rel="noopener noreferrer"
                            >
                              <Printer className="h-3.5 w-3.5 text-primary" />
                              Preisliste
                            </Link>
                          </Button>
                        </div>
                      </div>

                      {buffet.summary.neededItemCount > 0 && (
                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                            <span>
                              {buffet.summary.coveredItemCount} /{" "}
                              {buffet.summary.neededItemCount} Positionen gedeckt
                            </span>
                            <span className="font-mono">{progressPercent} %</span>
                          </div>
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                            <div
                              className="h-full rounded-full bg-emerald-600 dark:bg-emerald-500 transition-all"
                              style={{ width: `${progressPercent}%` }}
                            />
                          </div>
                        </div>
                      )}
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: ARBEITSSTUNDEN-KONTO */}
      {tab === "hours" && workHours && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">
              Arbeitsstunden-Konto · {activeTeam.teamName}
            </CardTitle>
            <CardDescription>
              Jahres-Soll: {workHours.annualTargetHours} Std. · Team gesamt:{" "}
              <strong className="text-foreground">
                {workHours.totalCompletedHours} Std. geleistet
              </strong>{" "}
              ({workHours.totalPlannedHours} Std. geplant)
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {workHours.members.map((m) => (
              <div
                key={m.memberId}
                className="space-y-1.5 rounded-lg border border-border p-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-sm">
                  <span className="flex items-center gap-2 min-w-0 font-semibold break-words">
                    <UserAvatar
                      src={m.avatarUrl}
                      firstName={m.firstName}
                      lastName={m.lastName}
                      size="sm"
                      decorative
                    />
                    <span className="truncate">
                      {m.firstName} {m.lastName}
                    </span>
                  </span>
                  <span className="font-mono font-bold text-primary shrink-0">
                    {m.completedHours} / {m.targetHours} Std. (
                    {m.fulfillmentPercent}%)
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-emerald-600 dark:bg-emerald-500 transition-all"
                    style={{ width: `${m.fulfillmentPercent}%` }}
                  />
                </div>
                <p className="text-xs text-muted-foreground">
                  {m.completedDuties} erledigt · {m.plannedDuties} geplant (
                  {m.plannedHours} Std.) · Rest-Soll: {m.remainingHours} Std.
                </p>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* Buffet-Detail-Dialog */}
      <Dialog
        open={selectedBuffet !== null}
        onOpenChange={(open) => {
          if (!open) setSelectedBuffetEventId(null);
        }}
      >
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{selectedBuffet?.title ?? "Heimspiel-Buffet"}</DialogTitle>
            {selectedBuffet && (
              <DialogDescription>
                {formatGermanDateTime(selectedBuffet.eventStartAt, {
                  includeWeekday: true,
                  includeUhr: true,
                })}
                {selectedBuffet.eventVenueName
                  ? ` · ${selectedBuffet.eventVenueName}`
                  : ""}
              </DialogDescription>
            )}
          </DialogHeader>
          {selectedBuffet && (
            <BuffetSection
              key={selectedBuffet.id}
              teamId={activeTeam.teamId}
              eventId={selectedBuffet.eventId}
              canManage={canManageBuffet}
              initialBuffet={selectedBuffet}
              onChanged={() => void loadAll()}
            />
          )}
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title="Dienst löschen?"
        description={
          deleteTarget
            ? `Dienst „${deleteTarget.title}“ wirklich endgültig löschen?`
            : undefined
        }
        confirmLabel="Dienst löschen"
        onConfirm={confirmDeleteDuty}
      />

      {isStaff && (
        <DutyFormDialog
          key={`duty-form-${dutyDialogOpen}`}
          open={dutyDialogOpen}
          onOpenChange={setDutyDialogOpen}
          clubId={activeTeam.clubId}
          activeTeamId={activeTeam.teamId}
          clubTeams={clubTeams}
          matchdays={matchdays}
          jerseySets={jerseySets}
          onSaved={loadAll}
        />
      )}

      {canManageBuffet && (
        <>
          <BuffetTemplateDialog
            key={`buffet-tpl-${templateDialogOpen}`}
            open={templateDialogOpen}
            onOpenChange={setTemplateDialogOpen}
            teamId={activeTeam.teamId}
            templates={buffetTemplates}
            onChanged={loadAll}
          />
          <BuffetCreateDialog
            key={`buffet-create-${createBuffetOpen}-${createBuffetEventId ?? ""}`}
            open={createBuffetOpen}
            onOpenChange={setCreateBuffetOpen}
            teamId={activeTeam.teamId}
            eligibleEvents={eligibleEventsWithoutBuffet}
            templates={buffetTemplates}
            initialEventId={createBuffetEventId}
            onCreated={(created) => {
              void loadAll();
              setSelectedBuffetEventId(created.eventId);
            }}
          />
        </>
      )}
    </div>
  );
}

export default function DienstePage() {
  return (
    <Suspense fallback={<CardListSkeleton count={3} />}>
      <DienstePageContent />
    </Suspense>
  );
}
