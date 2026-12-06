"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Activity,
  Ban,
  CalendarClock,
  CheckCircle2,
  Loader2,
  Pencil,
  ShieldAlert,
} from "lucide-react";
import {
  AvailabilityDetailsDialog,
  type AvailabilityDetailsSubmitPayload,
  type AvailabilityDetailsValues,
} from "@/components/dashboard/availability-details-dialog";
import type {
  MeGuardianLink,
  MeMembership,
} from "@/components/providers/app-context";
import { Button } from "@/components/ui/button";
import { UserAvatar } from "@/components/ui/user-avatar";
import { formatGermanCalendarDate } from "@/domain/date-time";
import type { EventDTO } from "@/domain/schemas/event";
import {
  AVAILABILITY_STATUS_LABELS,
  HANDBALL_POSITION_LABELS,
  type AvailabilityStatus,
} from "@/domain/schemas/handball";
import { formatMemberAvailabilityDetails } from "@/domain/services/availability-helpers";
import { cn } from "@/lib/utils";

const STATUS_OPTIONS: ReadonlyArray<{
  value: AvailabilityStatus;
  shortLabel: string;
  icon: typeof CheckCircle2;
  activeClass: string;
}> = [
  {
    value: "FIT",
    shortLabel: "Fit",
    icon: CheckCircle2,
    activeClass:
      "bg-emerald-600 text-white shadow-xs dark:bg-emerald-600 dark:text-white",
  },
  {
    value: "INJURED",
    shortLabel: "Verletzt",
    icon: Activity,
    activeClass:
      "bg-rose-600 text-white shadow-xs dark:bg-rose-600 dark:text-white",
  },
  {
    value: "UNAVAILABLE",
    shortLabel: "Abwesend",
    icon: Ban,
    activeClass:
      "bg-amber-600 text-white shadow-xs dark:bg-amber-600 dark:text-white",
  },
];

interface PlayerAvailabilitySwitcherProps {
  teamId: string;
  membership: MeMembership;
  avatarUrl?: string | null;
  upcomingEvents?: readonly EventDTO[];
  isStaff?: boolean;
  onStatusSaved: () => Promise<void> | void;
  onEventsDeclined?: () => Promise<void> | void;
}

/**
 * Kompakter Hinweis am Seitenanfang – nur sichtbar bei Abweichung vom
 * Normalzustand (Verletzt oder Abwesend), zeigt optionale Details/Ablauf-Hinweis
 * und bietet 1-Klick „Wieder fit“ sowie direkten Zugriff auf „Details“.
 */
