"use client";

import { useState } from "react";
import {
  Check,
  Loader2,
  Plus,
  RefreshCw,
  Trash2,
  Trophy,
} from "lucide-react";
import {
  HvnbTeamPicker,
  type SelectedHvnbTeam,
} from "@/components/leagues/hvnb-team-picker";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  COMPETITION_PHASE_LABELS,
  COMPETITION_STATUS_LABELS,
  type TeamCompetitionSummaryDTO,
} from "@/domain/schemas/competition";
import type { TeamStandingsOverviewDTO } from "@/domain/schemas/standings";

interface CompetitionQuickFixDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  standings: TeamStandingsOverviewDTO;
  clubName?: string;
  defaultShowAddPicker?: boolean;
  onUpdated: (updated: TeamStandingsOverviewDTO) => void;
}

/**
 * Einfacher, nicht-technischer Korrektur-Dialog für Trainer & Vereins-Admins:
 * - Zeigt alle Wettbewerbe dieser Saison (aktuell, bevorstehend, archiviert, Pokal)
 * - 1-Klick-Wechsel der Haupttabelle oder Rückgängig/Entfernen (ohne window.confirm)
 * - Geführte Suche nach einer anderen Staffel bei Bedarf
 * - Einfacher Schalter für den automatischen Saisonphasen- & Pokal-Abgleich
 */
