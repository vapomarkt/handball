"use client";

import { useMemo, useState } from "react";
import {
  Activity,
  Ban,
  CalendarOff,
  Loader2,
  Lock,
  ShieldAlert,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { GermanDateInput } from "@/components/ui/date-time-input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  formatGermanCalendarDate,
  formatGermanDate,
} from "@/domain/date-time";
import type { EventDTO } from "@/domain/schemas/event";
import {
  INJURY_BODY_AREA_LABELS,
  INJURY_BODY_AREA_ORDER,
  INJURY_TRAINING_CAPABILITY_LABELS,
  INJURY_TRAINING_CAPABILITY_ORDER,
  type InjuryBodyArea,
  type InjuryTrainingCapability,
} from "@/domain/schemas/handball";
import {
  addDaysFromTodayIso,
  getEventsInUnavailableRange,
} from "@/domain/services/availability-helpers";
import { cn } from "@/lib/utils";

export interface AvailabilityDetailsValues {
  injuryBodyArea: InjuryBodyArea | null;
  injuryCapability: InjuryTrainingCapability | null;
  medicalSportsBan: boolean;
  unavailableUntil: string | null;
  injuryNote: string | null;
}

export interface AvailabilityDetailsSubmitPayload
  extends AvailabilityDetailsValues {
  availabilityStatus: "INJURED" | "UNAVAILABLE";
  declineUpcomingEvents: boolean;
}

interface AvailabilityDetailsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  targetStatus: "INJURED" | "UNAVAILABLE";
  /** Name des betroffenen Kindes (bei Eltern-Meldung) oder null/undefined für sich selbst. */
  subjectName?: string | null;
  /** Zeigt bei Statuswechsel eine schnelle "Ohne Details"-Option für 1-Klick-Flow. */
  isNewStatusTransition: boolean;
  memberId: string;
  isStaff?: boolean;
  initialValues: AvailabilityDetailsValues;
  upcomingEvents?: readonly EventDTO[];
  onSubmit: (payload: AvailabilityDetailsSubmitPayload) => Promise<void>;
}

const INJURY_QUICK_DATE_PRESETS = [
  { label: "+1 Woche", days: 7 },
  { label: "+2 Wochen", days: 14 },
  { label: "+4 Wochen", days: 28 },
] as const;

const ABSENCE_QUICK_DATE_PRESETS = [
  { label: "+3 Tage", days: 3 },
  { label: "+1 Woche", days: 7 },
  { label: "+2 Wochen", days: 14 },
] as const;