export function PlayerStatusDeviationBanner({
  teamId,
  membership,
  upcomingEvents = [],
  isStaff = false,
  onStatusSaved,
  onEventsDeclined,
}: Omit<PlayerAvailabilitySwitcherProps, "avatarUrl">) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [detailsOpen, setDetailsOpen] = useState(false);

  if (membership.availabilityStatus === "FIT") {
    return null;
  }

  const isInjured = membership.availabilityStatus === "INJURED";
  const Icon = isInjured ? Activity : Ban;
  const initialDetails: AvailabilityDetailsValues = {
    injuryBodyArea: membership.injuryBodyArea ?? null,
    injuryCapability: membership.injuryCapability ?? null,
    medicalSportsBan: membership.medicalSportsBan ?? false,
    unavailableUntil: membership.unavailableUntil ?? null,
    injuryNote: membership.injuryNote ?? null,
  };
  const formatted = formatMemberAvailabilityDetails({
    availabilityStatus: membership.availabilityStatus,
    ...initialDetails,
  });

  async function handleResetFit() {
    if (saving) return;
    setError(null);
    setSaving(true);
    try {
      const res = await fetch("/api/v1/me/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          teamId,
          availabilityStatus: "FIT",
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        setError(
          data?.error?.message || "Status konnte nicht aktualisiert werden."
        );
        return;
      }
      await onStatusSaved();
    } catch {
      setError("Netzwerkfehler beim Aktualisieren des Status.");
    } finally {
      setSaving(false);
    }
  }

  async function handleUpdateDetails(
    payload: AvailabilityDetailsSubmitPayload
  ) {
    setError(null);
    const res = await fetch("/api/v1/me/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        teamId,
        availabilityStatus: payload.availabilityStatus,
        injuryBodyArea: payload.injuryBodyArea,
        injuryCapability: payload.injuryCapability,
        medicalSportsBan: payload.medicalSportsBan,
        unavailableUntil: payload.unavailableUntil,
        injuryNote: payload.injuryNote,
        declineUpcomingEvents: payload.declineUpcomingEvents,
      }),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      throw new Error(
        data?.error?.message || "Status konnte nicht aktualisiert werden."
      );
    }
    await onStatusSaved();
    if (Number(data?.declinedEventCount ?? 0) > 0) {
      await onEventsDeclined?.();
    }
  }

  return (
    <>
      <div
        className={cn(
          "rounded-xl border px-4 py-3 space-y-1.5",
          isInjured
            ? "border-rose-300/80 bg-rose-50/75 dark:border-rose-800/80 dark:bg-rose-950/35"
            : "border-amber-300/80 bg-amber-50/75 dark:border-amber-800/80 dark:bg-amber-950/35"
        )}
      >
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-start gap-2.5 min-w-0 flex-1">
            <Icon
              className={cn(
                "h-4 w-4 shrink-0 mt-0.5",
                isInjured
                  ? "text-rose-700 dark:text-rose-300"
                  : "text-amber-700 dark:text-amber-300"
              )}
            />
            <div className="min-w-0">
              <p
                className={cn(
                  "text-xs sm:text-sm font-semibold truncate",
                  isInjured
                    ? "text-rose-950 dark:text-rose-100"
                    : "text-amber-950 dark:text-amber-100"
                )}
              >
                Dein Status: {formatted.badgeLabel}
                {formatted.isExpired && initialDetails.unavailableUntil
                  ? ` · Zeitraum abgelaufen – wieder fit?`
                  : ""}
              </p>
              <p className="text-[11px] text-muted-foreground truncate">
                {formatted.summaryParts.length > 0
                  ? formatted.summaryParts.join(" · ")
                  : initialDetails.injuryNote ||
                    "Trainer sehen dich als nicht einsatzbereit"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={saving}
              onClick={() => setDetailsOpen(true)}
              className="min-h-9 text-xs"
            >
              <Pencil className="h-3.5 w-3.5" />
              <span>{formatted.hasDetails ? "Details" : "Ergänzen"}</span>
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={saving}
              onClick={() => void handleResetFit()}
              className="min-h-9 bg-background/80 text-xs"
            >
              {saving ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
              )}
              <span>Wieder fit</span>
            </Button>
          </div>
        </div>
        {error && (
          <p role="alert" className="text-xs text-red-600 dark:text-red-400">
            {error}
          </p>
        )}
      </div>

      <AvailabilityDetailsDialog
        open={detailsOpen}
        onOpenChange={setDetailsOpen}
        targetStatus={membership.availabilityStatus}
        isNewStatusTransition={false}
        memberId={membership.memberId}
        isStaff={isStaff}
        initialValues={initialDetails}
        upcomingEvents={upcomingEvents}
        onSubmit={handleUpdateDetails}
      />
    </>
  );
}

