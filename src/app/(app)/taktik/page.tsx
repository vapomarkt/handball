"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  FileText,
  List,
  Loader2,
  Lock,
  MoreHorizontal,
  Plus,
  RotateCcw,
  Save,
  Share2,
  Shield,
  Sparkles,
  Trash2,
  Waypoints,
} from "lucide-react";
import { useAppContext } from "@/components/providers/app-context";
import { ScoutingPanel } from "@/components/scouting/scouting-panel";
import { HandballCourtBoard } from "@/components/tactics/handball-court-board";
import { TacticCatalogDialog } from "@/components/tactics/tactic-catalog-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  CARD_ACTION_LAYER_CLASS,
  CARD_OVERLAY_TRIGGER_CLASS,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { CardListSkeleton, EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PageHeader } from "@/components/ui/page-header";
import { SelectNative } from "@/components/ui/select-native";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import {
  isCoachingStaffMember,
  isStaffMember,
} from "@/domain/schemas/handball";
import {
  COURT_MODE_LABELS,
  TACTIC_CATEGORY_LABELS,
  type CourtMode,
  type TacticBoardData,
  type TacticCategory,
  type TacticPlayDTO,
} from "@/domain/schemas/tactic";
import {
  cloneBoardData,
  createPlayBaselineSignature,
} from "@/domain/services/tactic-board-history";
import { createFormationPreset } from "@/domain/services/tactic-presets";

type ActiveTab = "playbook" | "scouting";

type PendingNavigationAction =
  | { type: "select-play"; play: TacticPlayDTO; switchToPlaybook?: boolean }
  | { type: "new-play" }
  | { type: "duplicate-play"; play: TacticPlayDTO };

interface SavedDraftSnapshot {
  title: string;
  description: string;
  category: TacticCategory;
  isSharedWithTeam: boolean;
  courtMode: CourtMode;
  boardData: TacticBoardData;
}

const CATEGORIES = Object.keys(TACTIC_CATEGORY_LABELS) as TacticCategory[];

function createDefaultNewDraft(): SavedDraftSnapshot {
  const preset = createFormationPreset("6_0");
  return {
    title: "Neue Auslösehandlung",
    description: "",
    category: "TRIGGER_PLAY",
    isSharedWithTeam: false,
    courtMode: preset.courtMode,
    boardData: preset.boardData,
  };
}