function AvailabilityDetailsForm({
  targetStatus,
  subjectName,
  isNewStatusTransition,
  memberId,
  isStaff = false,
  initialValues,
  upcomingEvents = [],
  onClose,
  onSubmit,
}: Omit<AvailabilityDetailsDialogProps, "open" | "onOpenChange"> & {
  onClose: () => void;
}) {
  const isInjured = targetStatus === "INJURED";

  const [injuryCapability, setInjuryCapability] =
    useState<InjuryTrainingCapability | null>(
      isInjured ? initialValues.injuryCapability : null
    );
  const [injuryBodyArea, setInjuryBodyArea] = useState<InjuryBodyArea | null>(
    isInjured ? initialValues.injuryBodyArea : null
  );
  const [medicalSportsBan, setMedicalSportsBan] = useState<boolean>(
    isInjured ? initialValues.medicalSportsBan : false
  );
  const [unavailableUntil, setUnavailableUntil] = useState<string>(
    initialValues.unavailableUntil ?? ""
  );
  const [injuryNote, setInjuryNote] = useState<string>(
    initialValues.injuryNote ?? ""
  );
  const [declineOverride, setDeclineOverride] = useState<boolean | null>(null);
  const [savingMode, setSavingMode] = useState<"full" | "skip" | null>(null);
  const [error, setError] = useState<string | null>(null);

  const matchingEvents = useMemo(
    () =>
      getEventsInUnavailableRange(upcomingEvents, memberId, unavailableUntil, {
        isStaff,
      }),
    [upcomingEvents, memberId, unavailableUntil, isStaff]
  );

  // Sinnvolle Vorauswahl für automatische Terminabsage:
  // Bei Sportverbot, "Kein Sport" oder Abwesenheit vorausgewählt; bei Reha/Spielpause bewusst aus.
  const defaultDeclineChecked =
    targetStatus === "UNAVAILABLE" ||
    medicalSportsBan ||
    injuryCapability === "NONE" ||
    injuryCapability === null;
  const declineUpcomingEvents =
    matchingEvents.length > 0
      ? (declineOverride ?? defaultDeclineChecked)
      : false;

  const quickPresets = isInjured
    ? INJURY_QUICK_DATE_PRESETS
    : ABSENCE_QUICK_DATE_PRESETS;

  const title = isInjured
    ? subjectName
      ? isNewStatusTransition
        ? `${subjectName} als verletzt melden`
        : `Verletzungsdetails · ${subjectName}`
      : isNewStatusTransition
        ? "Als verletzt melden"
        : "Verletzungsdetails bearbeiten"
    : subjectName
      ? isNewStatusTransition
        ? `${subjectName} als abwesend melden`
        : `Abwesenheit · ${subjectName}`
      : isNewStatusTransition
        ? "Als abwesend melden"
        : "Abwesenheit bearbeiten";

  async function handleSubmitFull(e: React.FormEvent) {
    e.preventDefault();
    if (savingMode) return;
    setError(null);
    setSavingMode("full");
    try {
      await onSubmit({
        availabilityStatus: targetStatus,
        injuryBodyArea: isInjured ? injuryBodyArea : null,
        injuryCapability: isInjured ? injuryCapability : null,
        medicalSportsBan: isInjured ? medicalSportsBan : false,
        unavailableUntil: unavailableUntil.trim() || null,
        injuryNote: injuryNote.trim() || null,
        declineUpcomingEvents,
      });
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Status konnte nicht gespeichert werden."
      );
    } finally {
      setSavingMode(null);
    }
  }

  async function handleSubmitWithoutDetails() {
    if (savingMode) return;
    setError(null);
    setSavingMode("skip");
    try {
      await onSubmit({
        availabilityStatus: targetStatus,
        injuryBodyArea: null,
        injuryCapability: null,
        medicalSportsBan: false,
        unavailableUntil: null,
        injuryNote: null,
        declineUpcomingEvents: false,
      });
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Status konnte nicht gespeichert werden."
      );
    } finally {
      setSavingMode(null);
    }
  }

  return (
    <form onSubmit={handleSubmitFull} className="space-y-4">
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2">
          {isInjured ? (
            <Activity className="h-4 w-4 text-rose-600 dark:text-rose-400 shrink-0" />
          ) : (
            <Ban className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0" />
          )}
          <span>{title}</span>
        </DialogTitle>
        <DialogDescription className="flex items-center gap-1.5 text-xs">
          <Lock className="h-3.5 w-3.5 text-primary shrink-0" />
          <span>
            Alle Angaben sind freiwillig – nur für Trainer &amp; Betreuer
            sichtbar, nicht für Mitspieler.
          </span>
        </DialogDescription>
      </DialogHeader>

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800 dark:border-red-900/60 dark:bg-red-950/60 dark:text-red-200"
        >
          {error}
        </div>
      )}

      {isInjured && (
        <>
          {/* 1. Belastbarkeit */}
          <div className="space-y-1.5">
            <Label className="text-xs font-semibold">
              Belastbarkeit (optional)
            </Label>
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-3">
              {INJURY_TRAINING_CAPABILITY_ORDER.map((cap) => {
                const info = INJURY_TRAINING_CAPABILITY_LABELS[cap];
                const active = injuryCapability === cap;
                return (
                  <button
                    key={cap}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setInjuryCapability(active ? null : cap)}
                    className={cn(
                      "flex flex-col items-start rounded-xl border px-3 py-2 text-left transition-colors cursor-pointer min-h-11",
                      active
                        ? "border-rose-500 bg-rose-50 text-rose-950 dark:border-rose-500/80 dark:bg-rose-950/40 dark:text-rose-100"
                        : "border-border bg-card text-foreground hover:bg-muted/50"
                    )}
                  >
                    <span className="text-xs font-semibold">{info.label}</span>
                    <span className="text-[11px] text-muted-foreground leading-snug mt-0.5">
                      {info.description}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Voraussichtlich bis + Ärztliches Sportverbot */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="avail-until" className="text-xs font-semibold">
                Voraussichtlich bis (optional)
              </Label>
              {unavailableUntil && (
                <button
                  type="button"
                  onClick={() => setUnavailableUntil("")}
                  className="text-[11px] font-medium text-muted-foreground hover:text-foreground cursor-pointer"
                >
                  Noch unklar
                </button>
              )}
            </div>
            <GermanDateInput
              id="avail-until"
              aria-label="Voraussichtlich bis"
              value={unavailableUntil}
              onChange={setUnavailableUntil}
              placeholder="TT.MM.JJJJ (leer = noch unklar)"
            />
            <div className="flex flex-wrap gap-1.5">
              {quickPresets.map((preset) => {
                const presetIso = addDaysFromTodayIso(preset.days);
                const selected = unavailableUntil === presetIso;
                return (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() =>
                      setUnavailableUntil(selected ? "" : presetIso)
                    }
                    className={cn(
                      "rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer",
                      selected
                        ? "border-foreground/40 bg-muted text-foreground"
                        : "border-border bg-card text-muted-foreground hover:text-foreground hover:bg-muted/50"
                    )}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-muted/30 px-3 py-2.5">
              <div className="min-w-0">
                <Label
                  htmlFor="avail-medical-ban"
                  className="flex items-center gap-1.5 text-xs font-semibold cursor-pointer"
                >
                  <ShieldAlert className="h-3.5 w-3.5 text-rose-600 dark:text-rose-400 shrink-0" />
                  <span>Ärztliches Sportverbot</span>
                </Label>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  Signalisiert Trainern die klare Pause bis zur Freigabe.
                </p>
              </div>
              <Switch
                id="avail-medical-ban"
                checked={medicalSportsBan}
                onCheckedChange={(checked) => {
                  setMedicalSportsBan(checked);
                  if (checked && injuryCapability === null) {
                    setInjuryCapability("NONE");
                  }
                }}
              />
            </div>
          </div>

          {/* 3. Bereich / Art */}
          <div className="space-y-1.5">
            <Label className="text-xs font-semibold">
              Bereich / Art (optional)
            </Label>
            <div className="flex flex-wrap gap-1.5">
              {INJURY_BODY_AREA_ORDER.map((area) => {
                const active = injuryBodyArea === area;
                return (
                  <button
                    key={area}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setInjuryBodyArea(active ? null : area)}
                    className={cn(
                      "min-h-9 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer",
                      active
                        ? "border-rose-500 bg-rose-50 text-rose-900 dark:border-rose-500/80 dark:bg-rose-950/50 dark:text-rose-100"
                        : "border-border bg-card text-muted-foreground hover:text-foreground hover:bg-muted/50"
                    )}
                  >
                    {INJURY_BODY_AREA_LABELS[area].short}
                  </button>
                );
              })}
            </div>
          </div>
        </>
      )}

      {!isInjured && (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <Label htmlFor="avail-until" className="text-xs font-semibold">
              Abwesend bis (optional)
            </Label>
            {unavailableUntil && (
              <button
                type="button"
                onClick={() => setUnavailableUntil("")}
                className="text-[11px] font-medium text-muted-foreground hover:text-foreground cursor-pointer"
              >
                Offen lassen
              </button>
            )}
          </div>
          <GermanDateInput
            id="avail-until"
            aria-label="Abwesend bis"
            value={unavailableUntil}
            onChange={setUnavailableUntil}
            placeholder="TT.MM.JJJJ (z. B. Rückkehrdatum)"
          />
          <div className="flex flex-wrap gap-1.5">
            {quickPresets.map((preset) => {
              const presetIso = addDaysFromTodayIso(preset.days);
              const selected = unavailableUntil === presetIso;
              return (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => setUnavailableUntil(selected ? "" : presetIso)}
                  className={cn(
                    "rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer",
                    selected
                      ? "border-foreground/40 bg-muted text-foreground"
                      : "border-border bg-card text-muted-foreground hover:text-foreground hover:bg-muted/50"
                  )}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Kurze Notiz */}
      <div className="space-y-1.5">
        <Label htmlFor="avail-note" className="text-xs font-semibold">
          Kurze Notiz für Trainer (optional)
        </Label>
        <Input
          id="avail-note"
          maxLength={500}
          value={injuryNote}
          onChange={(e) => setInjuryNote(e.target.value)}
          placeholder={
            isInjured
              ? "z. B. Darf laufen, aber kein Werfen; bin Sa. als Zeitnehmer da"
              : "z. B. Urlaub, Prüfungsphase oder Dienstreise"
          }
        />
      </div>

      {/* Optionales Direkt-Absagen anstehender Termine im Zeitraum */}
      {unavailableUntil && matchingEvents.length > 0 && (
        <div className="rounded-xl border border-amber-300/70 bg-amber-50/70 px-3 py-2.5 dark:border-amber-800/70 dark:bg-amber-950/30 space-y-1.5">
          <div className="flex items-center justify-between gap-3">
            <Label
              htmlFor="avail-decline-events"
              className="flex items-center gap-1.5 text-xs font-semibold text-foreground cursor-pointer"
            >
              <CalendarOff className="h-3.5 w-3.5 text-amber-700 dark:text-amber-400 shrink-0" />
              <span>
                {matchingEvents.length}{" "}
                {matchingEvents.length === 1
                  ? "anstehenden Termin"
                  : "anstehende Termine"}{" "}
                bis {formatGermanCalendarDate(unavailableUntil)} direkt absagen
              </span>
            </Label>
            <Switch
              id="avail-decline-events"
              checked={declineUpcomingEvents}
              onCheckedChange={setDeclineOverride}
            />
          </div>
          <p className="text-[11px] text-muted-foreground truncate">
            {matchingEvents
              .slice(0, 3)
              .map(
                (ev) =>
                  `${ev.type === "MATCH" && ev.matchDetails ? ev.matchDetails.opponentName : ev.title} (${formatGermanDate(ev.startAt, { includeWeekday: true }).slice(0, 9)})`
              )
              .join(" · ")}
            {matchingEvents.length > 3
              ? ` · +${matchingEvents.length - 3} weitere`
              : ""}
          </p>
        </div>
      )}

      {/* Footer: streng max. 1 Primär-CTA */}
      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border pt-3">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={savingMode !== null}
          onClick={onClose}
        >
          Abbrechen
        </Button>
        {isNewStatusTransition && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={savingMode !== null}
            onClick={() => void handleSubmitWithoutDetails()}
          >
            {savingMode === "skip" && (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            )}
            Ohne Details
          </Button>
        )}
        <Button type="submit" size="sm" disabled={savingMode !== null}>
          {savingMode === "full" && (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          )}
          Speichern
        </Button>
      </div>
    </form>
  );
}

export function AvailabilityDetailsDialog(
  props: AvailabilityDetailsDialogProps
) {
  const { open, onOpenChange, ...formProps } = props;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        {open && (
          <AvailabilityDetailsForm
            key={`${formProps.memberId}-${formProps.targetStatus}-${formProps.isNewStatusTransition ? "new" : "edit"}`}
            {...formProps}
            onClose={() => onOpenChange(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
