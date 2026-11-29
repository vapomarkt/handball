"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  Clock,
  Dumbbell,
  FileText,
  Layers,
  Package,
  Search,
  Sparkles,
  Users,
} from "lucide-react";
import { useAppContext } from "@/components/providers/app-context";
import { DrillDiagramViewer } from "@/components/training/drill-diagram-viewer";
import {
  LibraryDetailDialog,
  type LibraryDetailTarget,
} from "@/components/training/library-detail-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  CARD_OVERLAY_TRIGGER_CLASS,
  Card,
  CardContent,
} from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { FilterChips } from "@/components/ui/filter-chips";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { SelectNative } from "@/components/ui/select-native";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  computeLibraryBlockSummary,
  filterLibraryBlocks,
  filterLibraryDrills,
  filterLibraryTemplates,
  HANDBALL_LIBRARY_BLOCKS,
  HANDBALL_LIBRARY_DRILLS,
  HANDBALL_LIBRARY_PACKS,
  HANDBALL_LIBRARY_TEMPLATES,
} from "@/domain/data/handball-library";
import type { EventDTO } from "@/domain/schemas/event";
import { isCoachingStaffMember } from "@/domain/schemas/handball";
import {
  HALL_SPACE_LABELS,
  TRAINING_PHASE_LABELS,
  TRAINING_PHASE_ORDER,
  type TrainingPhaseType,
} from "@/domain/schemas/training";
import {
  LIBRARY_AGE_TIER_LABELS,
  LIBRARY_AGE_TIER_ORDER,
  LIBRARY_METHODOLOGY_LABELS,
  LIBRARY_METHODOLOGY_ORDER,
  LIBRARY_METHODOLOGY_SHORT_LABELS,
  LIBRARY_PRACTICE_CONTEXT_LABELS,
  LIBRARY_PRACTICE_CONTEXT_ORDER,
  mapLeagueAgeGroupToLibraryTier,
  type AdoptLibraryResultDTO,
  type LibraryAgeTier,
  type LibraryMethodology,
  type LibraryPracticeContext,
  type TrainingLibraryAdoptedStatusDTO,
} from "@/domain/schemas/training-library";
import { cn } from "@/lib/utils";

type LibraryTab = "drills" | "blocks" | "templates" | "packs";