function TaktikPageContent() {
  const { me, activeTeam } = useAppContext();
  const searchParams = useSearchParams();
  const playIdFromUrl = searchParams.get("playId");
  const tabFromUrl = searchParams.get("tab");
  const opponentNameFromUrl = searchParams.get("opponentName");
  const leagueNameFromUrl = searchParams.get("leagueName");
  const externalUrlFromUrl = searchParams.get("externalUrl");

  const [tab, setTab] = useState<ActiveTab>(() =>
    tabFromUrl === "scouting" ? "scouting" : "playbook"
  );
  const [plays, setPlays] = useState<TacticPlayDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [categoryFilter, setCategoryFilter] = useState<"ALL" | TacticCategory>(
    "ALL"
  );
  const [mobileListOpen, setMobileListOpen] = useState(false);

  // Aktiver Spielzug im Editor / Viewer
  const initialNew = useMemo(() => createDefaultNewDraft(), []);
  const [selectedPlayId, setSelectedPlayId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState(initialNew.title);
  const [draftDesc, setDraftDesc] = useState(initialNew.description);
  const [draftCategory, setDraftCategory] = useState<TacticCategory>(
    initialNew.category
  );
  const [draftShared, setDraftShared] = useState(initialNew.isSharedWithTeam);
  const [draftCourtMode, setDraftCourtMode] = useState<CourtMode>(
    initialNew.courtMode
  );
  const [draftBoard, setDraftBoard] = useState<TacticBoardData>(
    initialNew.boardData
  );
  const [baselineSnapshot, setBaselineSnapshot] =
    useState<SavedDraftSnapshot>(initialNew);
  const [baselineSignature, setBaselineSignature] = useState<string>(() =>
    createPlayBaselineSignature(initialNew)
  );
  const [showDescField, setShowDescField] = useState(false);
  const [editorResetNonce, setEditorResetNonce] = useState(0);

  const [isCreatingNew, setIsCreatingNew] = useState(false);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [deletePlayTarget, setDeletePlayTarget] =
    useState<TacticPlayDTO | null>(null);
  const [pendingNav, setPendingNav] =
    useState<PendingNavigationAction | null>(null);
  const [catalogOpen, setCatalogOpen] = useState(false);

  const isCoachingStaff = isCoachingStaffMember(activeTeam);
  const isTeamStaff = isStaffMember(activeTeam);

  const currentSignature = useMemo(
    () =>
      createPlayBaselineSignature({
        title: draftTitle,
        description: draftDesc,
        category: draftCategory,
        isSharedWithTeam: draftShared,
        courtMode: draftCourtMode,
        boardData: draftBoard,
      }),
    [
      draftTitle,
      draftDesc,
      draftCategory,
      draftShared,
      draftCourtMode,
      draftBoard,
    ]
  );

  const hasUnsavedChanges =
    isCoachingStaff && currentSignature !== baselineSignature;

  // Browser-Warnung bei ungespeicherten Änderungen
  useEffect(() => {
    if (!hasUnsavedChanges) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [hasUnsavedChanges]);

  const applyDraftSnapshot = useCallback(
    (
      snapshot: SavedDraftSnapshot,
      options: {
        playId: string | null;
        creatingNew: boolean;
        bumpNonce?: boolean;
        markDirtyFromBaseline?: SavedDraftSnapshot;
      }
    ) => {
      const clonedBoard = cloneBoardData(snapshot.boardData);
      const nextSnap: SavedDraftSnapshot = {
        ...snapshot,
        boardData: clonedBoard,
      };
      setSelectedPlayId(options.playId);
      setIsCreatingNew(options.creatingNew);
      setDraftTitle(nextSnap.title);
      setDraftDesc(nextSnap.description);
      setDraftCategory(nextSnap.category);
      setDraftShared(nextSnap.isSharedWithTeam);
      setDraftCourtMode(nextSnap.courtMode);
      setDraftBoard(nextSnap.boardData);
      setShowDescField(nextSnap.description.trim().length > 0);
      setStatusMsg(null);
      setErrorMsg(null);

      const base = options.markDirtyFromBaseline ?? nextSnap;
      setBaselineSnapshot({
        ...base,
        boardData: cloneBoardData(base.boardData),
      });
      setBaselineSignature(createPlayBaselineSignature(base));

      if (options.bumpNonce) {
        setEditorResetNonce((n) => n + 1);
      }
    },
    []
  );

  const selectPlayIntoEditor = useCallback(
    (play: TacticPlayDTO, options?: { bumpNonce?: boolean }) => {
      applyDraftSnapshot(
        {
          title: play.title,
          description: play.description ?? "",
          category: play.category,
          isSharedWithTeam: play.isSharedWithTeam,
          courtMode: play.courtMode,
          boardData: play.boardData,
        },
        {
          playId: play.id,
          creatingNew: false,
          bumpNonce: options?.bumpNonce ?? false,
        }
      );
      setMobileListOpen(false);
    },
    [applyDraftSnapshot]
  );

  const startNewPlayImmediate = useCallback(() => {
    const fresh = createDefaultNewDraft();
    applyDraftSnapshot(fresh, {
      playId: null,
      creatingNew: true,
      bumpNonce: true,
    });
    setMobileListOpen(false);
  }, [applyDraftSnapshot]);

  const duplicatePlayImmediate = useCallback(
    (play: TacticPlayDTO) => {
      const copyTitle = `${play.title} (Kopie)`.slice(0, 120);
      const duplicated: SavedDraftSnapshot = {
        title: copyTitle,
        description: play.description ?? "",
        category: play.category,
        isSharedWithTeam: false,
        courtMode: play.courtMode,
        boardData: cloneBoardData(play.boardData),
      };
      // Baseline so setzen, dass „Speichern“ sofort als sinnvoll hervorgehoben wird
      const emptyBaseline: SavedDraftSnapshot = {
        ...duplicated,
        title: "",
      };
      applyDraftSnapshot(duplicated, {
        playId: null,
        creatingNew: true,
        bumpNonce: true,
        markDirtyFromBaseline: emptyBaseline,
      });
      setStatusMsg(
        "Kopie erstellt – passe sie beliebig an und klicke auf „Im Playbook speichern“."
      );
      setMobileListOpen(false);
    },
    [applyDraftSnapshot]
  );

  const loadPlays = useCallback(async (): Promise<TacticPlayDTO[]> => {
    if (!activeTeam) return [];
    try {
      const res = await fetch(
        `/api/v1/teams/${encodeURIComponent(activeTeam.teamId)}/tactics`,
        { cache: "no-store" }
      );
      if (res.ok) {
        const list: TacticPlayDTO[] = (await res.json()).plays ?? [];
        setPlays(list);
        return list;
      }
    } finally {
      setLoading(false);
    }
    return [];
  }, [activeTeam]);

  useEffect(() => {
    if (!activeTeam) return;
    let active = true;
    fetch(`/api/v1/teams/${encodeURIComponent(activeTeam.teamId)}/tactics`, {
      cache: "no-store",
    })
      .then(async (res) => {
        if (!active || !res.ok) return;
        const list: TacticPlayDTO[] = (await res.json()).plays ?? [];
        setPlays(list);
        const requested = playIdFromUrl
          ? list.find((p) => p.id === playIdFromUrl)
          : null;
        if (requested) {
          selectPlayIntoEditor(requested, { bumpNonce: true });
        } else if (list.length > 0) {
          selectPlayIntoEditor(list[0], { bumpNonce: true });
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [activeTeam, playIdFromUrl, selectPlayIntoEditor]);

  const filteredPlays = useMemo(() => {
    if (categoryFilter === "ALL") return plays;
    return plays.filter((p) => p.category === categoryFilter);
  }, [plays, categoryFilter]);

  const activePlayRecord = useMemo(
    () =>
      !isCreatingNew && selectedPlayId
        ? plays.find((p) => p.id === selectedPlayId) ?? null
        : null,
    [isCreatingNew, selectedPlayId, plays]
  );

  const runOrConfirmNavigation = (action: PendingNavigationAction) => {
    if (
      action.type === "select-play" &&
      !isCreatingNew &&
      selectedPlayId === action.play.id
    ) {
      if (action.switchToPlaybook) setTab("playbook");
      setMobileListOpen(false);
      return;
    }

    if (hasUnsavedChanges) {
      setPendingNav(action);
      return;
    }

    if (action.type === "select-play") {
      selectPlayIntoEditor(action.play);
      if (action.switchToPlaybook) setTab("playbook");
    } else if (action.type === "new-play") {
      startNewPlayImmediate();
    } else if (action.type === "duplicate-play") {
      duplicatePlayImmediate(action.play);
    }
  };

  const executePendingNavigation = () => {
    if (!pendingNav) return;
    const action = pendingNav;
    setPendingNav(null);
    if (action.type === "select-play") {
      selectPlayIntoEditor(action.play, { bumpNonce: true });
      if (action.switchToPlaybook) setTab("playbook");
    } else if (action.type === "new-play") {
      startNewPlayImmediate();
    } else if (action.type === "duplicate-play") {
      duplicatePlayImmediate(action.play);
    }
  };

  function handleDiscardChanges() {
    applyDraftSnapshot(baselineSnapshot, {
      playId: selectedPlayId,
      creatingNew: isCreatingNew,
      bumpNonce: true,
    });
    setStatusMsg("Änderungen wurden zurückgesetzt.");
  }

  async function handleSavePlay() {
    if (!activeTeam) return;
    const trimmedTitle = draftTitle.trim();
    if (trimmedTitle.length < 2) {
      setErrorMsg(
        "Bitte gib dem Spielzug zuerst einen Namen (mindestens 2 Zeichen)."
      );
      setStatusMsg(null);
      return;
    }

    setSaving(true);
    setStatusMsg(null);
    setErrorMsg(null);
    try {
      const creating = isCreatingNew || !selectedPlayId;
      const url = creating
        ? `/api/v1/teams/${encodeURIComponent(activeTeam.teamId)}/tactics`
        : `/api/v1/teams/${encodeURIComponent(activeTeam.teamId)}/tactics/${encodeURIComponent(selectedPlayId)}`;

      const res = await fetch(url, {
        method: creating ? "POST" : "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: trimmedTitle,
          description: draftDesc.trim() || null,
          category: draftCategory,
          courtMode: draftCourtMode,
          boardData: draftBoard,
          isSharedWithTeam: draftShared,
        }),
      });

      if (!res.ok) {
        let serverMessage =
          "Speichern hat leider nicht geklappt. Bitte prüfe deine Angaben und versuche es erneut.";
        try {
          const errJson = (await res.json()) as {
            error?: string;
            message?: string;
          };
          if (typeof errJson.error === "string" && errJson.error.trim()) {
            serverMessage = errJson.error;
          } else if (
            typeof errJson.message === "string" &&
            errJson.message.trim()
          ) {
            serverMessage = errJson.message;
          }
        } catch {
          // Fallback-Fehlermeldung behalten
        }
        setErrorMsg(serverMessage);
        return;
      }

      const { play } = (await res.json()) as { play: TacticPlayDTO };
      await loadPlays();
      selectPlayIntoEditor(play, { bumpNonce: false });
      setStatusMsg("Spielzug im Playbook gespeichert.");
    } catch {
      setErrorMsg(
        "Keine Verbindung zum Server. Bitte prüfe dein Internet und versuche es erneut."
      );
    } finally {
      setSaving(false);
    }
  }

  async function confirmDeletePlay() {
    if (!activeTeam || !deletePlayTarget) return;
    const res = await fetch(
      `/api/v1/teams/${encodeURIComponent(activeTeam.teamId)}/tactics/${encodeURIComponent(deletePlayTarget.id)}`,
      { method: "DELETE" }
    );
    if (res.ok) {
      const next = await loadPlays();
      if (next.length > 0) {
        selectPlayIntoEditor(next[0], { bumpNonce: true });
      } else {
        startNewPlayImmediate();
      }
      setStatusMsg(`Spielzug „${deletePlayTarget.title}“ gelöscht.`);
    } else {
      setErrorMsg("Spielzug konnte nicht gelöscht werden.");
    }
  }

  function handleJumpToPlay(playId: string) {
    const found = plays.find((p) => p.id === playId);
    if (found) {
      runOrConfirmNavigation({
        type: "select-play",
        play: found,
        switchToPlaybook: true,
      });
    }
  }

  if (!activeTeam || !me) return null;

  const saveIsPrimary = isCoachingStaff && (hasUnsavedChanges || isCreatingNew);

  return (
    <div className="space-y-5">
      {/* Kompakter, rollenadaptiver Header */}
      <PageHeader
        title={isTeamStaff ? "Taktik" : "Playbook"}
        subtitle={
          isTeamStaff
            ? `${activeTeam.teamName} · Spielzüge & Gegner-Scouting`
            : `Freigegebene Spielzüge · ${activeTeam.teamName}`
        }
        actions={
          isCoachingStaff && tab === "playbook" ? (
            <>
              <Button
                type="button"
                variant="outline"
                onClick={() => setCatalogOpen(true)}
              >
                <Sparkles className="h-4 w-4 text-primary" />
                Vorlagen-Katalog
              </Button>
              <Button
                variant={saveIsPrimary ? "outline" : "default"}
                onClick={() => runOrConfirmNavigation({ type: "new-play" })}
              >
                <Plus className="h-4 w-4" />
                Neuer Spielzug
              </Button>
            </>
          ) : undefined
        }
      />

      {/* Ruhige Segmented Tabs – sauber fokussiert auf Playbook & Scouting */}
      <Tabs value={tab} onValueChange={(v) => setTab(v as ActiveTab)}>
        <TabsList>
          <TabsTrigger value="playbook">
            <Waypoints className="h-4 w-4" />
            Playbook ({plays.length})
          </TabsTrigger>
          <TabsTrigger value="scouting">
            <Shield className="h-4 w-4" />
            {isTeamStaff ? "Scouting" : "Matchplan"}
          </TabsTrigger>
        </TabsList>
      </Tabs>

      {/* TAB 1: INTERAKTIVES TAKTIKBOARD & PLAYBOOK */}
      {tab === "playbook" && (
        <>
          {!loading && plays.length === 0 && !isCoachingStaff ? (
            <EmptyState
              icon={<Waypoints className="h-5 w-5" />}
              title="Noch keine freigegebenen Spielzüge"
              description="Sobald deine Trainer Spielzüge im Playbook freigeben, kannst du sie hier animiert ansehen."
            />
          ) : (
            <div className="grid gap-5 lg:grid-cols-12">
              {/* Mobile-Switcher (< lg), damit das Spielfeld am Smartphone direkt oben sichtbar ist */}
              {plays.length > 0 && (
                <div className="lg:hidden">
                  <button
                    type="button"
                    onClick={() => setMobileListOpen((open) => !open)}
                    className="flex w-full min-h-11 items-center justify-between gap-2 rounded-xl border border-border bg-card px-3.5 py-2.5 text-left text-sm font-semibold shadow-xs cursor-pointer"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <List className="h-4 w-4 shrink-0 text-primary" />
                      <span className="truncate">
                        {isCreatingNew
                          ? `Entwurf: ${draftTitle}`
                          : draftTitle}
                      </span>
                    </span>
                    <span className="flex items-center gap-1 shrink-0 text-xs text-muted-foreground">
                      Spielzüge ({plays.length})
                      {mobileListOpen ? (
                        <ChevronUp className="h-4 w-4" />
                      ) : (
                        <ChevronDown className="h-4 w-4" />
                      )}
                    </span>
                  </button>
                </div>
              )}

              {/* Playbook-Liste (links auf Desktop immer sichtbar, auf Mobile klappbar) */}
              <div
                className={cn(
                  "lg:col-span-4 min-w-0 space-y-3",
                  mobileListOpen ? "block" : "hidden lg:block"
                )}
              >
                <SelectNative
                  aria-label="Kategorie filtern"
                  value={categoryFilter}
                  onChange={(e) =>
                    setCategoryFilter(e.target.value as "ALL" | TacticCategory)
                  }
                  className="h-9 text-xs"
                >
                  <option value="ALL">Alle Kategorien ({plays.length})</option>
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {TACTIC_CATEGORY_LABELS[c]}
                    </option>
                  ))}
                </SelectNative>

                {loading ? (
                  <CardListSkeleton count={3} />
                ) : filteredPlays.length === 0 ? (
                  <EmptyState
                    title="Keine Spielzüge"
                    description="In dieser Kategorie sind aktuell keine Spielzüge vorhanden."
                  />
                ) : (
                  <div className="space-y-2">
                    {filteredPlays.map((play) => {
                      const active =
                        !isCreatingNew && selectedPlayId === play.id;
                      return (
                        <Card
                          key={play.id}
                          interactive
                          data-testid={`tactic-card-${play.id}`}
                          className={cn(
                            "p-3.5 space-y-1.5",
                            active && "border-primary bg-primary/5"
                          )}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <h2 className="font-bold text-sm leading-snug">
                              <button
                                type="button"
                                aria-pressed={active}
                                onClick={() =>
                                  runOrConfirmNavigation({
                                    type: "select-play",
                                    play,
                                  })
                                }
                                className={cn(
                                  CARD_OVERLAY_TRIGGER_CLASS,
                                  "transition-colors group-hover:text-primary"
                                )}
                              >
                                {play.title}
                              </button>
                            </h2>
                            {isCoachingStaff && (
                              <div className={CARD_ACTION_LAYER_CLASS}>
                                <DropdownMenu>
                                  <DropdownMenuTrigger asChild>
                                    <button
                                      type="button"
                                      aria-label={`Aktionen für ${play.title}`}
                                      className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer"
                                    >
                                      <MoreHorizontal className="h-4 w-4" />
                                    </button>
                                  </DropdownMenuTrigger>
                                  <DropdownMenuContent align="end">
                                    <DropdownMenuItem
                                      onSelect={() =>
                                        runOrConfirmNavigation({
                                          type: "duplicate-play",
                                          play,
                                        })
                                      }
                                    >
                                      <Copy className="h-4 w-4" />
                                      Als Kopie duplizieren
                                    </DropdownMenuItem>
                                    <DropdownMenuSeparator />
                                    <DropdownMenuItem
                                      destructive
                                      onSelect={() => setDeletePlayTarget(play)}
                                    >
                                      <Trash2 className="h-4 w-4" />
                                      Spielzug löschen
                                    </DropdownMenuItem>
                                  </DropdownMenuContent>
                                </DropdownMenu>
                              </div>
                            )}
                          </div>

                          {/* Max. 2 Badges + ruhige Metazeile */}
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Badge variant="secondary">
                              {TACTIC_CATEGORY_LABELS[play.category]}
                            </Badge>
                            {isCoachingStaff && !play.isSharedWithTeam && (
                              <Badge
                                variant="outline"
                                className="text-[11px] gap-0.5"
                              >
                                <Lock className="h-2.5 w-2.5" />
                                Entwurf
                              </Badge>
                            )}
                            <span className="text-[11px] text-muted-foreground">
                              {play.boardData.keyframes.length}{" "}
                              {play.boardData.keyframes.length === 1
                                ? "Schritt"
                                : "Schritte"}
                            </span>
                          </div>
                          {play.description && (
                            <p className="text-xs text-muted-foreground line-clamp-2">
                              {play.description}
                            </p>
                          )}
                        </Card>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Interaktives Taktikboard (rechts) */}
              <div className="lg:col-span-8 min-w-0 space-y-4">
                <Card>
                  <CardHeader className="pb-3">
                    {isCoachingStaff ? (
                      <div className="space-y-3">
                        <div className="grid gap-3 sm:grid-cols-3">
                          <div className="space-y-1 sm:col-span-2">
                            <Label htmlFor="tp-play-title" className="text-xs">
                              Spielzug-Name
                            </Label>
                            <Input
                              id="tp-play-title"
                              value={draftTitle}
                              onChange={(e) => {
                                setDraftTitle(e.target.value);
                                if (errorMsg) setErrorMsg(null);
                              }}
                              placeholder="z. B. Kreuzung Mitte-Links"
                              className="h-9 text-sm font-semibold"
                            />
                          </div>
                          <div className="space-y-1">
                            <Label htmlFor="tp-play-cat" className="text-xs">
                              Kategorie
                            </Label>
                            <SelectNative
                              id="tp-play-cat"
                              value={draftCategory}
                              onChange={(e) =>
                                setDraftCategory(
                                  e.target.value as TacticCategory
                                )
                              }
                              className="h-9 text-xs"
                            >
                              {CATEGORIES.map((c) => (
                                <option key={c} value={c}>
                                  {TACTIC_CATEGORY_LABELS[c]}
                                </option>
                              ))}
                            </SelectNative>
                          </div>
                        </div>

                        {showDescField && (
                          <div className="space-y-1">
                            <Label htmlFor="tp-play-desc" className="text-xs">
                              Kurzbeschreibung (optional)
                            </Label>
                            <Input
                              id="tp-play-desc"
                              value={draftDesc}
                              onChange={(e) => setDraftDesc(e.target.value)}
                              placeholder="Wann spielen wir das? Worauf muss die Mannschaft achten?"
                              className="h-9 text-xs"
                            />
                          </div>
                        )}

                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-3">
                            <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
                              <input
                                type="checkbox"
                                checked={draftShared}
                                onChange={(e) =>
                                  setDraftShared(e.target.checked)
                                }
                                className="h-4 w-4 accent-primary"
                              />
                              <Share2 className="h-3.5 w-3.5 text-primary" />
                              <span>Für die Mannschaft freigeben</span>
                            </label>

                            {hasUnsavedChanges && (
                              <Badge
                                variant="outline"
                                className="border-amber-500/50 bg-amber-500/10 text-amber-700 dark:text-amber-300 text-[11px]"
                              >
                                Ungespeichert
                              </Badge>
                            )}
                          </div>

                          <div className="flex items-center gap-1.5">
                            {hasUnsavedChanges && !isCreatingNew && (
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                onClick={handleDiscardChanges}
                                disabled={saving}
                              >
                                <RotateCcw className="h-3.5 w-3.5" />
                                Verwerfen
                              </Button>
                            )}

                            <Button
                              type="button"
                              size="sm"
                              variant={saveIsPrimary ? "default" : "outline"}
                              onClick={handleSavePlay}
                              disabled={saving}
                              data-testid="tactic-save-button"
                            >
                              {saving ? (
                                <Loader2 className="h-4 w-4 animate-spin" />
                              ) : (
                                <Save className="h-4 w-4" />
                              )}
                              {isCreatingNew
                                ? "Im Playbook speichern"
                                : "Speichern"}
                            </Button>

                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="ghost"
                                  className="px-2"
                                  aria-label="Weitere Spielzug-Aktionen"
                                >
                                  <MoreHorizontal className="h-4 w-4" />
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end">
                                <DropdownMenuItem
                                  onSelect={() => setShowDescField((s) => !s)}
                                >
                                  <FileText className="h-4 w-4" />
                                  {showDescField
                                    ? "Beschreibung ausblenden"
                                    : "Beschreibung bearbeiten"}
                                </DropdownMenuItem>
                                {activePlayRecord && (
                                  <DropdownMenuItem
                                    onSelect={() =>
                                      runOrConfirmNavigation({
                                        type: "duplicate-play",
                                        play: activePlayRecord,
                                      })
                                    }
                                  >
                                    <Copy className="h-4 w-4" />
                                    Spielzug duplizieren
                                  </DropdownMenuItem>
                                )}
                                {hasUnsavedChanges && !isCreatingNew && (
                                  <DropdownMenuItem
                                    onSelect={handleDiscardChanges}
                                  >
                                    <RotateCcw className="h-4 w-4" />
                                    Änderungen verwerfen
                                  </DropdownMenuItem>
                                )}
                                {activePlayRecord && (
                                  <>
                                    <DropdownMenuSeparator />
                                    <DropdownMenuItem
                                      destructive
                                      onSelect={() =>
                                        setDeletePlayTarget(activePlayRecord)
                                      }
                                    >
                                      <Trash2 className="h-4 w-4" />
                                      Spielzug löschen
                                    </DropdownMenuItem>
                                  </>
                                )}
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </div>
                        </div>

                        {errorMsg && (
                          <p
                            role="alert"
                            className="flex items-center gap-1.5 text-xs font-medium text-destructive"
                          >
                            <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                            {errorMsg}
                          </p>
                        )}

                        {statusMsg && !errorMsg && (
                          <p className="flex items-center gap-1.5 text-xs text-emerald-600 dark:text-emerald-400">
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                            {statusMsg}
                          </p>
                        )}
                      </div>
                    ) : (
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5 mb-1">
                          <Badge variant="secondary">
                            {TACTIC_CATEGORY_LABELS[draftCategory]}
                          </Badge>
                          <Badge variant="outline">
                            {COURT_MODE_LABELS[draftCourtMode]}
                          </Badge>
                        </div>
                        <CardTitle>{draftTitle}</CardTitle>
                        {draftDesc && (
                          <CardDescription className="mt-1">
                            {draftDesc}
                          </CardDescription>
                        )}
                      </div>
                    )}
                  </CardHeader>
                  <CardContent>
                    <HandballCourtBoard
                      key={`${selectedPlayId ?? "new-play"}-${editorResetNonce}`}
                      courtMode={draftCourtMode}
                      boardData={draftBoard}
                      editable={isCoachingStaff}
                      onChange={({ courtMode, boardData }) => {
                        setDraftCourtMode(courtMode);
                        setDraftBoard(boardData);
                        if (statusMsg) setStatusMsg(null);
                      }}
                    />
                  </CardContent>
                </Card>
              </div>
            </div>
          )}
        </>
      )}

      {/* TAB 2: GEGNER-SCOUTING & MATCHPLAN */}
      {tab === "scouting" && (
        <ScoutingPanel
          teamId={activeTeam.teamId}
          isStaff={isCoachingStaff}
          plays={plays}
          onOpenTacticPlay={handleJumpToPlay}
          initialOpponentHint={
            opponentNameFromUrl
              ? {
                  name: opponentNameFromUrl,
                  leagueName: leagueNameFromUrl,
                  externalUrl: externalUrlFromUrl,
                }
              : null
          }
        />
      )}

      {/* Bestätigung: Spielzug löschen */}
      <ConfirmDialog
        open={deletePlayTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDeletePlayTarget(null);
        }}
        title="Spielzug löschen?"
        description={
          deletePlayTarget
            ? `Spielzug „${deletePlayTarget.title}“ wirklich aus dem Playbook löschen?`
            : undefined
        }
        confirmLabel="Spielzug löschen"
        onConfirm={confirmDeletePlay}
      />

      {/* Bestätigung: Ungespeicherte Änderungen verwerfen */}
      <ConfirmDialog
        open={pendingNav !== null}
        onOpenChange={(open) => {
          if (!open) setPendingNav(null);
        }}
        title="Ungespeicherte Änderungen?"
        description={`Du hast Änderungen an „${draftTitle || "diesem Spielzug"}“ noch nicht gespeichert. Wenn du jetzt wechselst, gehen diese Änderungen verloren.`}
        confirmLabel="Änderungen verwerfen"
        cancelLabel="Weiter bearbeiten"
        onConfirm={executePendingNavigation}
      />
      {/* Kuratierter Playbook Vorlagen-Katalog (12 Standard-Spielzüge & Abwehrsysteme) */}
      {isCoachingStaff && (
        <TacticCatalogDialog
          open={catalogOpen}
          onOpenChange={setCatalogOpen}
          teamId={activeTeam.teamId}
          existingPlays={plays}
          onAdopted={(adoptedPlay, alreadyExisted) => {
            void loadPlays().then(() => {
              selectPlayIntoEditor(adoptedPlay, { bumpNonce: true });
              setStatusMsg(
                alreadyExisted
                  ? `„${adoptedPlay.title}“ war bereits im Playbook und wurde geöffnet.`
                  : `Vorlage „${adoptedPlay.title}“ ins Playbook übernommen.`
              );
            });
          }}
        />
      )}
    </div>
  );
}

export default function TaktikPage() {
  return (
    <Suspense fallback={null}>
      <TaktikPageContent />
    </Suspense>
  );
}
