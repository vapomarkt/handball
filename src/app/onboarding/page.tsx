"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  Loader2,
  Plus,
  RefreshCw,
  Shield,
  Sparkles,
  Ticket,
  Trophy,
  Users,
} from "lucide-react";
import { PasskeySetupCard } from "@/components/auth/passkey-setup-card";
import { BrandLogo } from "@/components/branding/logo";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import {
  HvnbTeamPicker,
  SelectedHvnbTeam,
} from "@/components/leagues/hvnb-team-picker";
import { LeagueSelector } from "@/components/leagues/league-selector";
import { isDirectoryLinkingSupported } from "@/domain/data/federation-registry";
import { CreateTeamDialog } from "@/components/team/create-team-dialog";
import { NuligaRosterImportDialog } from "@/components/team/nuliga-roster-import-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SelectNative } from "@/components/ui/select-native";
import {
  defaultUsesResinForAgeGroup,
  GERMAN_AGE_GROUPS,
  getAgeGroupPrefix,
  suggestTeamName,
} from "@/domain/data/german-leagues";
import { TeamGender } from "@/domain/schemas/handball";
import { LeagueAgeGroup, LeagueDTO } from "@/domain/schemas/league-catalog";
import type {
  NuligaRosterImportResultDTO,
  NuligaRosterPreviewResponseDTO,
} from "@/domain/schemas/member";
import { SeasonCatalogDTO } from "@/domain/schemas/season-catalog";
import { normalizeInviteLookup } from "@/domain/services/invite-service";
import { useSession } from "@/infrastructure/auth/auth-client";
import { trackMatomoEvent } from "@/lib/analytics/matomo-client";
import { cn } from "@/lib/utils";

type WizardStep = 1 | 2 | 3;

const WIZARD_STEPS: Array<{
  step: WizardStep;
  label: string;
  shortLabel: string;
  icon: typeof Building2;
}> = [
  { step: 1, label: "Verein & Profil", shortLabel: "Verein", icon: Building2 },
  { step: 2, label: "Mannschaft", shortLabel: "Team", icon: Users },
  { step: 3, label: "Liga wählen", shortLabel: "Liga", icon: Trophy },
];

const GENDER_LABELS: Record<TeamGender, { adult: string; youth: string }> = {
  MALE: { adult: "Herren", youth: "Männlich" },
  FEMALE: { adult: "Damen", youth: "Weiblich" },
  MIXED: { adult: "Gemischt", youth: "Gemischt" },
};

function getQuickTeamNameSuggestions(
  ageGroup: LeagueAgeGroup,
  gender: TeamGender
): string[] {
  const base = suggestTeamName(ageGroup, gender);
  if (ageGroup === "ADULT") {
    const prefix = gender === "FEMALE" ? "Damen" : "Herren";
    return [`${prefix} 1`, `${prefix} 2`, `${prefix} 3`];
  }
  if (ageGroup === "YOUTH_F_MINI") {
    return ["Minis", "Minis 1", "F-Jugend"];
  }
  if (ageGroup === "SENIOR") {
    return [base, `${base} 2`, "Ü32-Team"];
  }
  const shortPrefix = base.replace("-Jugend", "");
  return [base, `${shortPrefix}1-Jugend`, `${shortPrefix}2-Jugend`];
}