function TrainingLibraryContent() {
  const { me, activeTeam } = useAppContext();
  const searchParams = useSearchParams();

  const initialTab = useMemo<LibraryTab>(() => {
    const raw = searchParams.get("tab");
    if (
      raw === "drills" ||
      raw === "blocks" ||
      raw === "templates" ||
      raw === "packs"
    ) {
      return raw;
    }
    return "drills";
  }, [searchParams]);

  const teamAgeTier = useMemo(
    () => mapLeagueAgeGroupToLibraryTier(activeTeam?.ageGroup),
    [activeTeam?.ageGroup]
  );

  const [tab, setTab] = useState<LibraryTab>(initialTab);
  const [methodology, setMethodology] = useState<"ALL" | LibraryMethodology>(
    "ALL"
  );
  const [ageTier, setAgeTier] = useState<"ALL" | LibraryAgeTier>(
    () => teamAgeTier ?? "ALL"
  );
  const [practiceContext, setPracticeContext] = useState<
    "ALL" | LibraryPracticeContext
  >("ALL");
  const [phase, setPhase] = useState<"ALL" | TrainingPhaseType>("ALL");
  const [searchQuery, setSearchQuery] = useState("");

  const [adopted, setAdopted] = useState<TrainingLibraryAdoptedStatusDTO>({
    drills: [],
    blocks: [],
    templates: [],
  });
  const [upcomingTrainings, setUpcomingTrainings] = useState<EventDTO[]>([]);
  const [detailTarget, setDetailTarget] = useState<LibraryDetailTarget | null>(
    null
  );
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const isCoachingStaff = isCoachingStaffMember(activeTeam);

  const loadStatus = useCallback(async () => {
    if (!activeTeam || !isCoachingStaff) return;
    const tid = encodeURIComponent(activeTeam.teamId);
    const [libRes, evRes] = await Promise.all([
      fetch(`/api/v1/teams/${tid}/training-library`, { cache: "no-store" }),
      fetch(`/api/v1/teams/${tid}/events`, { cache: "no-store" }),
    ]);
    if (libRes.ok) {
      const data = await libRes.json();
      if (data.adopted) setAdopted(data.adopted);
    }
    if (evRes.ok) {
      const data = await evRes.json();
      const nowMs = Date.now() - 2 * 60 * 60 * 1000;
      const upcoming = ((data.events ?? []) as EventDTO[])
        .filter(
          (e) =>
            e.type === "TRAINING" &&
            !e.isCancelled &&
            new Date(e.startAt).getTime() >= nowMs
        )
        .sort((a, b) => a.startAt.localeCompare(b.startAt));
      setUpcomingTrainings(upcoming);
    }
  }, [activeTeam, isCoachingStaff]);

  useEffect(() => {
    if (!activeTeam || !isCoachingStaff) return;
    let active = true;
    const tid = encodeURIComponent(activeTeam.teamId);
    Promise.all([
      fetch(`/api/v1/teams/${tid}/training-library`, { cache: "no-store" }),
      fetch(`/api/v1/teams/${tid}/events`, { cache: "no-store" }),
    ]).then(async ([libRes, evRes]) => {
      if (!active) return;
      if (libRes.ok) {
        const data = await libRes.json();
        if (data.adopted) setAdopted(data.adopted);
      }
      if (evRes.ok) {
        const data = await evRes.json();
        const nowMs = Date.now() - 2 * 60 * 60 * 1000;
        const upcoming = ((data.events ?? []) as EventDTO[])
          .filter(
            (e) =>
              e.type === "TRAINING" &&
              !e.isCancelled &&
              new Date(e.startAt).getTime() >= nowMs
          )
          .sort((a, b) => a.startAt.localeCompare(b.startAt));
        setUpcomingTrainings(upcoming);
      }
    });
    return () => {
      active = false;
    };
  }, [activeTeam, isCoachingStaff]);

  const adoptedDrillSet = useMemo(
    () => new Set(adopted.drills),
    [adopted.drills]
  );
  const adoptedBlockSet = useMemo(
    () => new Set(adopted.blocks),
    [adopted.blocks]
  );
  const adoptedTemplateSet = useMemo(
    () => new Set(adopted.templates),
    [adopted.templates]
  );

  const filteredDrills = useMemo(
    () =>
      filterLibraryDrills({
        methodology,
        ageTier,
        practiceContext,
        phase,
        query: searchQuery,
      }),
    [methodology, ageTier, practiceContext, phase, searchQuery]
  );

  const filteredBlocks = useMemo(
    () =>
      filterLibraryBlocks({
        methodology,
        ageTier,
        practiceContext,
        phase,
        query: searchQuery,
      }),
    [methodology, ageTier, practiceContext, phase, searchQuery]
  );

  const filteredTemplates = useMemo(
    () =>
      filterLibraryTemplates({
        methodology,
        ageTier,
        practiceContext,
        query: searchQuery,
      }),
    [methodology, ageTier, practiceContext, searchQuery]
  );

  const filteredPacks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return HANDBALL_LIBRARY_PACKS.filter((p) => {
      if (methodology !== "ALL" && p.methodology !== methodology) return false;
      if (ageTier !== "ALL" && !p.ageTiers.includes(ageTier)) return false;
      if (
        practiceContext !== "ALL" &&
        !p.practiceContexts.includes(practiceContext)
      ) {
        return false;
      }
      if (
        q &&
        !p.title.toLowerCase().includes(q) &&
        !p.description.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [methodology, ageTier, practiceContext, searchQuery]);

  if (!activeTeam || !me) return null;

  // Strikte Rollen-Adaptivität: Nicht-Trainer ruhig auf Termine verweisen
  if (!isCoachingStaff) {
    return (
      <div className="space-y-5">
        <PageHeader title="Praxis-Bibliothek" subtitle={activeTeam.teamName} />
        <EmptyState
          icon={<Dumbbell className="h-5 w-5" />}
          title="Praxis-Bibliothek für das Trainer-Team"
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

  function handleAdopted(result: AdoptLibraryResultDTO, label: string) {
    if (result.appliedPlanId) {
      setStatusMessage(
        `Vorlage „${label}“ direkt auf den gewählten Trainingstermin angewendet.`
      );
    } else if (result.kind === "pack") {
      const total =
        result.drillsCreated + result.blocksCreated + result.templatesCreated;
      setStatusMessage(
        total > 0
          ? `Themenpaket „${label}“ übernommen: ${result.drillsCreated} Übungen, ${result.blocksCreated} Blöcke, ${result.templatesCreated} Vorlagen.`
          : `Alle Inhalte aus „${label}“ sind bereits in deiner Bibliothek vorhanden.`
      );
    } else if (result.alreadyExisted) {
      setStatusMessage(`„${label}“ ist bereits in deiner Bibliothek vorhanden.`);
    } else {
      setStatusMessage(
        `„${label}“ wurde in deine ${result.scope === "CLUB" ? "Vereins-" : "Team-"}Bibliothek übernommen.`
      );
    }
    void loadStatus();
  }

  const hasActiveFilters =
    methodology !== "ALL" ||
    ageTier !== "ALL" ||
    practiceContext !== "ALL" ||
    phase !== "ALL" ||
    searchQuery.trim().length > 0;

  return (
    <div className="space-y-5">
      {/* Kompakter Header: max. 2 Zeilen, max. 1 sekundäre Zurück-Aktion */}
      <PageHeader
        title="Handball Praxis-Bibliothek"
        subtitle="Dänische Schule, DHB-RTK & moderner Handball – freiwillig stöbern & per 1 Klick übernehmen"
        actions={
          <Button asChild variant="outline" size="sm">
            <Link href="/training">
              <ArrowLeft className="h-4 w-4" />
              Zurück zu Training
            </Link>
          </Button>
        }
      />

      {statusMessage && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/80 dark:border-emerald-900/60 dark:bg-emerald-950/40 px-3.5 py-2.5 text-xs font-medium text-emerald-900 dark:text-emerald-200">
          <span>{statusMessage}</span>
          <div className="flex items-center gap-3 shrink-0">
            <Link href="/training" className="underline font-semibold">
              Zu meiner Bibliothek
            </Link>
            <button
              type="button"
              onClick={() => setStatusMessage(null)}
              className="underline cursor-pointer"
            >
              OK
            </button>
          </div>
        </div>
      )}

      {/* 4 ruhige Segmented Tabs */}
      <Tabs value={tab} onValueChange={(v) => setTab(v as LibraryTab)}>
        <TabsList>
          <TabsTrigger value="drills">
            <BookOpen className="h-4 w-4" />
            Übungen ({HANDBALL_LIBRARY_DRILLS.length})
          </TabsTrigger>
          <TabsTrigger value="blocks">
            <Layers className="h-4 w-4" />
            Blöcke ({HANDBALL_LIBRARY_BLOCKS.length})
          </TabsTrigger>
          <TabsTrigger value="templates">
            <FileText className="h-4 w-4" />
            Vorlagen ({HANDBALL_LIBRARY_TEMPLATES.length})
          </TabsTrigger>
          <TabsTrigger value="packs">
            <Sparkles className="h-4 w-4" />
            Pakete ({HANDBALL_LIBRARY_PACKS.length})
          </TabsTrigger>
        </TabsList>
      </Tabs>

      {/* Ebene 1: Einzeilige Schul-FilterChips + kompakte Filterzeile */}
      <div className="space-y-2.5">
        <FilterChips<"ALL" | LibraryMethodology>
          ariaLabel="Handball-Schule filtern"
          value={methodology}
          onChange={setMethodology}
          options={[
            { value: "ALL", label: "Alle Schulen" },
            ...LIBRARY_METHODOLOGY_ORDER.map((m) => ({
              value: m,
              label: LIBRARY_METHODOLOGY_LABELS[m],
            })),
          ]}
        />

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[180px]">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Nach Übung, Thema oder Material suchen…"
              className="h-9 pl-8 text-xs"
            />
          </div>

          <SelectNative
            aria-label="Altersklasse filtern"
            value={ageTier}
            onChange={(e) =>
              setAgeTier(e.target.value as "ALL" | LibraryAgeTier)
            }
            className="h-9 text-xs w-40"
          >
            <option value="ALL">Alle Altersklassen</option>
            {LIBRARY_AGE_TIER_ORDER.map((tier) => (
              <option key={tier} value={tier}>
                {LIBRARY_AGE_TIER_LABELS[tier]}
                {teamAgeTier === tier ? " ★" : ""}
              </option>
            ))}
          </SelectNative>

          {(tab === "drills" || tab === "blocks") && (
            <SelectNative
              aria-label="Trainingsphase filtern"
              value={phase}
              onChange={(e) =>
                setPhase(e.target.value as "ALL" | TrainingPhaseType)
              }
              className="h-9 text-xs w-40"
            >
              <option value="ALL">Alle Phasen</option>
              {TRAINING_PHASE_ORDER.map((p) => (
                <option key={p} value={p}>
                  {TRAINING_PHASE_LABELS[p]}
                </option>
              ))}
            </SelectNative>
          )}

          <SelectNative
            aria-label="Praxis-Kontext filtern"
            value={practiceContext}
            onChange={(e) =>
              setPracticeContext(
                e.target.value as "ALL" | LibraryPracticeContext
              )
            }
            className="h-9 text-xs w-44"
          >
            <option value="ALL">Alle Hallen-Situationen</option>
            {LIBRARY_PRACTICE_CONTEXT_ORDER.map((ctx) => (
              <option key={ctx} value={ctx}>
                {LIBRARY_PRACTICE_CONTEXT_LABELS[ctx]}
              </option>
            ))}
          </SelectNative>

          {hasActiveFilters && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-9 text-xs"
              onClick={() => {
                setMethodology("ALL");
                setAgeTier("ALL");
                setPracticeContext("ALL");
                setPhase("ALL");
                setSearchQuery("");
              }}
            >
              Zurücksetzen
            </Button>
          )}
        </div>
      </div>

      {/* ================================================================ */}
      {/* TAB 1: KURATIERTE ÜBUNGEN (mit SVG-Handballfeld-Thumbnail)       */}
      {/* ================================================================ */}
      {tab === "drills" &&
        (filteredDrills.length === 0 ? (
          <EmptyState
            icon={<BookOpen className="h-5 w-5" />}
            title="Keine passenden Übungen gefunden"
            description={`Passe einen Filter an oder setze alle Filter zurück, um alle ${HANDBALL_LIBRARY_DRILLS.length} kuratierten Handball-Übungen zu sehen.`}
          />
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {filteredDrills.map((d) => {
              const isAdopted = adoptedDrillSet.has(d.catalogKey);
              return (
                <Card
                  key={d.catalogKey}
                  interactive
                  data-testid={`library-drill-card-${d.catalogKey}`}
                >
                  <CardContent className="p-3.5 flex items-start gap-3">
                    <DrillDiagramViewer
                      courtMode={d.courtMode}
                      diagramData={d.diagramData}
                      variant="thumbnail"
                      title={d.title}
                      className="w-20 h-20 shrink-0"
                    />
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge variant="secondary">
                          {LIBRARY_METHODOLOGY_SHORT_LABELS[d.methodology]}
                        </Badge>
                        <Badge variant="outline">
                          {TRAINING_PHASE_LABELS[d.phase]}
                        </Badge>
                        {isAdopted && (
                          <Badge variant="fit" className="gap-1">
                            <CheckCircle2 className="h-3 w-3" />
                            Übernommen
                          </Badge>
                        )}
                      </div>

                      <h2 className="font-bold text-sm leading-snug">
                        <button
                          type="button"
                          onClick={() =>
                            setDetailTarget({ kind: "drill", item: d })
                          }
                          className={cn(
                            CARD_OVERLAY_TRIGGER_CLASS,
                            "transition-colors group-hover:text-primary"
                          )}
                        >
                          {d.title}
                        </button>
                      </h2>

                      <p className="text-[11px] text-muted-foreground truncate">
                        {d.durationMinutes} Min. · {d.minPlayers}–{d.maxPlayers}{" "}
                        Spieler · {HALL_SPACE_LABELS[d.hallSpace]}
                      </p>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        ))}

      {/* ================================================================ */}
      {/* TAB 2: KURATIERTE ÜBUNGSBLÖCKE                                   */}
      {/* ================================================================ */}
      {tab === "blocks" &&
        (filteredBlocks.length === 0 ? (
          <EmptyState
            icon={<Layers className="h-5 w-5" />}
            title="Keine passenden Blöcke gefunden"
            description="Setze die Filter zurück, um alle 14 Handball-Trainingsblöcke zu sehen."
          />
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {filteredBlocks.map((blk) => {
              const summary = computeLibraryBlockSummary(blk);
              const isAdopted = adoptedBlockSet.has(blk.catalogKey);
              return (
                <Card
                  key={blk.catalogKey}
                  interactive
                  data-testid={`library-block-card-${blk.catalogKey}`}
                >
                  <CardContent className="p-4 space-y-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge variant="secondary">
                        {LIBRARY_METHODOLOGY_SHORT_LABELS[blk.methodology]}
                      </Badge>
                      <Badge variant="outline" className="font-mono gap-1">
                        <Clock className="h-3 w-3" />
                        {summary.totalDurationMinutes} Min.
                      </Badge>
                      {isAdopted && (
                        <Badge variant="fit" className="gap-1">
                          <CheckCircle2 className="h-3 w-3" />
                          Übernommen
                        </Badge>
                      )}
                    </div>

                    <h2 className="font-bold text-sm leading-snug">
                      <button
                        type="button"
                        onClick={() =>
                          setDetailTarget({ kind: "block", item: blk })
                        }
                        className={cn(
                          CARD_OVERLAY_TRIGGER_CLASS,
                          "transition-colors group-hover:text-primary"
                        )}
                      >
                        {blk.title}
                      </button>
                    </h2>

                    <p className="text-xs text-muted-foreground line-clamp-2">
                      {blk.description}
                    </p>

                    <p className="text-[11px] text-muted-foreground">
                      {summary.exerciseCount} Übungen ·{" "}
                      {TRAINING_PHASE_LABELS[blk.phase]}
                    </p>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        ))}

      {/* ================================================================ */}
      {/* TAB 3: KOMPLETTE TRAININGSVORLAGEN                               */}
      {/* ================================================================ */}
      {tab === "templates" &&
        (filteredTemplates.length === 0 ? (
          <EmptyState
            icon={<FileText className="h-5 w-5" />}
            title="Keine passenden Trainingsvorlagen gefunden"
            description="Setze die Filter zurück, um alle 10 fertigen 60–90-Minuten-Einheiten zu sehen."
          />
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {filteredTemplates.map((tpl) => {
              const isAdopted = adoptedTemplateSet.has(tpl.catalogKey);
              return (
                <Card
                  key={tpl.catalogKey}
                  interactive
                  data-testid={`library-template-card-${tpl.catalogKey}`}
                >
                  <CardContent className="p-4 space-y-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge variant="secondary">
                        {LIBRARY_METHODOLOGY_SHORT_LABELS[tpl.methodology]}
                      </Badge>
                      <Badge variant="outline" className="font-mono gap-1">
                        <Clock className="h-3 w-3" />
                        {tpl.targetDurationMinutes} Min.
                      </Badge>
                      {isAdopted && (
                        <Badge variant="fit" className="gap-1">
                          <CheckCircle2 className="h-3 w-3" />
                          Übernommen
                        </Badge>
                      )}
                    </div>

                    <h2 className="font-bold text-sm leading-snug">
                      <button
                        type="button"
                        onClick={() =>
                          setDetailTarget({ kind: "template", item: tpl })
                        }
                        className={cn(
                          CARD_OVERLAY_TRIGGER_CLASS,
                          "transition-colors group-hover:text-primary"
                        )}
                      >
                        {tpl.title}
                      </button>
                    </h2>

                    <p className="text-xs text-muted-foreground line-clamp-2">
                      {tpl.focus}
                    </p>

                    <p className="text-[11px] text-muted-foreground">
                      {tpl.blockKeys.length} Blöcke ·{" "}
                      {HALL_SPACE_LABELS[tpl.hallSpace]}
                    </p>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        ))}

      {/* ================================================================ */}
      {/* TAB 4: SELEKTIVE THEMENPAKETE                                    */}
      {/* ================================================================ */}
      {tab === "packs" &&
        (filteredPacks.length === 0 ? (
          <EmptyState
            icon={<Sparkles className="h-5 w-5" />}
            title="Keine passenden Themenpakete"
            description="Setze die Filter zurück, um alle 8 kuratierten Themenpakete anzuzeigen."
          />
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {filteredPacks.map((pack) => {
              const allDrillsAdopted = pack.drillKeys.every((k) =>
                adoptedDrillSet.has(k)
              );
              return (
                <Card
                  key={pack.packId}
                  interactive
                  data-testid={`library-pack-card-${pack.packId}`}
                >
                  <CardContent className="p-4 space-y-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge variant="secondary">
                        {LIBRARY_METHODOLOGY_SHORT_LABELS[pack.methodology]}
                      </Badge>
                      {allDrillsAdopted && (
                        <Badge variant="fit" className="gap-1">
                          <CheckCircle2 className="h-3 w-3" />
                          Vollständig übernommen
                        </Badge>
                      )}
                    </div>

                    <h2 className="font-bold text-sm leading-snug">
                      <button
                        type="button"
                        onClick={() =>
                          setDetailTarget({ kind: "pack", item: pack })
                        }
                        className={cn(
                          CARD_OVERLAY_TRIGGER_CLASS,
                          "transition-colors group-hover:text-primary"
                        )}
                      >
                        {pack.title}
                      </button>
                    </h2>

                    <p className="text-xs text-muted-foreground line-clamp-2">
                      {pack.description}
                    </p>

                    <p className="flex flex-wrap items-center gap-x-2 text-[11px] text-muted-foreground">
                      <span className="inline-flex items-center gap-1">
                        <Package className="h-3 w-3 text-primary" />
                        {pack.drillKeys.length} Übungen · {pack.blockKeys.length}{" "}
                        Blöcke · {pack.templateKeys.length} Vorlagen
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Users className="h-3 w-3" />
                        {pack.ageTiers
                          .map((a) => LIBRARY_AGE_TIER_LABELS[a])
                          .join(", ")}
                      </span>
                    </p>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        ))}

      {/* Detail-Dialog mit animierter Handballfeld-Aufbauskizze & 1-Klick-Übernahme */}
      <LibraryDetailDialog
        key={
          detailTarget
            ? `${detailTarget.kind}-${detailTarget.kind === "pack" ? detailTarget.item.packId : detailTarget.item.catalogKey}`
            : "none"
        }
        target={detailTarget}
        onOpenChange={(open) => {
          if (!open) setDetailTarget(null);
        }}
        teamId={activeTeam.teamId}
        isAdopted={
          detailTarget?.kind === "drill"
            ? adoptedDrillSet.has(detailTarget.item.catalogKey)
            : detailTarget?.kind === "block"
              ? adoptedBlockSet.has(detailTarget.item.catalogKey)
              : detailTarget?.kind === "template"
                ? adoptedTemplateSet.has(detailTarget.item.catalogKey)
                : false
        }
        upcomingTrainings={upcomingTrainings}
        onAdopted={handleAdopted}
      />
    </div>
  );
}

export default function TrainingLibraryPage() {
  return (
    <Suspense fallback={null}>
      <TrainingLibraryContent />
    </Suspense>
  );
}
