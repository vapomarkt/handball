"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertCircle,
  Building2,
  ExternalLink,
  Layers,
  Loader2,
  MoreHorizontal,
  RefreshCw,
  SlidersHorizontal,
  Trophy,
} from "lucide-react";
import { useAppContext } from "@/components/providers/app-context";
import { CompetitionQuickFixDialog } from "@/components/standings/competition-quick-fix-dialog";
import { CupCompetitionPanel } from "@/components/standings/cup-competition-panel";
import { StandingsSettingsDialog } from "@/components/standings/standings-settings-dialog";
import { TeamStandingsPanel } from "@/components/standings/team-standings-panel";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { isStaffMember } from "@/domain/schemas/handball";
import type { TeamStandingsOverviewDTO } from "@/domain/schemas/standings";
import { cn } from "@/lib/utils";

type StandingsSectionTab = "league" | "cup";

interface LoadedStandingsState {
  teamId: string;
  standings: TeamStandingsOverviewDTO | null;
  error: string | null;
}

function TabellePageContent() {
  const { activeTeam, selectableTeams, setActiveTeamId } = useAppContext();
  const router = useRouter();
  const searchParams = useSearchParams();
  const tabParam = searchParams.get("tab");
  const competitionIdParam = searchParams.get("competitionId");
  const teamIdParam = searchParams.get("teamId");

  const [loaded, setLoaded] = useState<LoadedStandingsState | null>(null);
  const [sectionOverride, setSectionOverride] = useState<{
    teamId: string;
    value: StandingsSectionTab;
  } | null>(null);
  const [switchingCompetition, setSwitchingCompetition] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "info" | "error";
    text: string;
  } | null>(null);
  const [competitionsOpen, setCompetitionsOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  // Deep-Link-Support für Push-Meldungen (`throwoff://tabelle?teamId=...`)
  useEffect(() => {
    if (!teamIdParam || !activeTeam || teamIdParam === activeTeam.teamId) return;
    if (selectableTeams.some((t) => t.teamId === teamIdParam)) {
      setActiveTeamId(teamIdParam);
    }
  }, [teamIdParam, activeTeam, selectableTeams, setActiveTeamId]);

  const activeTeamId = activeTeam?.teamId ?? null;
  const isStaff = isStaffMember(activeTeam);

  const fetchStandings = useCallback(
    async (teamId: string, competitionId?: string | null) => {
      const qs = competitionId
        ? `?competitionId=${encodeURIComponent(competitionId)}`
        : "";
      const res = await fetch(
        `/api/v1/teams/${encodeURIComponent(teamId)}/standings${qs}`,
        { cache: "no-store" }
      );
      const data = await res.json();
      if (!res.ok) {
        throw new Error(
          data.error?.message ?? "Tabelle konnte nicht geladen werden."
        );
      }
      return (data.standings ?? null) as TeamStandingsOverviewDTO | null;
    },
    []
  );

  // Initial-Load bei Team-Wechsel (oder expliziter competitionId in der URL)
  useEffect(() => {
    if (!activeTeamId) return;
    let cancelled = false;

    fetchStandings(activeTeamId, competitionIdParam)
      .then((data) => {
        if (cancelled) return;
        setLoaded({ teamId: activeTeamId, standings: data, error: null });

        // Falls explizit ?tab=cup angefordert wurde und aktuell eine Liga geladen ist, direkt Pokal nachladen
        if (tabParam === "cup" && data && data.activeCompetitionPhase !== "CUP") {
          const firstCup = (data.competitions ?? []).find(
            (c) =>
              c.phaseType === "CUP" &&
              c.status !== "DISMISSED" &&
              c.status !== "PENDING_REVIEW"
          );
          if (firstCup) {
            fetchStandings(activeTeamId, firstCup.id)
              .then((cupData) => {
                if (!cancelled && cupData) {
                  setLoaded({
                    teamId: activeTeamId,
                    standings: cupData,
                    error: null,
                  });
                }
              })
              .catch(() => {
                // Best effort – bestehender Zustand bleibt sichtbar
              });
          }
        }
      })
      .catch((err) => {
        if (cancelled) return;
        setLoaded({
          teamId: activeTeamId,
          standings: null,
          error:
            err instanceof Error
              ? err.message
              : "Tabelle konnte nicht geladen werden.",
        });
      });

    return () => {
      cancelled = true;
    };
  }, [activeTeamId, competitionIdParam, tabParam, fetchStandings]);

  const isCurrent = Boolean(activeTeamId && loaded?.teamId === activeTeamId);
  const loading = Boolean(activeTeamId && !isCurrent);
  const standings = isCurrent ? (loaded?.standings ?? null) : null;
  const loadError = isCurrent ? (loaded?.error ?? null) : null;

  const visibleCompetitions = useMemo(
    () =>
      (standings?.competitions ?? []).filter(
        (c) => c.status !== "DISMISSED" && c.status !== "PENDING_REVIEW"
      ),
    [standings]
  );

  const leagueCompetitions = useMemo(
    () => visibleCompetitions.filter((c) => c.phaseType !== "CUP"),
    [visibleCompetitions]
  );

  const cupCompetitions = useMemo(
    () => visibleCompetitions.filter((c) => c.phaseType === "CUP"),
    [visibleCompetitions]
  );

  const hasLeague =
    leagueCompetitions.length > 0 ||
    (standings?.activeCompetitionPhase !== "CUP" &&
      standings?.availability === "AVAILABLE");
  const hasCup =
    cupCompetitions.length > 0 ||
    standings?.activeCompetitionPhase === "CUP" ||
    Boolean(standings?.cupOverview);

  const showSectionTabs = hasLeague && hasCup;

  const derivedSection: StandingsSectionTab = useMemo(() => {
    if (!hasCup) return "league";
    if (!hasLeague) return "cup";
    if (sectionOverride && sectionOverride.teamId === activeTeamId) {
      return sectionOverride.value;
    }
    if (
      tabParam === "cup" ||
      standings?.activeCompetitionPhase === "CUP"
    ) {
      return "cup";
    }
    return "league";
  }, [
    hasCup,
    hasLeague,
    sectionOverride,
    activeTeamId,
    tabParam,
    standings?.activeCompetitionPhase,
  ]);

  async function handleSelectCompetition(competitionId: string) {
    if (!activeTeamId || switchingCompetition) return;
    setSwitchingCompetition(true);
    setFeedback(null);
    try {
      const updated = await fetchStandings(activeTeamId, competitionId);
      setLoaded({ teamId: activeTeamId, standings: updated, error: null });
    } catch (err) {
      setFeedback({
        type: "error",
        text:
          err instanceof Error
            ? err.message
            : "Wettbewerb konnte nicht gewechselt werden.",
      });
    } finally {
      setSwitchingCompetition(false);
    }
  }

  async function handleSwitchSection(next: StandingsSectionTab) {
    if (!activeTeamId || next === derivedSection) return;
    setSectionOverride({ teamId: activeTeamId, value: next });
    setFeedback(null);

    if (next === "cup") {
      const targetCup =
        cupCompetitions.find((c) => c.status === "ACTIVE") ??
        cupCompetitions[0];
      if (targetCup && standings?.activeCompetitionId !== targetCup.id) {
        await handleSelectCompetition(targetCup.id);
      }
    } else {
      const targetLeague =
        leagueCompetitions.find((c) => c.role === "PRIMARY") ??
        leagueCompetitions[0];
      if (targetLeague && standings?.activeCompetitionId !== targetLeague.id) {
        await handleSelectCompetition(targetLeague.id);
      }
    }
  }

  async function handleRefresh() {
    if (!activeTeamId || !standings?.group || refreshing) return;
    setRefreshing(true);
    setFeedback(null);
    try {
      const qs = standings.activeCompetitionId
        ? `?competitionId=${encodeURIComponent(standings.activeCompetitionId)}`
        : "";
      const res = await fetch(
        `/api/v1/teams/${encodeURIComponent(activeTeamId)}/standings/refresh${qs}`,
        { method: "POST" }
      );
      const data = await res.json();
      if (!res.ok) {
        throw new Error(
          data.error?.message ?? "Daten konnten nicht aktualisiert werden."
        );
      }
      if (data.standings) {
        setLoaded({
          teamId: activeTeamId,
          standings: data.standings,
          error: null,
        });
      }
      setFeedback({
        type: "info",
        text:
          derivedSection === "cup"
            ? "Pokalrunde aktualisiert."
            : "Offizielle Tabelle aktualisiert.",
      });
    } catch (err) {
      setFeedback({
        type: "error",
        text:
          err instanceof Error
            ? err.message
            : "Daten konnten nicht aktualisiert werden.",
      });
    } finally {
      setRefreshing(false);
    }
  }

  if (!activeTeam) {
    return (
      <EmptyState
        icon={<Trophy className="h-5 w-5" />}
        title="Keine Mannschaft ausgewählt"
        description="Wähle oben eine Mannschaft aus, um den aktuellen Wettbewerb und die Tabelle zu sehen."
      />
    );
  }

  const pageTitle =
    hasLeague && hasCup
      ? "Tabelle & Pokal"
      : !hasLeague && hasCup
        ? "Pokal"
        : "Tabelle";

  const showStaffHeaderActions =
    isStaff &&
    Boolean(standings) &&
    standings?.availability !== "NO_LEAGUE_LINK";

  return (
    <div className="space-y-4">
      <PageHeader
        title={pageTitle}
        subtitle={activeTeam.teamName}
        actions={
          showStaffHeaderActions ? (
            <>
              {standings?.group && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={refreshing}
                  onClick={() => void handleRefresh()}
                >
                  {refreshing ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <RefreshCw className="h-4 w-4" />
                  )}
                  <span className="hidden sm:inline">Aktualisieren</span>
                </Button>
              )}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    className="h-9 w-9"
                    aria-label="Wettbewerbs-Optionen"
                  >
                    <MoreHorizontal className="h-4 w-4" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onSelect={() => setCompetitionsOpen(true)}>
                    <Layers className="h-4 w-4 text-muted-foreground" />
                    <span>Wettbewerbe &amp; Staffel ändern</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => setSettingsOpen(true)}>
                    <SlidersHorizontal className="h-4 w-4 text-muted-foreground" />
                    <span>Anzeige &amp; Zonen anpassen</span>
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onSelect={() => router.push("/termine?tab=sync")}
                  >
                    <ExternalLink className="h-4 w-4 text-muted-foreground" />
                    <span>Liga-Import &amp; Sync</span>
                  </DropdownMenuItem>
                  {activeTeam.isClubAdmin && (
                    <>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem
                        onSelect={() => router.push("/verwaltung?tab=teams")}
                      >
                        <Building2 className="h-4 w-4 text-muted-foreground" />
                        <span>Alle Vereins-Tabellen</span>
                      </DropdownMenuItem>
                    </>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            </>
          ) : undefined
        }
      />

      {/* Ebene 1: Ruhiger Segmented Control – NUR wenn Liga UND Pokal existieren */}
      {showSectionTabs && (
        <Tabs
          value={derivedSection}
          onValueChange={(v) =>
            void handleSwitchSection(v as StandingsSectionTab)
          }
        >
          <TabsList>
            <TabsTrigger value="league" data-testid="tab-competition-league">
              <Trophy className="h-4 w-4" />
              Liga
            </TabsTrigger>
            <TabsTrigger value="cup" data-testid="tab-competition-cup">
              <Trophy className="h-4 w-4" />
              Pokal
            </TabsTrigger>
          </TabsList>
        </Tabs>
      )}

      {loadError && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-destructive/30 bg-destructive/10 px-3.5 py-2.5 text-xs text-destructive"
        >
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{loadError}</span>
        </div>
      )}

      {feedback && (
        <div
          className={cn(
            "flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs",
            feedback.type === "error"
              ? "border-destructive/30 bg-destructive/10 text-destructive"
              : "border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300"
          )}
        >
          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Inhalt: Entweder Pokal-Ansicht oder Liga-Tabelle */}
      {derivedSection === "cup" && standings && standings.cupOverview ? (
        <CupCompetitionPanel
          standings={standings}
          cupOverview={standings.cupOverview}
          cupCompetitions={cupCompetitions}
          isStaff={isStaff}
          switchingCompetition={switchingCompetition}
          onSelectCompetition={(id) => void handleSelectCompetition(id)}
          onOpenEvent={(eventId) =>
            router.push(`/termine?eventId=${encodeURIComponent(eventId)}`)
          }
        />
      ) : (
        <TeamStandingsPanel
          standings={standings}
          clubName={activeTeam.clubName}
          loading={loading || switchingCompetition}
          isStaff={isStaff}
          hideHeaderActions={true}
          onStandingsUpdated={(updated) => {
            if (activeTeamId) {
              setLoaded({
                teamId: activeTeamId,
                standings: updated,
                error: null,
              });
            }
          }}
          onOpenLeagueSync={
            isStaff ? () => router.push("/termine?tab=sync") : undefined
          }
          onOpenEvent={(eventId) =>
            router.push(`/termine?eventId=${encodeURIComponent(eventId)}`)
          }
        />
      )}

      {/* Staff-Dialoge über das Page-Header-Menü */}
      {isStaff && standings && (
        <>
          <StandingsSettingsDialog
            key={`${standings.teamId}-${standings.showStandings}-${standings.autoCompetitionSync}-${JSON.stringify(standings.zoneConfig)}`}
            open={settingsOpen}
            onOpenChange={setSettingsOpen}
            standings={standings}
            onSaved={(updated) => {
              if (activeTeamId) {
                setLoaded({
                  teamId: activeTeamId,
                  standings: updated,
                  error: null,
                });
              }
            }}
          />
          <CompetitionQuickFixDialog
            open={competitionsOpen}
            onOpenChange={setCompetitionsOpen}
            standings={standings}
            clubName={activeTeam.clubName}
            defaultShowAddPicker={standings.availability === "NO_LEAGUE_LINK"}
            onUpdated={(updated) => {
              if (activeTeamId) {
                setLoaded({
                  teamId: activeTeamId,
                  standings: updated,
                  error: null,
                });
              }
            }}
          />
        </>
      )}
    </div>
  );
}

export default function TabellePage() {
  return (
    <Suspense fallback={null}>
      <TabellePageContent />
    </Suspense>
  );
}