export function PlayerAvailabilitySwitcher({
  teamId,
  membership,
  avatarUrl,
  upcomingEvents = [],
  isStaff = false,
  onStatusSaved,
  onEventsDeclined,
}: PlayerAvailabilitySwitcherProps) {
  const [optimisticStatus, setOptimisticStatus] =
    useState<AvailabilityStatus | null>(null);
  const [saving, setSaving] = useState<AvailabilityStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [dialogState, setDialogState] = useState<{
    open: boolean;
    targetStatus: "INJURED" | "UNAVAILABLE";
    isNewTransition: boolean;
  }>({
    open: false,
    targetStatus: "INJURED",
    isNewTransition: true,
  });

  const currentStatus = optimisticStatus ?? membership.availabilityStatus;

  const initialDetails: AvailabilityDetailsValues = {
    injuryBodyArea: membership.injuryBodyArea ?? null,
    injuryCapability: membership.injuryCapability ?? null,
    medicalSportsBan: membership.medicalSportsBan ?? false,
    unavailableUntil: membership.unavailableUntil ?? null,
    injuryNote: membership.injuryNote ?? null,
  };

  const formatted = formatMemberAvailabilityDetails({
    availabilityStatus: currentStatus,
    ...initialDetails,
  });

  async function saveFitStatus() {
    if (saving) return;
    setError(null);
    setNotice(null);
    setOptimisticStatus("FIT");
    setSaving("FIT");
    try {
      const res = await fetch("/api/v1/me/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          teamId,
          availabilityStatus: "FIT",
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        setOptimisticStatus(null);
        setError(
          data?.error?.message || "Status konnte nicht aktualisiert werden."
        );
        return;
      }
      await onStatusSaved();
      setOptimisticStatus(null);
    } catch {
      setOptimisticStatus(null);
      setError("Netzwerkfehler beim Aktualisieren des Status.");
    } finally {
      setSaving(null);
    }
  }

  async function saveWithDetails(payload: AvailabilityDetailsSubmitPayload) {
    setError(null);
    setNotice(null);
    const res = await fetch("/api/v1/me/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        teamId,
        availabilityStatus: payload.availabilityStatus,
        injuryBodyArea: payload.injuryBodyArea,
        injuryCapability: payload.injuryCapability,
        medicalSportsBan: payload.medicalSportsBan,
        unavailableUntil: payload.unavailableUntil,
        injuryNote: payload.injuryNote,
        declineUpcomingEvents: payload.declineUpcomingEvents,
      }),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      throw new Error(
        data?.error?.message || "Status konnte nicht aktualisiert werden."
      );
    }
    await onStatusSaved();
    const declinedCount = Number(data?.declinedEventCount ?? 0);
    if (declinedCount > 0) {
      setNotice(
        `Status gespeichert · ${declinedCount} ${
          declinedCount === 1 ? "Termin" : "Termine"
        } abgesagt.`
      );
      await onEventsDeclined?.();
    }
  }

  function handleOptionClick(nextStatus: AvailabilityStatus) {
    if (saving) return;
    setNotice(null);
    if (nextStatus === "FIT") {
      if (currentStatus === "FIT") return;
      void saveFitStatus();
      return;
    }
    setDialogState({
      open: true,
      targetStatus: nextStatus,
      isNewTransition: currentStatus !== nextStatus,
    });
  }

  return (
    <>
      <div className="rounded-xl border border-border bg-card px-3.5 py-2.5 shadow-2xs space-y-2">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <Link
            href="/profil"
            className="group flex items-center gap-2.5 min-w-0"
            title="Mein Spielerprofil öffnen"
          >
            <UserAvatar
              src={avatarUrl}
              firstName={membership.firstName}
              lastName={membership.lastName}
              jerseyNumber={membership.jerseyNumber}
              size="md"
              decorative
            />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-muted-foreground leading-tight">
                Mein Status
              </p>
              <p className="text-sm font-semibold text-foreground truncate group-hover:text-primary transition-colors">
                {membership.primaryPosition
                  ? `${membership.primaryPosition} · ${HANDBALL_POSITION_LABELS[membership.primaryPosition].full}`
                  : "Position im Profil ergänzen"}
              </p>
            </div>
          </Link>

          <div
            role="group"
            aria-label="Eigener Fitness- und Verfügbarkeitsstatus"
            className="grid grid-cols-3 gap-1 rounded-xl bg-muted p-1 sm:inline-flex"
          >
            {STATUS_OPTIONS.map((opt) => {
              const Icon = opt.icon;
              const active = currentStatus === opt.value;
              const isSavingThis = saving === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  aria-pressed={active}
                  aria-label={`Status: ${AVAILABILITY_STATUS_LABELS[opt.value]}`}
                  disabled={saving !== null}
                  onClick={() => handleOptionClick(opt.value)}
                  className={cn(
                    "inline-flex min-h-11 sm:min-h-9 items-center justify-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60",
                    active
                      ? opt.activeClass
                      : "text-muted-foreground hover:text-foreground hover:bg-card/60"
                  )}
                >
                  {isSavingThis ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
                  ) : (
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                  )}
                  <span>{opt.shortLabel}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Kompakte Detailzeile bei Verletzt / Abwesend */}
        {currentStatus !== "FIT" && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-2 text-xs">
            <div className="flex items-center gap-1.5 min-w-0 text-muted-foreground">
              {currentStatus === "INJURED" &&
                initialDetails.medicalSportsBan && (
                  <ShieldAlert className="h-3.5 w-3.5 text-rose-600 dark:text-rose-400 shrink-0" />
                )}
              <span className="truncate">
                {formatted.summaryParts.length > 0
                  ? formatted.summaryParts.join(" · ")
                  : initialDetails.injuryNote
                    ? initialDetails.injuryNote
                    : "Keine Details hinterlegt (optional)"}
                {formatted.summaryParts.length > 0 && initialDetails.injuryNote
                  ? ` · ${initialDetails.injuryNote}`
                  : ""}
              </span>
            </div>
            <button
              type="button"
              onClick={() =>
                setDialogState({
                  open: true,
                  targetStatus: currentStatus,
                  isNewTransition: false,
                })
              }
              className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline shrink-0 cursor-pointer"
            >
              <Pencil className="h-3 w-3" />
              <span>
                {formatted.hasDetails ? "Details bearbeiten" : "Details ergänzen"}
              </span>
            </button>
          </div>
        )}

        {/* Aktualitäts-Erinnerung nach Ablauf des angegebenen Bis-Datums */}
        {currentStatus !== "FIT" &&
          formatted.isExpired &&
          initialDetails.unavailableUntil && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-300/80 bg-amber-50/75 px-3 py-2 text-xs dark:border-amber-800/80 dark:bg-amber-950/35">
              <p className="flex items-center gap-1.5 font-medium text-amber-950 dark:text-amber-100">
                <CalendarClock className="h-3.5 w-3.5 text-amber-700 dark:text-amber-300 shrink-0" />
                <span>
                  Dein Zeitraum endete am{" "}
                  {formatGermanCalendarDate(initialDetails.unavailableUntil)} –
                  wieder fit?
                </span>
              </p>
              <div className="flex items-center gap-1.5 shrink-0">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 px-2.5 text-xs"
                  disabled={saving !== null}
                  onClick={() => void saveFitStatus()}
                >
                  Wieder Fit
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="h-7 px-2 text-xs"
                  onClick={() =>
                    setDialogState({
                      open: true,
                      targetStatus: currentStatus,
                      isNewTransition: false,
                    })
                  }
                >
                  Verlängern
                </Button>
              </div>
            </div>
          )}

        {notice && (
          <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
            {notice}
          </p>
        )}

        {error && (
          <p role="alert" className="text-xs text-red-600 dark:text-red-400">
            {error}
          </p>
        )}
      </div>

      <AvailabilityDetailsDialog
        open={dialogState.open}
        onOpenChange={(open) => setDialogState((prev) => ({ ...prev, open }))}
        targetStatus={dialogState.targetStatus}
        isNewStatusTransition={dialogState.isNewTransition}
        memberId={membership.memberId}
        isStaff={isStaff}
        initialValues={initialDetails}
        upcomingEvents={upcomingEvents}
        onSubmit={saveWithDetails}
      />
    </>
  );
}

