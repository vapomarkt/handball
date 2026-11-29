"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { ArrowLeft, Dumbbell, Loader2, Printer } from "lucide-react";
import { DrillDiagramViewer } from "@/components/training/drill-diagram-viewer";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatGermanDate, formatGermanTime } from "@/domain/date-time";
import type { EventDTO } from "@/domain/schemas/event";
import {
  HALL_SPACE_LABELS,
  TRAINING_INTENSITY_LABELS,
  TRAINING_PHASE_LABELS,
  type TrainingPlanDTO,
} from "@/domain/schemas/training";
import { computeTrainingSchedule } from "@/domain/services/training-helpers";

type PrintVariant = "coach" | "team";

function TrainingPrintContent() {
  const params = useParams<{ eventId: string }>();
  const searchParams = useSearchParams();
  const eventId = params?.eventId ?? "";
  const teamId = searchParams.get("teamId") ?? "";

  const [variant, setVariant] = useState<PrintVariant>("coach");
  const [showDiagrams, setShowDiagrams] = useState(true);
  const [event, setEvent] = useState<EventDTO | null>(null);
  const [plan, setPlan] = useState<TrainingPlanDTO | null>(null);
  const [loading, setLoading] = useState(() => Boolean(teamId && eventId));
  const [error, setError] = useState<string | null>(() =>
    !teamId || !eventId ? "Team- oder Termin-Angabe fehlt." : null
  );

  useEffect(() => {
    if (!teamId || !eventId) return;
    let active = true;
    Promise.all([
      fetch(
        `/api/v1/teams/${encodeURIComponent(teamId)}/events/${encodeURIComponent(eventId)}`,
        { cache: "no-store" }
      ),
      fetch(
        `/api/v1/teams/${encodeURIComponent(teamId)}/events/${encodeURIComponent(eventId)}/training`,
        { cache: "no-store" }
      ),
    ])
      .then(async ([evRes, tpRes]) => {
        if (!active) return;
        if (evRes.ok) {
          const evData = await evRes.json();
          setEvent(evData.event ?? null);
        }
        if (!tpRes.ok) {
          const tpErr = await tpRes.json();
          setError(
            tpErr?.error?.message ||
              "Trainingsprogramm konnte nicht geladen werden."
          );
          return;
        }
        const tpData = await tpRes.json();
        if (!tpData.plan) {
          setError("Für diesen Termin ist kein Trainingsprogramm hinterlegt.");
          return;
        }
        setPlan(tpData.plan);
      })
      .catch(() => {
        if (active) setError("Netzwerkfehler beim Laden der Druckansicht.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [teamId, eventId]);

  const schedule = useMemo(
    () =>
      plan
        ? computeTrainingSchedule(
            plan.blocks,
            event?.startAt ?? plan.event?.startAt ?? null
          )
        : [],
    [plan, event]
  );

  const hasAnyDiagram = useMemo(
    () =>
      schedule.some((slot) =>
        slot.exercises.some(
          ({ exercise }) => Boolean(exercise.diagramData && exercise.courtMode)
        )
      ),
    [schedule]
  );

  const acceptedSummary = useMemo(() => {
    if (!event) return null;
    const accepted = event.attendances.filter((a) => a.status === "ACCEPTED");
    const tw = accepted.filter((a) => a.memberPrimaryPosition === "TW").length;
    return {
      total: accepted.length,
      tw,
      field: Math.max(0, accepted.length - tw),
    };
  }, [event]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-100 text-slate-700">
        <Loader2 className="h-5 w-5 animate-spin mr-2" />
        Lade Hallen-Trainingszettel…
      </div>
    );
  }

  if (error || !plan) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-slate-100 p-6 text-center text-slate-900">
        <p className="text-sm font-medium">
          {error || "Trainingsprogramm nicht gefunden."}
        </p>
        <Button asChild variant="outline">
          <Link href="/training">
            <ArrowLeft className="h-4 w-4" />
            Zurück zu Training
          </Link>
        </Button>
      </div>
    );
  }

  const showCoachDetails = variant === "coach" && plan.canEdit;
  const startIso = event?.startAt ?? plan.event?.startAt ?? null;
  const endIso = event?.endAt ?? plan.event?.endAt ?? null;
  const venueName = event?.venue?.name ?? plan.event?.venueName ?? null;

  return (
    <div className="min-h-screen bg-slate-100 py-6 px-4 text-slate-900 print:bg-white print:p-0">
      {/* Steuerungsleiste (wird beim Drucken ausgeblendet) */}
      <div className="mx-auto mb-5 flex max-w-4xl flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-xs print:hidden">
        <div className="flex flex-wrap items-center gap-2.5">
          <Button asChild size="sm" variant="outline">
            <Link href="/training">
              <ArrowLeft className="h-4 w-4" />
              Zurück
            </Link>
          </Button>
          {plan.canEdit && (
            <Tabs
              value={variant}
              onValueChange={(v) => setVariant(v as PrintVariant)}
            >
              <TabsList>
                <TabsTrigger value="coach">Trainer-Zettel</TabsTrigger>
                <TabsTrigger value="team">Team-Übersicht</TabsTrigger>
              </TabsList>
            </Tabs>
          )}
          {hasAnyDiagram && (
            <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={showDiagrams}
                onChange={(e) => setShowDiagrams(e.target.checked)}
                className="h-3.5 w-3.5 accent-orange-600"
              />
              Aufbauskizzen drucken
            </label>
          )}
        </div>

        <Button size="sm" onClick={() => window.print()}>
          <Printer className="h-4 w-4" />
          Drucken / Als PDF speichern
        </Button>
      </div>

      {/* A4-Klemmbrett-Bogen */}
      <article className="mx-auto max-w-4xl rounded-xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm space-y-5 print:max-w-none print:rounded-none print:border-0 print:p-0 print:shadow-none">
        {/* Kopf */}
        <header className="border-b-2 border-slate-900 pb-3 space-y-1.5">
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1">
              <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-orange-700">
                <Dumbbell className="h-3.5 w-3.5" />
                {showCoachDetails
                  ? "Hallen-Trainingszettel (Trainer-Team)"
                  : "Trainingsprogramm"}
              </p>
              <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
                {plan.title}
              </h1>
            </div>
            <div className="text-right text-xs font-mono text-slate-700 shrink-0">
              <p className="font-bold text-sm text-slate-900">
                {plan.totalPlannedMinutes} / {plan.targetDurationMinutes} Min.
              </p>
              <p>{TRAINING_INTENSITY_LABELS[plan.intensity]}</p>
              {plan.hallSpace && <p>{HALL_SPACE_LABELS[plan.hallSpace]}</p>}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-700">
            {startIso && (
              <span>
                <strong>Termin:</strong>{" "}
                {formatGermanDate(startIso, { includeWeekday: true })} ·{" "}
                {formatGermanTime(startIso)}
                {endIso ? `–${formatGermanTime(endIso)}` : ""} Uhr
              </span>
            )}
            {venueName && (
              <span>
                <strong>Halle:</strong> {venueName}
              </span>
            )}
            {acceptedSummary && showCoachDetails && (
              <span>
                <strong>Zusagen:</strong> {acceptedSummary.total} Spieler
                {acceptedSummary.tw > 0
                  ? ` (${acceptedSummary.tw} TW · ${acceptedSummary.field} Feld)`
                  : ""}
              </span>
            )}
          </div>

          {plan.focus && (
            <p className="text-xs text-slate-800 pt-0.5">
              <strong>Schwerpunkt:</strong> {plan.focus}
            </p>
          )}
        </header>

        {/* Material-Checkliste zum Abhaken (Geräteraum) */}
        {plan.aggregatedEquipment.length > 0 && (
          <section className="rounded-lg border border-slate-300 bg-slate-50 p-3 print:bg-white">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
              Material-Checkliste
            </h2>
            <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-slate-900">
              {plan.aggregatedEquipment.map((item) => (
                <span key={item} className="inline-flex items-center gap-1.5">
                  <span className="inline-block h-3.5 w-3.5 rounded-xs border border-slate-600" />
                  <span>{item}</span>
                </span>
              ))}
            </div>
          </section>
        )}

        {/* Team-Hinweis */}
        {plan.teamNotice && (
          <p className="rounded-lg border border-orange-300 bg-orange-50/70 px-3 py-2 text-xs text-slate-900 print:bg-white">
            <strong>Team-Hinweis:</strong> {plan.teamNotice}
          </p>
        )}

        {/* Interne Trainer-Absprache */}
        {showCoachDetails && plan.coachPrepNotes && (
          <p className="rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-800">
            <strong>Trainer-Absprache:</strong> {plan.coachPrepNotes}
          </p>
        )}

        {/* Strukturierter Ablauf */}
        <section className="space-y-4">
          {schedule.map((slot, bIdx) => (
            <div
              key={slot.block.id}
              className="break-inside-avoid rounded-lg border border-slate-300 overflow-hidden"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-100 px-3 py-2 border-b border-slate-300 print:bg-slate-50">
                <div className="flex items-center gap-2 text-xs">
                  <span className="font-mono font-bold text-slate-900">
                    {slot.clockRange ?? `Block ${bIdx + 1}`}
                  </span>
                  <span className="font-extrabold text-sm text-slate-900">
                    {slot.block.title}
                  </span>
                  <span className="rounded bg-white border border-slate-300 px-1.5 py-0.5 text-[11px] font-medium text-slate-700">
                    {TRAINING_PHASE_LABELS[slot.block.phase]}
                  </span>
                </div>
                <div className="flex items-center gap-2 text-xs text-slate-700">
                  {showCoachDetails && slot.block.assignedCoachName && (
                    <span>
                      <strong>Leitung:</strong> {slot.block.assignedCoachName}
                    </span>
                  )}
                  {slot.block.stationLabel && (
                    <span>· {slot.block.stationLabel}</span>
                  )}
                  <span className="font-mono font-bold">
                    {slot.durationMinutes} Min.
                  </span>
                </div>
              </div>

              <div className="divide-y divide-slate-200">
                {slot.exercises.map(({ exercise, clockRange }) => (
                  <div
                    key={exercise.id}
                    className="p-3 flex items-start justify-between gap-3 text-xs"
                  >
                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <p className="font-bold text-sm text-slate-900">
                          {clockRange && (
                            <span className="font-mono text-xs text-slate-600 mr-2">
                              {clockRange}
                            </span>
                          )}
                          {exercise.title}
                        </p>
                        <span className="font-mono font-semibold text-slate-700 shrink-0">
                          {exercise.durationMinutes} Min.
                        </span>
                      </div>

                      {(exercise.description || exercise.notes) && (
                        <p className="text-slate-800 whitespace-pre-wrap leading-relaxed">
                          {exercise.description ?? exercise.notes}
                        </p>
                      )}

                      <div className="flex flex-wrap gap-x-4 gap-y-0.5 text-[11px] text-slate-700">
                        {exercise.equipment && (
                          <span>
                            <strong>Material:</strong> {exercise.equipment}
                          </span>
                        )}
                        {exercise.tacticPlayTitle && (
                          <span>
                            <strong>Spielzug:</strong> {exercise.tacticPlayTitle}
                          </span>
                        )}
                      </div>

                      {showCoachDetails && exercise.coachingPoints && (
                        <p className="text-[11px] text-slate-900 bg-slate-50 border-l-2 border-orange-500 pl-2 py-0.5">
                          <strong>Coaching-Punkte:</strong>{" "}
                          {exercise.coachingPoints}
                        </p>
                      )}

                      {showCoachDetails && exercise.variations && (
                        <p className="text-[11px] text-slate-700">
                          <strong>Variationen:</strong> {exercise.variations}
                        </p>
                      )}
                    </div>

                    {showDiagrams &&
                      exercise.diagramData &&
                      exercise.courtMode && (
                        <DrillDiagramViewer
                          courtMode={exercise.courtMode}
                          diagramData={exercise.diagramData}
                          variant="thumbnail"
                          title={exercise.title}
                          className="w-24 h-24 shrink-0 border-slate-300"
                        />
                      )}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </section>

        {/* Platz für handschriftliche Hallen-Notizen */}
        {showCoachDetails && (
          <section className="break-inside-avoid border-t border-slate-300 pt-3 space-y-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700">
              Hallen-Notizen / Nachbereitung (handschriftlich)
            </h2>
            <div className="space-y-5 pt-2">
              <div className="border-b border-dashed border-slate-400" />
              <div className="border-b border-dashed border-slate-400" />
              <div className="border-b border-dashed border-slate-400" />
            </div>
          </section>
        )}
      </article>
    </div>
  );
}

export default function TrainingPrintPage() {
  return (
    <Suspense fallback={null}>
      <TrainingPrintContent />
    </Suspense>
  );
}
