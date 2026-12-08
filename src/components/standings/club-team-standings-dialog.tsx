"use client";

import { useEffect, useState } from "react";
import { AlertCircle, ArrowRight, Trophy } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { TeamStandingsOverviewDTO } from "@/domain/schemas/standings";
import { TeamStandingsPanel } from "./team-standings-panel";

interface ClubTeamStandingsDialogProps {
  team: { teamId: string; teamName: string; leagueName: string | null } | null;
  onClose: () => void;
  onOpenFullView?: (teamId: string) => void;
}

export function ClubTeamStandingsDialog({
  team,
  onClose,
  onOpenFullView,
}: ClubTeamStandingsDialogProps) {
  const [loaded, setLoaded] = useState<{
    teamId: string;
    standings: TeamStandingsOverviewDTO | null;
    error: string | null;
  } | null>(null);

  const activeTeamId = team?.teamId ?? null;

  useEffect(() => {
    if (!activeTeamId) return;

    let cancelled = false;

    fetch(`/api/v1/teams/${encodeURIComponent(activeTeamId)}/standings`)
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) {
          throw new Error(
            data.error?.message ?? "Tabelle konnte nicht geladen werden."
          );
        }
        return data.standings as TeamStandingsOverviewDTO;
      })
      .then((data) => {
        if (!cancelled) {
          setLoaded({ teamId: activeTeamId, standings: data, error: null });
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setLoaded({
            teamId: activeTeamId,
            standings: null,
            error:
              err instanceof Error
                ? err.message
                : "Tabelle konnte nicht geladen werden.",
          });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [activeTeamId]);

  const isCurrent = Boolean(activeTeamId && loaded?.teamId === activeTeamId);
  const loading = Boolean(activeTeamId && !isCurrent);
  const standings = isCurrent ? loaded?.standings ?? null : null;
  const error = isCurrent ? loaded?.error ?? null : null;

  return (
    <Dialog open={Boolean(team)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-2xl max-h-[88vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 pr-6">
            <Trophy className="h-4 w-4 text-primary shrink-0" />
            <span className="truncate">{team?.teamName}</span>
          </DialogTitle>
          <DialogDescription>
            {standings?.group?.name ?? team?.leagueName ?? "Aktuelle Staffel-Tabelle"}
          </DialogDescription>
        </DialogHeader>

        {error ? (
          <div className="flex items-center gap-2 rounded-xl border border-destructive/30 bg-destructive/10 px-3.5 py-3 text-xs text-destructive">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        ) : (
          <TeamStandingsPanel
            standings={standings}
            loading={loading}
            isStaff={true}
            compact={true}
            onStandingsUpdated={(updated) => {
              if (activeTeamId) {
                setLoaded({
                  teamId: activeTeamId,
                  standings: updated,
                  error: null,
                });
              }
            }}
          />
        )}

        {activeTeamId && onOpenFullView && (
          <div className="flex justify-end border-t border-border pt-3">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                onClose();
                onOpenFullView(activeTeamId);
              }}
            >
              <span>Vollansicht &amp; Pokal öffnen</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