export function CompetitionQuickFixDialog({
  open,
  onOpenChange,
  standings,
  clubName,
  defaultShowAddPicker = false,
  onUpdated,
}: CompetitionQuickFixDialogProps) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);
  const [autoSync, setAutoSync] = useState<boolean>(
    standings.autoCompetitionSync ?? true
  );
  const [searchingNew, setSearchingNew] = useState(false);
  const [showAddPicker, setShowAddPicker] = useState(defaultShowAddPicker);
  const [pickedTeam, setPickedTeam] = useState<SelectedHvnbTeam | null>(null);
  const [autoImportSchedule, setAutoImportSchedule] = useState(true);
  const [seedGroupOpponents, setSeedGroupOpponents] = useState(true);
  const [linkingPicked, setLinkingPicked] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "info" | "error";
    text: string;
  } | null>(null);

  const competitions: TeamCompetitionSummaryDTO[] = [
    ...(standings.competitions ?? []),
    ...(standings.pendingTransitions ?? []),
  ];

  async function handleAction(
    linkId: string,
    action: "SET_PRIMARY" | "CONFIRM" | "DISMISS" | "ACKNOWLEDGE"
  ) {
    setBusyId(linkId);
    setFeedback(null);
    try {
      const res = await fetch(
        `/api/v1/teams/${encodeURIComponent(standings.teamId)}/competitions/${encodeURIComponent(linkId)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        throw new Error(
          data.error?.message ?? "Änderung konnte nicht gespeichert werden."
        );
      }
      if (data.standings) onUpdated(data.standings);
      setFeedback({ type: "info", text: data.message ?? "Gespeichert." });
    } catch (err) {
      setFeedback({
        type: "error",
        text:
          err instanceof Error
            ? err.message
            : "Änderung konnte nicht gespeichert werden.",
      });
    } finally {
      setBusyId(null);
    }
  }

  async function handleRemove(linkId: string) {
    setBusyId(linkId);
    setFeedback(null);
    try {
      const res = await fetch(
        `/api/v1/teams/${encodeURIComponent(standings.teamId)}/competitions/${encodeURIComponent(linkId)}`,
        { method: "DELETE" }
      );
      const data = await res.json();
      if (!res.ok) {
        throw new Error(
          data.error?.message ?? "Wettbewerb konnte nicht entfernt werden."
        );
      }
      setConfirmRemoveId(null);
      if (data.standings) onUpdated(data.standings);
      setFeedback({ type: "info", text: "Wettbewerb wurde entfernt." });
    } catch (err) {
      setFeedback({
        type: "error",
        text:
          err instanceof Error
            ? err.message
            : "Wettbewerb konnte nicht entfernt werden.",
      });
    } finally {
      setBusyId(null);
    }
  }

  async function handleToggleAutoSync(nextValue: boolean) {
    setAutoSync(nextValue);
    setFeedback(null);
    try {
      const res = await fetch(
        `/api/v1/teams/${encodeURIComponent(standings.teamId)}/standings/settings`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ autoCompetitionSync: nextValue }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        throw new Error(
          data.error?.message ?? "Einstellung konnte nicht gespeichert werden."
        );
      }
      if (data.standings) onUpdated(data.standings);
    } catch (err) {
      setAutoSync(!nextValue);
      setFeedback({
        type: "error",
        text:
          err instanceof Error
            ? err.message
            : "Einstellung konnte nicht gespeichert werden.",
      });
    }
  }

  async function handleSearchNewCompetitions() {
    setSearchingNew(true);
    setFeedback(null);
    try {
      const res = await fetch(
        `/api/v1/teams/${encodeURIComponent(standings.teamId)}/competitions`,
        { method: "POST" }
      );
      const data = await res.json();
      if (!res.ok) {
        throw new Error(
          data.error?.message ?? "Suche konnte nicht ausgeführt werden."
        );
      }
      if (data.standings) onUpdated(data.standings);
      const foundCount =
        (data.summary?.autoLinkedCount ?? 0) +
        (data.summary?.pendingReviewCount ?? 0);
      setFeedback({
        type: "info",
        text:
          foundCount > 0
            ? `${foundCount} neue Staffel(n) gefunden und aktualisiert.`
            : "Aktuell keine neuen Staffeln oder Pokalrunden beim Verband gefunden.",
      });
    } catch (err) {
      setFeedback({
        type: "error",
        text:
          err instanceof Error
            ? err.message
            : "Suche konnte nicht ausgeführt werden.",
      });
    } finally {
      setSearchingNew(false);
    }
  }

  async function handleLinkPickedTeam() {
    if (!pickedTeam) return;
    setLinkingPicked(true);
    setFeedback(null);
    try {
      const res = await fetch(
        `/api/v1/teams/${encodeURIComponent(standings.teamId)}/league-link`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            leagueGroupTeamId: pickedTeam.team.id,
            additionalLeagueGroupTeamIds:
              pickedTeam.additionalLeagueGroupTeamIds,
            autoImportSchedule,
            seedGroupOpponents,
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        throw new Error(
          data.error?.message ?? "Staffel konnte nicht verbunden werden."
        );
      }

      const standingsRes = await fetch(
        `/api/v1/teams/${encodeURIComponent(standings.teamId)}/standings`,
        { cache: "no-store" }
      );
      if (standingsRes.ok) {
        const sData = await standingsRes.json();
        if (sData.standings) onUpdated(sData.standings);
      }

      setPickedTeam(null);
      setShowAddPicker(false);
      setFeedback({
        type: "info",
        text: `„${pickedTeam.group.name}“ wurde verbunden – Spielplan und Tabelle sind jetzt aktuell.`,
      });
    } catch (err) {
      setFeedback({
        type: "error",
        text:
          err instanceof Error
            ? err.message
            : "Staffel konnte nicht verbunden werden.",
      });
    } finally {
      setLinkingPicked(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[88vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Wettbewerbe &amp; aktuelle Tabelle</DialogTitle>
          <DialogDescription>
            Wähle mit einem Klick aus, welche Tabelle für{" "}
            <span className="font-medium text-foreground">
              {standings.teamName}
            </span>{" "}
            angezeigt wird, oder verbinde eine andere Staffel.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-1">
          {feedback && (
            <div
              className={
                feedback.type === "error"
                  ? "rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
                  : "rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-800 dark:text-emerald-300"
              }
            >
              {feedback.text}
            </div>
          )}

          {/* Liste der verbundenen Wettbewerbe dieser Saison */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Wettbewerbe dieser Saison
              </p>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 px-2 text-xs"
                onClick={() => void handleSearchNewCompetitions()}
                disabled={searchingNew}
              >
                {searchingNew ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="h-3.5 w-3.5" />
                )}
                <span>Neu prüfen</span>
              </Button>
            </div>

            {competitions.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border p-4 text-center text-xs text-muted-foreground">
                Noch kein Wettbewerb verbunden. Klicke unten auf &bdquo;Andere
                Staffel suchen&ldquo;.
              </div>
            ) : (
              <div className="space-y-2">
                {competitions.map((comp) => {
                  const isBusy = busyId === comp.id;
                  const isPrimary = comp.role === "PRIMARY";
                  const isPending = comp.status === "PENDING_REVIEW";
                  return (
                    <div
                      key={comp.id}
                      className="rounded-xl border border-border bg-card p-3 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-sm font-semibold text-foreground">
                              {comp.groupName}
                            </span>
                            {isPrimary ? (
                              <Badge variant="fit" className="text-[10px]">
                                Aktuelle Tabelle
                              </Badge>
                            ) : (
                              <Badge variant="secondary" className="text-[10px]">
                                {isPending
                                  ? "Bitte prüfen"
                                  : comp.phaseType === "CUP"
                                    ? "Pokal"
                                    : COMPETITION_STATUS_LABELS[comp.status]}
                              </Badge>
                            )}
                          </div>
                          <p className="text-xs text-muted-foreground mt-0.5">
                            {COMPETITION_PHASE_LABELS[comp.phaseType]} ·{" "}
                            {comp.regionName} ({comp.seasonName})
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {isPending ? (
                          <>
                            <Button
                              type="button"
                              size="sm"
                              className="h-7 text-xs"
                              disabled={isBusy}
                              onClick={() =>
                                void handleAction(comp.id, "CONFIRM")
                              }
                            >
                              {isBusy ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Check className="h-3.5 w-3.5" />
                              )}
                              <span>Ja, übernehmen</span>
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="h-7 text-xs"
                              disabled={isBusy}
                              onClick={() =>
                                void handleAction(comp.id, "DISMISS")
                              }
                            >
                              Nein, ignorieren
                            </Button>
                          </>
                        ) : (
                          <>
                            {comp.hasTable && !isPrimary && (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                className="h-7 text-xs"
                                disabled={isBusy}
                                onClick={() =>
                                  void handleAction(comp.id, "SET_PRIMARY")
                                }
                              >
                                <Trophy className="h-3.5 w-3.5" />
                                <span>Als aktuelle Tabelle nutzen</span>
                              </Button>
                            )}

                            {confirmRemoveId === comp.id ? (
                              <div className="flex items-center gap-1.5">
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="destructive"
                                  className="h-7 text-xs"
                                  disabled={isBusy}
                                  onClick={() => void handleRemove(comp.id)}
                                >
                                  Ja, entfernen
                                </Button>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="ghost"
                                  className="h-7 text-xs"
                                  onClick={() => setConfirmRemoveId(null)}
                                >
                                  Abbrechen
                                </Button>
                              </div>
                            ) : (
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                className="h-7 text-xs text-muted-foreground hover:text-destructive"
                                disabled={isBusy}
                                onClick={() => setConfirmRemoveId(comp.id)}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                <span>Entfernen</span>
                              </Button>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Geführte Suche nach einer anderen Staffel (kein Technikwissen nötig) */}
          <div className="rounded-xl border border-border p-3 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-sm font-semibold text-foreground">
                  Andere Staffel oder Pokal verbinden
                </p>
                <p className="text-xs text-muted-foreground">
                  Fehlt eine Staffel oder wurde eine falsche erkannt? Einfach
                  nach deinem Verein suchen und auswählen.
                </p>
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  setShowAddPicker((prev) => !prev);
                  setPickedTeam(null);
                }}
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{showAddPicker ? "Schließen" : "Suchen"}</span>
              </Button>
            </div>

            {showAddPicker && (
              <div className="space-y-3 pt-1">
                <HvnbTeamPicker
                  federationCode={standings.group?.federationCode ?? null}
                  clubName={clubName}
                  seasonName={standings.group?.seasonName}
                  ageGroup={standings.ageGroup ?? undefined}
                  selected={pickedTeam}
                  onSelect={setPickedTeam}
                  autoImportSchedule={autoImportSchedule}
                  onAutoImportScheduleChange={setAutoImportSchedule}
                  seedGroupOpponents={seedGroupOpponents}
                  onSeedGroupOpponentsChange={setSeedGroupOpponents}
                />
                {pickedTeam && (
                  <div className="flex justify-end">
                    <Button
                      type="button"
                      disabled={linkingPicked}
                      onClick={() => void handleLinkPickedTeam()}
                    >
                      {linkingPicked && (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      )}
                      <span>Diese Staffel verbinden</span>
                    </Button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Automatik-Schalter (einfach erklärt) */}
          <div className="flex items-start justify-between gap-3 rounded-xl border border-border p-3">
            <div className="space-y-0.5">
              <Label
                htmlFor="auto-comp-sync-switch"
                className="text-sm font-semibold"
              >
                Neue Saisonphasen &amp; Pokal automatisch erkennen
              </Label>
              <p className="text-xs text-muted-foreground">
                Wechselt z. B. nach der Vorrunde automatisch in die neue
                Rückrunden-Staffel, importiert Pokalspiele und informiert
                Trainer per Push.
              </p>
            </div>
            <Switch
              id="auto-comp-sync-switch"
              checked={autoSync}
              onCheckedChange={(v) => void handleToggleAutoSync(v)}
            />
          </div>

          <div className="flex justify-end pt-1">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Fertig
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