export default function OnboardingPage() {
  const router = useRouter();
  const { data: session } = useSession();

  const [step, setStep] = useState<WizardStep>(1);
  const [showInviteBox, setShowInviteBox] = useState(false);
  const [completedSetup, setCompletedSetup] = useState<{
    clubId: string;
    clubName: string;
    clubLogoUrl: string | null;
    teamId: string;
    teamName: string;
    seasonName: string;
    hasLeagueLink: boolean;
  } | null>(null);
  const [rosterPreviewLoading, setRosterPreviewLoading] = useState(false);
  const [rosterPreview, setRosterPreview] =
    useState<NuligaRosterPreviewResponseDTO | null>(null);
  const [rosterImportOpen, setRosterImportOpen] = useState(false);
  const [rosterImportResult, setRosterImportResult] =
    useState<NuligaRosterImportResultDTO | null>(null);
  const [createTeamOpen, setCreateTeamOpen] = useState(false);
  const [extraTeamsCreated, setExtraTeamsCreated] = useState<string[]>([]);

  // Schritt 1: Verein & Profil
  const [clubName, setClubName] = useState("");
  const [city, setCity] = useState("");
  const [seasons, setSeasons] = useState<SeasonCatalogDTO[]>([]);
  const [seasonsLoading, setSeasonsLoading] = useState(true);
  const [seasonsError, setSeasonsError] = useState<string | null>(null);
  const [selectedSeasonId, setSelectedSeasonId] = useState("");
  const [creatorFirstNameOverride, setCreatorFirstNameOverride] = useState<
    string | null
  >(null);
  const [creatorLastNameOverride, setCreatorLastNameOverride] = useState<
    string | null
  >(null);
  const [creatorRoleSelection, setCreatorRoleSelection] = useState<
    "COACH_AND_ADMIN" | "CLUB_ADMIN" | "COACH"
  >("COACH_AND_ADMIN");

  const sessionNameParts = (session?.user?.name?.trim() ?? "")
    .split(/\s+/)
    .filter(Boolean);
  const creatorFirstName =
    creatorFirstNameOverride ?? sessionNameParts[0] ?? "";
  const creatorLastName =
    creatorLastNameOverride ??
    (sessionNameParts.length > 1 ? sessionNameParts.slice(1).join(" ") : "");
  const setCreatorFirstName = (val: string) => setCreatorFirstNameOverride(val);
  const setCreatorLastName = (val: string) => setCreatorLastNameOverride(val);

  // Schritt 2: Mannschaft & Altersklasse
  const [ageGroup, setAgeGroup] = useState<LeagueAgeGroup>("ADULT");
  const [gender, setGender] = useState<TeamGender>("MALE");
  const [teamName, setTeamName] = useState("Herren 1");
  const [teamNameTouched, setTeamNameTouched] = useState(false);
  const [usesResin, setUsesResin] = useState<boolean>(() =>
    defaultUsesResinForAgeGroup("ADULT")
  );
  const [usesResinTouched, setUsesResinTouched] = useState(false);

  // Schritt 3: Liga aus Katalog + direkte HVNB-Mannschaftszuordnung
  const [selectedLeague, setSelectedLeague] = useState<LeagueDTO | null>(null);
  const [selectedHvnbTeam, setSelectedHvnbTeam] =
    useState<SelectedHvnbTeam | null>(null);
  const [didClearAutoMatch, setDidClearAutoMatch] = useState(false);
  const [autoImportSchedule, setAutoImportSchedule] = useState(true);
  const [seedGroupOpponents, setSeedGroupOpponents] = useState(true);

  // Einladungscode
  const [inviteCode, setInviteCode] = useState("");

  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const loadSeasons = useCallback(async () => {
    setSeasonsLoading(true);
    setSeasonsError(null);
    try {
      const res = await fetch("/api/v1/seasons", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) {
        setSeasonsError(
          data?.error?.message || "Saisons konnten nicht geladen werden."
        );
        return;
      }
      const list: SeasonCatalogDTO[] = data.seasons ?? [];
      setSeasons(list);
      setSelectedSeasonId((prev) => {
        if (prev && list.some((s) => s.id === prev)) return prev;
        const preferred = list.find((s) => s.isDefault) ?? list[0];
        return preferred ? preferred.id : "";
      });
    } catch {
      setSeasonsError("Netzwerkfehler beim Laden der Saisons.");
    } finally {
      setSeasonsLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/v1/seasons", { cache: "no-store" })
      .then(async (res) => {
        const data = await res.json();
        if (!active) return;
        if (!res.ok) {
          setSeasonsError(
            data?.error?.message || "Saisons konnten nicht geladen werden."
          );
          return;
        }
        const list: SeasonCatalogDTO[] = data.seasons ?? [];
        setSeasons(list);
        setSelectedSeasonId((prev) => {
          if (prev && list.some((s) => s.id === prev)) return prev;
          const preferred = list.find((s) => s.isDefault) ?? list[0];
          return preferred ? preferred.id : "";
        });
      })
      .catch(() => {
        if (active) {
          setSeasonsError("Netzwerkfehler beim Laden der Saisons.");
        }
      })
      .finally(() => {
        if (active) setSeasonsLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const selectedSeason = useMemo(
    () => seasons.find((s) => s.id === selectedSeasonId) ?? null,
    [seasons, selectedSeasonId]
  );

  const activeAgeGroupMeta = useMemo(
    () => GERMAN_AGE_GROUPS.find((g) => g.value === ageGroup) ?? GERMAN_AGE_GROUPS[0],
    [ageGroup]
  );

  const adultAgeGroups = useMemo(
    () => GERMAN_AGE_GROUPS.filter((g) => g.section === "Erwachsene"),
    []
  );
  const youthAgeGroups = useMemo(
    () => GERMAN_AGE_GROUPS.filter((g) => g.section === "Jugend"),
    []
  );

  const quickSuggestions = useMemo(
    () => getQuickTeamNameSuggestions(ageGroup, gender),
    [ageGroup, gender]
  );

  function handleSelectAgeGroup(nextAgeGroup: LeagueAgeGroup) {
    const meta =
      GERMAN_AGE_GROUPS.find((g) => g.value === nextAgeGroup) ??
      GERMAN_AGE_GROUPS[0];
    const nextGender = meta.allowedGenders.includes(gender)
      ? gender
      : meta.defaultGender;

    setAgeGroup(nextAgeGroup);
    setGender(nextGender);
    setSelectedLeague(null);
    setSelectedHvnbTeam(null);
    setError(null);

    if (!teamNameTouched) {
      setTeamName(suggestTeamName(nextAgeGroup, nextGender));
    }
    if (!usesResinTouched) {
      setUsesResin(defaultUsesResinForAgeGroup(nextAgeGroup));
    }
  }

  function handleSelectGender(nextGender: TeamGender) {
    setGender(nextGender);
    setSelectedLeague(null);
    setSelectedHvnbTeam(null);
    setError(null);

    if (!teamNameTouched) {
      setTeamName(suggestTeamName(ageGroup, nextGender));
    }
  }

  function validateStep1(): boolean {
    if (clubName.trim().length < 2) {
      setError("Bitte gib deinen Vereinsnamen ein (mind. 2 Zeichen).");
      return false;
    }
    if (!selectedSeason) {
      setError("Bitte wähle eine Saison aus der Liste aus.");
      return false;
    }
    if (!creatorFirstName.trim() || !creatorLastName.trim()) {
      setError("Bitte gib deinen Vor- und Nachnamen an.");
      return false;
    }
    setError(null);
    return true;
  }

  function validateStep2(): boolean {
    if (teamName.trim().length < 2) {
      setError("Bitte gib einen Mannschaftsnamen ein (mind. 2 Zeichen).");
      return false;
    }
    setError(null);
    return true;
  }

  function handleNextStep() {
    if (step === 1) {
      if (validateStep1()) setStep(2);
    } else if (step === 2) {
      if (validateStep2()) setStep(3);
    }
  }

  function handleStepJump(target: WizardStep) {
    if (target < step) {
      setError(null);
      setStep(target);
      return;
    }
    if (target === 2 && validateStep1()) {
      setStep(2);
    } else if (target === 3 && validateStep1() && validateStep2()) {
      setStep(3);
    }
  }

  async function handleCreateClubTeam(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedSeason) {
      setError("Bitte wähle eine Saison aus der Liste aus.");
      return;
    }
    if (!selectedLeague && !selectedHvnbTeam) {
      setError("Bitte wähle eine Liga oder deine HVNB-Mannschaft aus.");
      return;
    }

    setError(null);
    setSubmitting(true);

    try {
      const resolvedLeagueId =
        selectedLeague?.id ?? selectedHvnbTeam?.group.leagueId ?? undefined;
      const res = await fetch("/api/v1/onboarding", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clubName: clubName.trim(),
          city: city.trim() || undefined,
          seasonId: selectedSeason.id,
          seasonName: selectedSeason.name,
          teamName: teamName.trim(),
          category: activeAgeGroupMeta.defaultCategory,
          ageGroup,
          gender,
          usesResin,
          leagueId: resolvedLeagueId,
          leagueGroupTeamId: selectedHvnbTeam?.team.id ?? undefined,
          additionalLeagueGroupTeamIds:
            selectedHvnbTeam?.additionalLeagueGroupTeamIds,
          autoCompetitionSync: true,
          autoImportSchedule,
          seedGroupOpponents,
          creatorFirstName: creatorFirstName.trim(),
          creatorLastName: creatorLastName.trim(),
          creatorRole:
            creatorRoleSelection === "CLUB_ADMIN" ? "CLUB_ADMIN" : "COACH",
          creatorIsClubAdmin:
            creatorRoleSelection === "COACH_AND_ADMIN" ||
            creatorRoleSelection === "CLUB_ADMIN",
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data?.error?.message || "Onboarding fehlgeschlagen.");
        return;
      }

      if (data.team?.id && typeof window !== "undefined") {
        localStorage.setItem("throwoff_active_team_id", data.team.id);
      }

      await fetch("/api/v1/me/onboarding-state", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ markOnboardingComplete: true }),
      }).catch(() => {});

      const createdTeamId: string = data.team?.id ?? "";
      const createdClubId: string = data.club?.id ?? "";
      const createdClubLogoUrl: string | null = data.club?.logoUrl ?? null;
      const hasLeagueLink = Boolean(
        selectedHvnbTeam || data.leagueLink?.leagueGroupTeamId
      );

      trackMatomoEvent({
        category: "Onboarding",
        action: "setup_completed",
        name: hasLeagueLink ? "with_league" : "without_league",
      });

      setRosterPreview(null);
      setRosterImportResult(null);
      setRosterPreviewLoading(hasLeagueLink && Boolean(createdTeamId));
      setCompletedSetup({
        clubId: createdClubId,
        clubName: clubName.trim(),
        clubLogoUrl: createdClubLogoUrl,
        teamId: createdTeamId,
        teamName: teamName.trim(),
        seasonName: selectedSeason.name,
        hasLeagueLink,
      });
    } catch {
      setError("Netzwerkfehler beim Anlegen.");
    } finally {
      setSubmitting(false);
    }
  }

  useEffect(() => {
    if (!completedSetup || !completedSetup.hasLeagueLink || !completedSetup.teamId) {
      return;
    }
    let active = true;
    fetch(
      `/api/v1/teams/${encodeURIComponent(completedSetup.teamId)}/members/nuliga-preview`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      }
    )
      .then(async (res) => {
        if (!active || !res.ok) return;
        const body = (await res.json()) as NuligaRosterPreviewResponseDTO;
        if (active) setRosterPreview(body);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setRosterPreviewLoading(false);
      });

    return () => {
      active = false;
    };
  }, [completedSetup]);

  function handleJoinInvite(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = normalizeInviteLookup(inviteCode);
    if (!cleaned) return;
    router.push(`/invite/${encodeURIComponent(cleaned)}`);
  }

  if (completedSetup) {
    const foundPlayers = rosterPreview?.players.length ?? 0;
    const foundOfficials = rosterPreview?.officials.length ?? 0;
    const hasPreviewCandidates = foundPlayers > 0 || foundOfficials > 0;

    return (
      <div className="min-h-screen flex flex-col bg-background px-4 py-8">
        <div className="mx-auto flex w-full max-w-lg items-center justify-between pb-6">
          <Link href="/">
            <BrandLogo size="md" />
          </Link>
          <ThemeToggle />
        </div>

        <div className="mx-auto w-full max-w-lg space-y-5">
          <Card>
            <CardHeader>
              <div className="flex items-center gap-3">
                {completedSetup.clubLogoUrl && (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={completedSetup.clubLogoUrl}
                    alt={`Vereinslogo ${completedSetup.clubName}`}
                    className="h-12 w-12 shrink-0 rounded-full object-contain bg-white p-1 border border-border shadow-xs"
                  />
                )}
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 text-xs font-semibold">
                    <CheckCircle2 className="h-4 w-4" />
                    Einrichtung abgeschlossen
                  </div>
                  <CardTitle className="mt-0.5">
                    {completedSetup.teamName} ({completedSetup.clubName}) ist
                    bereit!
                  </CardTitle>
                </div>
              </div>
              <CardDescription>
                Du kannst jetzt direkt deinen Kader aus Spielberichten
                übernehmen, dein Team einladen oder weitere Mannschaften anlegen.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* Kader-Import aus nuLiga-Spielberichten */}
              {completedSetup.teamId &&
                (rosterImportResult ? (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 text-sm text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200 flex items-start gap-2.5">
                    <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-semibold">
                        {rosterImportResult.createdCount}{" "}
                        {rosterImportResult.createdCount === 1
                          ? "Person"
                          : "Personen"}{" "}
                        in den Kader übernommen!
                      </p>
                      <p className="text-xs opacity-90 mt-0.5">
                        Teile jetzt einfach deinen Team-Link auf der Kader-Seite
                        – beitretende Spieler werden automatisch mit ihrem
                        Profil verknüpft.
                      </p>
                    </div>
                  </div>
                ) : rosterPreviewLoading ? (
                  <div className="rounded-xl border border-border bg-muted/30 p-3.5 flex items-center gap-2.5 text-xs text-muted-foreground">
                    <Loader2 className="h-4 w-4 animate-spin text-primary shrink-0" />
                    <span>
                      Suche Spieler &amp; Offizielle in den letzten
                      nuLiga-Spielberichten…
                    </span>
                  </div>
                ) : hasPreviewCandidates ? (
                  <div className="rounded-xl border border-primary/35 bg-primary/5 p-4 space-y-3">
                    <div className="flex items-start gap-2.5">
                      <Sparkles className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                      <div className="space-y-0.5">
                        <p className="text-sm font-bold text-foreground">
                          {foundPlayers} Spieler
                          {foundOfficials > 0
                            ? ` & ${foundOfficials} Offizielle`
                            : ""}{" "}
                          aus Spielberichten gefunden
                        </p>
                        <p className="text-xs text-muted-foreground">
                          Übernehme deinen Kader inkl. Trikotnummern mit einem
                          Klick statt alle Spieler einzeln abzutippen.
                        </p>
                      </div>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => setRosterImportOpen(true)}
                      className="w-full sm:w-auto"
                    >
                      <Download className="h-4 w-4" />
                      Kader aus Spielberichten übernehmen
                    </Button>
                  </div>
                ) : (
                  <div className="rounded-xl border border-border bg-muted/20 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <div className="text-xs text-muted-foreground">
                      <p className="font-semibold text-foreground">
                        Kader schnell aus Spielberichten füllen
                      </p>
                      <p className="mt-0.5">
                        {rosterPreview?.warning ??
                          "Du hast eine nuLiga-Mannschaftsseite (z. B. anderer Verband oder Vorsaison)? Übernehme Spieler & Offizielle direkt per Link."}
                      </p>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="shrink-0"
                      onClick={() => setRosterImportOpen(true)}
                    >
                      <Download className="h-3.5 w-3.5" />
                      Aus nuLiga laden
                    </Button>
                  </div>
                ))}

              {extraTeamsCreated.length > 0 && (
                <div className="rounded-lg border border-border bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
                  Weitere angelegte Mannschaften:{" "}
                  <strong className="text-foreground">
                    {extraTeamsCreated.join(", ")}
                  </strong>
                </div>
              )}

              <PasskeySetupCard compact />

              <div className="grid gap-2.5 sm:grid-cols-2 pt-1">
                <Button asChild className="w-full">
                  <Link href="/team">
                    <Users className="h-4 w-4" />
                    Team einladen
                  </Link>
                </Button>
                <Button variant="outline" asChild className="w-full">
                  <Link href="/dashboard">
                    Zur Übersicht
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </Button>
              </div>

              {completedSetup.clubId && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="w-full text-muted-foreground hover:text-foreground"
                  onClick={() => setCreateTeamOpen(true)}
                >
                  <Plus className="h-4 w-4" />
                  Weitere Mannschaft im Verein anlegen
                </Button>
              )}
            </CardContent>
          </Card>
        </div>

        {completedSetup.teamId && (
          <NuligaRosterImportDialog
            open={rosterImportOpen}
            onOpenChange={setRosterImportOpen}
            teamId={completedSetup.teamId}
            teamName={completedSetup.teamName}
            initialPreview={rosterPreview}
            onImported={(res) => setRosterImportResult(res)}
            onOpenInvite={() => router.push("/team")}
          />
        )}

        {completedSetup.clubId && (
          <CreateTeamDialog
            open={createTeamOpen}
            onOpenChange={setCreateTeamOpen}
            clubId={completedSetup.clubId}
            clubName={completedSetup.clubName}
            defaultSeasonName={completedSetup.seasonName}
            onCreated={(t) =>
              setExtraTeamsCreated((prev) =>
                prev.includes(t.name) ? prev : [...prev, t.name]
              )
            }
            onSwitchToTeam={(teamId) => {
              if (typeof window !== "undefined") {
                localStorage.setItem("throwoff_active_team_id", teamId);
              }
              router.push("/team");
            }}
          />
        )}
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-background px-4 py-8">
      <div className="mx-auto flex w-full max-w-2xl items-center justify-between pb-6">
        <Link href="/">
          <BrandLogo size="md" />
        </Link>
        <ThemeToggle />
      </div>

      <div className="mx-auto w-full max-w-2xl space-y-5">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
            Willkommen bei ThrowOff
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Richte in 3 kurzen Schritten deinen Verein & deine erste Mannschaft
            ein.
          </p>
        </div>

        {/* Kompakte Einladungscode-Option (aufklappbar, lenkt nicht vom Wizard ab) */}
        <Card className="overflow-hidden">
          <button
            type="button"
            onClick={() => setShowInviteBox((prev) => !prev)}
            className="flex w-full items-center justify-between px-5 py-3.5 text-left transition-colors hover:bg-muted/40"
            aria-expanded={showInviteBox}
          >
            <span className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <Ticket className="h-4 w-4 text-primary" />
              Du hast bereits einen Einladungslink oder Code?
            </span>
            {showInviteBox ? (
              <ChevronUp className="h-4 w-4 text-muted-foreground" />
            ) : (
              <ChevronDown className="h-4 w-4 text-muted-foreground" />
            )}
          </button>
          {showInviteBox && (
            <CardContent className="border-t border-border pt-4">
              <form
                onSubmit={handleJoinInvite}
                className="flex flex-col sm:flex-row gap-2"
              >
                <Input
                  placeholder="Einladungscode oder vollständigen Link einfügen"
                  value={inviteCode}
                  onChange={(e) => setInviteCode(e.target.value)}
                  className="flex-1"
                />
                <Button type="submit" variant="secondary" className="shrink-0">
                  Weiter
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </form>
            </CardContent>
          )}
        </Card>

        {/* Visueller 3-Schritte-Fortschrittsbalken */}
        <nav aria-label="Registrierungsfortschritt" className="px-0.5 sm:px-1">
          <ol className="grid grid-cols-3 gap-1.5 sm:gap-3">
            {WIZARD_STEPS.map((item) => {
              const Icon = item.icon;
              const isCompleted = step > item.step;
              const isCurrent = step === item.step;
              return (
                <li key={item.step} className="min-w-0">
                  <button
                    type="button"
                    onClick={() => handleStepJump(item.step)}
                    className={cn(
                      "flex w-full min-w-0 items-center gap-1.5 sm:gap-2.5 rounded-xl border px-2 py-2 sm:px-3 sm:py-2.5 text-left transition-all",
                      isCurrent
                        ? "border-primary bg-primary/10 text-foreground shadow-xs"
                        : isCompleted
                          ? "border-primary/30 bg-card text-foreground hover:bg-muted/50"
                          : "border-border bg-card/60 text-muted-foreground hover:bg-muted/40"
                    )}
                    aria-current={isCurrent ? "step" : undefined}
                  >
                    <span
                      className={cn(
                        "flex h-6 w-6 sm:h-7 sm:w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold transition-colors",
                        isCompleted
                          ? "bg-primary text-primary-foreground"
                          : isCurrent
                            ? "bg-primary text-primary-foreground"
                            : "bg-muted text-muted-foreground"
                      )}
                    >
                      {isCompleted ? (
                        <Check className="h-3.5 w-3.5" />
                      ) : (
                        <Icon className="h-3.5 w-3.5" />
                      )}
                    </span>
                    <div className="min-w-0">
                      <p className="text-[10px] sm:text-[11px] font-medium text-muted-foreground truncate">
                        Schritt {item.step}
                      </p>
                      <p className="truncate text-xs font-semibold sm:text-sm">
                        <span className="sm:hidden">{item.shortLabel}</span>
                        <span className="hidden sm:inline">{item.label}</span>
                      </p>
                    </div>
                  </button>
                </li>
              );
            })}
          </ol>
        </nav>

        {/* Hauptkarte des Wizards */}
        <Card>
          <CardHeader>
            <CardTitle>
              {step === 1 && "Verein & dein Profil"}
              {step === 2 && "Deine Mannschaft"}
              {step === 3 && "Liga & Spielklasse wählen"}
            </CardTitle>
            <CardDescription>
              {step === 1 &&
                "Auch für den Einzelteam-Start: Ein schlanker Verein wird automatisch im Hintergrund angelegt."}
              {step === 2 &&
                "Wähle Altersklasse und Geschlecht – wir filtern danach automatisch die passenden deutschen Handballligen."}
              {step === 3 &&
                "Wähle zuerst deinen Landesverband (oder die DHB-Bundesebene) und anschließend deine Spielklasse."}
            </CardDescription>
          </CardHeader>

          <CardContent>
            <form onSubmit={handleCreateClubTeam} className="space-y-5">
              {error && (
                <div
                  role="alert"
                  className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800 dark:border-red-900/60 dark:bg-red-950/60 dark:text-red-200"
                >
                  {error}
                </div>
              )}

              {/* SCHRITT 1: Verein & Profil */}
              {step === 1 && (
                <div className="space-y-4">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="ob-club">Vereinsname *</Label>
                      <Input
                        id="ob-club"
                        required
                        placeholder="z. B. SG Handball Nord"
                        value={clubName}
                        onChange={(e) => setClubName(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="ob-city">Ort / Stadt</Label>
                      <Input
                        id="ob-city"
                        placeholder="z. B. Hannover"
                        value={city}
                        onChange={(e) => setCity(e.target.value)}
                      />
                    </div>
                  </div>

                  <div className="sm:max-w-[260px] space-y-1.5">
                    <Label htmlFor="ob-season">Aktuelle Saison *</Label>
                    {seasonsLoading ? (
                      <div className="flex h-10 items-center gap-2 rounded-lg border border-input bg-muted/40 px-3 text-sm text-muted-foreground">
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Saisons werden geladen…
                      </div>
                    ) : seasonsError || seasons.length === 0 ? (
                      <div className="space-y-2">
                        <p className="text-xs text-red-600 dark:text-red-400">
                          {seasonsError ??
                            "Derzeit sind keine aktiven Saisons hinterlegt."}
                        </p>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => void loadSeasons()}
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                          Erneut laden
                        </Button>
                      </div>
                    ) : (
                      <SelectNative
                        id="ob-season"
                        required
                        value={selectedSeasonId}
                        onChange={(e) => {
                          setSelectedSeasonId(e.target.value);
                          setError(null);
                        }}
                      >
                        {seasons.map((season) => (
                          <option key={season.id} value={season.id}>
                            {season.name}
                            {season.isDefault ? " (Aktuell)" : ""}
                          </option>
                        ))}
                      </SelectNative>
                    )}
                  </div>

                  <div className="grid gap-4 sm:grid-cols-3 pt-4 border-t border-border">
                    <div className="space-y-1.5">
                      <Label htmlFor="ob-first">Dein Vorname *</Label>
                      <Input
                        id="ob-first"
                        required
                        placeholder="z. B. Max"
                        value={creatorFirstName}
                        onChange={(e) => setCreatorFirstName(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="ob-last">Dein Nachname *</Label>
                      <Input
                        id="ob-last"
                        required
                        placeholder="z. B. Mustermann"
                        value={creatorLastName}
                        onChange={(e) => setCreatorLastName(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="ob-role">Deine Rolle</Label>
                      <SelectNative
                        id="ob-role"
                        value={creatorRoleSelection}
                        onChange={(e) =>
                          setCreatorRoleSelection(
                            e.target.value as
                              | "COACH_AND_ADMIN"
                              | "CLUB_ADMIN"
                              | "COACH"
                          )
                        }
                      >
                        <option value="COACH_AND_ADMIN">
                          Trainer &amp; Vereins-Admin
                        </option>
                        <option value="CLUB_ADMIN">Vereins-Admin</option>
                        <option value="COACH">Nur Trainer</option>
                      </SelectNative>
                    </div>
                  </div>

                  <div className="flex justify-end pt-2">
                    <Button type="button" onClick={handleNextStep}>
                      Weiter zur Mannschaft
                      <ArrowRight className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              )}

              {/* SCHRITT 2: Altersklasse, Geschlecht & Mannschaftsname */}
              {step === 2 && (
                <div className="space-y-5">
                  {/* Altersklasse: Erwachsene */}
                  <div className="space-y-2">
                    <Label>Erwachsene</Label>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {adultAgeGroups.map((item) => {
                        const active = ageGroup === item.value;
                        return (
                          <button
                            key={item.value}
                            type="button"
                            onClick={() => handleSelectAgeGroup(item.value)}
                            className={cn(
                              "flex items-center justify-between rounded-xl border px-3.5 py-3 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                              active
                                ? "border-primary bg-primary/10 ring-1 ring-primary/30"
                                : "border-border bg-card hover:border-primary/50 hover:bg-muted/40"
                            )}
                          >
                            <div>
                              <p className="text-sm font-semibold text-foreground">
                                {item.label}
                              </p>
                              <p className="text-xs text-muted-foreground">
                                {item.subtitle}
                              </p>
                            </div>
                            <span
                              className={cn(
                                "flex h-5 w-5 shrink-0 items-center justify-center rounded-full border",
                                active
                                  ? "border-primary bg-primary text-primary-foreground"
                                  : "border-border"
                              )}
                            >
                              {active && <Check className="h-3 w-3" />}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Altersklasse: Jugend A bis Minis */}
                  <div className="space-y-2">
                    <Label>Jugend</Label>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                      {youthAgeGroups.map((item) => {
                        const active = ageGroup === item.value;
                        return (
                          <button
                            key={item.value}
                            type="button"
                            onClick={() => handleSelectAgeGroup(item.value)}
                            className={cn(
                              "flex flex-col rounded-xl border px-3 py-2.5 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                              active
                                ? "border-primary bg-primary/10 ring-1 ring-primary/30"
                                : "border-border bg-card hover:border-primary/50 hover:bg-muted/40"
                            )}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-sm font-semibold text-foreground">
                                {item.shortLabel}
                              </span>
                              {active && (
                                <Check className="h-3.5 w-3.5 text-primary" />
                              )}
                            </div>
                            <span className="mt-0.5 text-xs text-muted-foreground">
                              {item.subtitle}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Geschlecht */}
                  <div className="space-y-2">
                    <Label>Geschlecht</Label>
                    <div
                      className={cn(
                        "grid gap-2",
                        activeAgeGroupMeta.allowedGenders.length === 1
                          ? "grid-cols-1"
                          : activeAgeGroupMeta.allowedGenders.length === 2
                            ? "grid-cols-2"
                            : "grid-cols-3"
                      )}
                    >
                      {activeAgeGroupMeta.allowedGenders.map((g) => {
                        const active = gender === g;
                        const label =
                          ageGroup === "ADULT"
                            ? GENDER_LABELS[g].adult
                            : GENDER_LABELS[g].youth;
                        return (
                          <button
                            key={g}
                            type="button"
                            onClick={() => handleSelectGender(g)}
                            className={cn(
                              "flex h-11 items-center justify-center gap-2 rounded-xl border px-3 text-sm font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                              active
                                ? "border-primary bg-primary text-primary-foreground"
                                : "border-border bg-card text-foreground hover:border-primary/50 hover:bg-muted/40"
                            )}
                          >
                            {label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Mannschaftsname + Schnellvorschläge */}
                  <div className="space-y-2 pt-2 border-t border-border">
                    <Label htmlFor="ob-team">Mannschaftsname *</Label>
                    <Input
                      id="ob-team"
                      required
                      placeholder="z. B. Herren 1 oder mD-Jugend"
                      value={teamName}
                      onChange={(e) => {
                        setTeamName(e.target.value);
                        setTeamNameTouched(true);
                      }}
                    />
                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                      <span className="text-xs text-muted-foreground">
                        Vorschläge:
                      </span>
                      {quickSuggestions.map((suggestion) => (
                        <button
                          key={suggestion}
                          type="button"
                          onClick={() => {
                            setTeamName(suggestion);
                            setTeamNameTouched(true);
                          }}
                          className={cn(
                            "rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors",
                            teamName === suggestion
                              ? "border-primary bg-primary/10 text-primary"
                              : "border-border bg-muted/40 text-muted-foreground hover:border-primary/40 hover:text-foreground"
                          )}
                        >
                          {suggestion}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Harz / Backe */}
                  <div className="rounded-xl border border-border bg-muted/30 p-3.5">
                    <label className="flex items-start gap-2.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={usesResin}
                        onChange={(e) => {
                          setUsesResin(e.target.checked);
                          setUsesResinTouched(true);
                        }}
                        className="mt-0.5 h-4 w-4 rounded border-border accent-primary"
                      />
                      <span className="space-y-0.5">
                        <span className="block text-sm font-semibold text-foreground">
                          Diese Mannschaft spielt mit Harz (Backe)
                        </span>
                        <span className="block text-xs text-muted-foreground">
                          {usesResin
                            ? "Bei Terminen und Hallen wird die jeweilige Harz-Regelung angezeigt."
                            : "Ohne Harz: Hallen-Harzhinweise werden bei Terminen automatisch ausgeblendet. Kann jederzeit im Kader geändert werden."}
                        </span>
                      </span>
                    </label>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => {
                        setError(null);
                        setStep(1);
                      }}
                    >
                      <ArrowLeft className="h-4 w-4" />
                      Zurück
                    </Button>
                    <Button type="button" onClick={handleNextStep}>
                      Weiter zur Liga-Auswahl
                      <ArrowRight className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              )}

              {/* SCHRITT 3: Mehrstufige Liga-Auswahl, direkte HVNB-Zuordnung & Zusammenfassung */}
              {step === 3 && (
                <div className="space-y-5">
                  {/* Sofort-Vorschlag: Verbands-Treffer anhand des Vereinsnamens (eindeutiger Treffer wird automatisch vorausgewählt) */}
                  {!selectedHvnbTeam && (
                    <HvnbTeamPicker
                      suggestionsOnly
                      autoSelectBestMatch={!didClearAutoMatch}
                      showAutoSyncReassurance
                      clubName={clubName}
                      seasonName={selectedSeason?.name}
                      ageGroup={ageGroup}
                      gender={gender}
                      selected={selectedHvnbTeam}
                      onSelect={(selection) => {
                        setSelectedHvnbTeam(selection);
                        setError(null);
                      }}
                      autoImportSchedule={autoImportSchedule}
                      onAutoImportScheduleChange={setAutoImportSchedule}
                      seedGroupOpponents={seedGroupOpponents}
                      onSeedGroupOpponentsChange={setSeedGroupOpponents}
                    />
                  )}

                  {/* Standard Liga-Katalog (nur wenn noch kein HVNB-Direkttreffer gewählt wurde) */}
                  {!selectedHvnbTeam && (
                    <LeagueSelector
                      ageGroup={ageGroup}
                      gender={gender}
                      selectedLeague={selectedLeague}
                      onSelect={(league) => {
                        setSelectedLeague(league);
                        setSelectedHvnbTeam(null);
                        setError(null);
                      }}
                    />
                  )}

                  {/* Direkte Staffel- & Mannschafts-Zuordnung für alle unterstützten Verbände */}
                  {(selectedHvnbTeam ||
                    isDirectoryLinkingSupported(
                      selectedLeague?.federationCode
                    )) && (
                    <HvnbTeamPicker
                      federationCode={selectedLeague?.federationCode ?? null}
                      clubName={clubName}
                      seasonName={selectedSeason?.name}
                      ageGroup={ageGroup}
                      gender={gender}
                      leagueId={selectedLeague?.id ?? null}
                      selected={selectedHvnbTeam}
                      onSelect={(selection) => {
                        if (selection === null) {
                          setDidClearAutoMatch(true);
                        }
                        setSelectedHvnbTeam(selection);
                        setError(null);
                      }}
                      autoImportSchedule={autoImportSchedule}
                      onAutoImportScheduleChange={setAutoImportSchedule}
                      seedGroupOpponents={seedGroupOpponents}
                      onSeedGroupOpponentsChange={setSeedGroupOpponents}
                    />
                  )}

                  {/* Kompakte Zusammenfassung vor dem Anlegen */}
                  <div className="rounded-xl border border-border bg-muted/30 p-3.5 space-y-2">
                    <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      <Shield className="h-3.5 w-3.5 text-primary" />
                      Zusammenfassung
                    </div>
                    <div className="grid gap-1.5 text-sm sm:grid-cols-2">
                      <div className="min-w-0 break-words">
                        <span className="text-muted-foreground">Verein: </span>
                        <span className="font-semibold text-foreground">
                          {clubName}
                          {city ? ` (${city})` : ""}
                        </span>
                      </div>
                      <div className="min-w-0 break-words">
                        <span className="text-muted-foreground">Saison: </span>
                        <span className="font-semibold text-foreground">
                          {selectedSeason?.name ?? "Noch nicht ausgewählt"}
                        </span>
                      </div>
                      <div className="min-w-0 break-words">
                        <span className="text-muted-foreground">
                          Mannschaft:{" "}
                        </span>
                        <span className="font-semibold text-foreground">
                          {teamName}
                        </span>{" "}
                        <Badge variant="outline" className="ml-1 text-[11px]">
                          {getAgeGroupPrefix(ageGroup, gender)}
                        </Badge>
                      </div>
                      <div className="min-w-0 break-words">
                        <span className="text-muted-foreground">Liga: </span>
                        <span className="font-semibold text-foreground">
                          {selectedHvnbTeam
                            ? `${selectedHvnbTeam.group.name} (${selectedHvnbTeam.team.name})`
                            : selectedLeague
                              ? selectedLeague.displayName
                              : "Noch nicht ausgewählt"}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-3 pt-1">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => {
                        setError(null);
                        setStep(2);
                      }}
                    >
                      <ArrowLeft className="h-4 w-4" />
                      Zurück
                    </Button>
                    <Button
                      type="submit"
                      disabled={
                        submitting || (!selectedLeague && !selectedHvnbTeam)
                      }
                      className="flex-1 sm:flex-initial sm:min-w-[200px]"
                    >
                      {submitting && (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      )}
                      Verein & Mannschaft anlegen
                    </Button>
                  </div>
                </div>
              )}
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