interface ChildAvailabilityControlProps {
  child: MeGuardianLink;
  /** Optionale Team-Termine (nur übergeben, wenn das Kind im aktiven Team ist). */
  upcomingEvents?: readonly EventDTO[];
  onStatusSaved: () => Promise<void> | void;
  onEventsDeclined?: () => Promise<void> | void;
}

/**
 * Kompakter Status-Umschalter für Eltern (`PARENT`) zur schnellen Verletzungs- und
 * Abwesenheitsmeldung verknüpfter Kinder (inkl. optionaler Details & Termin-Absage).
 */
export function ChildAvailabilityControl({
  child,
  upcomingEvents = [],
  onStatusSaved,
  onEventsDeclined,
}: ChildAvailabilityControlProps) {
  const [optimisticStatus, setOptimisticStatus] =
    useState<AvailabilityStatus | null>(null);
  const [saving, setSaving] = useState<AvailabilityStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [dialogState, setDialogState] = useState<{
    open: boolean;
    targetStatus: "INJURED" | "UNAVAILABLE";
    isNewTransition: boolean;
  }>({
    open: false,
    targetStatus: "INJURED",
    isNewTransition: true,
  });

  const currentStatus =
    optimisticStatus ?? child.childAvailabilityStatus ?? "FIT";

  const initialDetails: AvailabilityDetailsValues = {
    injuryBodyArea: child.childInjuryBodyArea ?? null,
    injuryCapability: child.childInjuryCapability ?? null,
    medicalSportsBan: child.childMedicalSportsBan ?? false,
    unavailableUntil: child.childUnavailableUntil ?? null,
    injuryNote: child.childInjuryNote ?? null,
  };

  const formatted = formatMemberAvailabilityDetails({
    availabilityStatus: currentStatus,
    ...initialDetails,
  });

  async function saveChildFit() {
    if (saving) return;
    setError(null);
    setNotice(null);
    setOptimisticStatus("FIT");
    setSaving("FIT");
    try {
      const res = await fetch("/api/v1/me/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          childMemberId: child.childMemberId,
          childAvailabilityStatus: "FIT",
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        setOptimisticStatus(null);
        setError(
          data?.error?.message || "Status konnte nicht aktualisiert werden."
        );
        return;
      }
      await onStatusSaved();
      setOptimisticStatus(null);
    } catch {
      setOptimisticStatus(null);
      setError("Netzwerkfehler beim Aktualisieren des Status.");
    } finally {
      setSaving(null);
    }
  }

  async function saveChildWithDetails(
    payload: AvailabilityDetailsSubmitPayload
  ) {
    setError(null);
    setNotice(null);
    const res = await fetch("/api/v1/me/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        childMemberId: child.childMemberId,
        childAvailabilityStatus: payload.availabilityStatus,
        childInjuryBodyArea: payload.injuryBodyArea,
        childInjuryCapability: payload.injuryCapability,
        childMedicalSportsBan: payload.medicalSportsBan,
        childUnavailableUntil: payload.unavailableUntil,
        childInjuryNote: payload.injuryNote,
        childDeclineUpcomingEvents: payload.declineUpcomingEvents,
      }),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      throw new Error(
        data?.error?.message || "Status konnte nicht aktualisiert werden."
      );
    }
    await onStatusSaved();
    const declinedCount = Number(data?.childDeclinedEventCount ?? 0);
    if (declinedCount > 0) {
      setNotice(
        `Gespeichert · ${declinedCount} ${
          declinedCount === 1 ? "Termin" : "Termine"
        } für ${child.childFirstName} abgesagt.`
      );
      await onEventsDeclined?.();
    }
  }

  function handleOptionClick(nextStatus: AvailabilityStatus) {
    if (saving) return;
    setNotice(null);
    if (nextStatus === "FIT") {
      if (currentStatus === "FIT") return;
      void saveChildFit();
      return;
    }
    setDialogState({
      open: true,
      targetStatus: nextStatus,
      isNewTransition: currentStatus !== nextStatus,
    });
  }

  return (
    <>
      <div className="space-y-2">
        <div
          role="group"
          aria-label={`Fitnessstatus für ${child.childFirstName}`}
          className="grid grid-cols-3 gap-1 rounded-xl bg-muted p-1 sm:inline-flex"
        >
          {STATUS_OPTIONS.map((opt) => {
            const Icon = opt.icon;
            const active = currentStatus === opt.value;
            const isSavingThis = saving === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                aria-pressed={active}
                disabled={saving !== null}
                onClick={() => handleOptionClick(opt.value)}
                className={cn(
                  "inline-flex min-h-10 sm:min-h-8 items-center justify-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60",
                  active
                    ? opt.activeClass
                    : "text-muted-foreground hover:text-foreground hover:bg-card/60"
                )}
              >
                {isSavingThis ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
                ) : (
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                )}
                <span>{opt.shortLabel}</span>
              </button>
            );
          })}
        </div>

        {currentStatus !== "FIT" && (
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
            <span className="truncate">
              {formatted.summaryParts.length > 0
                ? formatted.summaryParts.join(" · ")
                : initialDetails.injuryNote || "Keine Details hinterlegt"}
            </span>
            <button
              type="button"
              onClick={() =>
                setDialogState({
                  open: true,
                  targetStatus: currentStatus,
                  isNewTransition: false,
                })
              }
              className="inline-flex items-center gap-1 font-semibold text-primary hover:underline shrink-0 cursor-pointer"
            >
              <Pencil className="h-3 w-3" />
              <span>
                {formatted.hasDetails ? "Details bearbeiten" : "Details ergänzen"}
              </span>
            </button>
          </div>
        )}

        {currentStatus !== "FIT" &&
          formatted.isExpired &&
          initialDetails.unavailableUntil && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-300/80 bg-amber-50/75 px-2.5 py-1.5 text-xs dark:border-amber-800/80 dark:bg-amber-950/35">
              <span className="font-medium text-amber-950 dark:text-amber-100">
                Zeitraum endete am{" "}
                {formatGermanCalendarDate(initialDetails.unavailableUntil)} –{" "}
                {child.childFirstName} wieder fit?
              </span>
              <div className="flex items-center gap-1 shrink-0">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 px-2 text-xs"
                  disabled={saving !== null}
                  onClick={() => void saveChildFit()}
                >
                  Wieder Fit
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="h-7 px-2 text-xs"
                  onClick={() =>
                    setDialogState({
                      open: true,
                      targetStatus: currentStatus,
                      isNewTransition: false,
                    })
                  }
                >
                  Verlängern
                </Button>
              </div>
            </div>
          )}

        {notice && (
          <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
            {notice}
          </p>
        )}

        {error && (
          <p role="alert" className="text-xs text-red-600 dark:text-red-400">
            {error}
          </p>
        )}
      </div>

      <AvailabilityDetailsDialog
        open={dialogState.open}
        onOpenChange={(open) => setDialogState((prev) => ({ ...prev, open }))}
        targetStatus={dialogState.targetStatus}
        subjectName={child.childFirstName}
        isNewStatusTransition={dialogState.isNewTransition}
        memberId={child.childMemberId}
        initialValues={initialDetails}
        upcomingEvents={upcomingEvents}
        onSubmit={saveChildWithDetails}
      />
    </>
  );
}
