"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { ArrowLeft, Loader2, Printer, UtensilsCrossed } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatGermanDateTime } from "@/domain/date-time";
import {
  BUFFET_CATEGORY_LABELS,
  BUFFET_CATEGORY_ORDER,
  type BuffetCategory,
  type EventBuffetDTO,
} from "@/domain/schemas/buffet";
import {
  formatBuffetPrice,
  formatBuffetQuantity,
} from "@/domain/services/buffet-presets";

type PrintMode = "pricelist" | "checklist" | "both";

function BuffetPrintContent() {
  const params = useParams<{ eventId: string }>();
  const searchParams = useSearchParams();
  const eventId = params?.eventId ?? "";
  const teamId = searchParams.get("teamId") ?? "";

  const [mode, setMode] = useState<PrintMode>("pricelist");
  const [buffet, setBuffet] = useState<EventBuffetDTO | null>(null);
  const [loading, setLoading] = useState(() => Boolean(teamId && eventId));
  const [error, setError] = useState<string | null>(() =>
    !teamId || !eventId ? "Team- oder Termin-Angabe fehlt." : null
  );

  useEffect(() => {
    if (!teamId || !eventId) {
      return;
    }
    let active = true;
    fetch(
      `/api/v1/teams/${encodeURIComponent(teamId)}/events/${encodeURIComponent(eventId)}/buffet`,
      { cache: "no-store" }
    )
      .then(async (res) => {
        if (!active) return;
        const data = await res.json();
        if (!res.ok) {
          setError(data?.error?.message || "Buffet konnte nicht geladen werden.");
          return;
        }
        if (!data.buffet) {
          setError("Für diesen Termin ist kein Buffet angelegt.");
          return;
        }
        setBuffet(data.buffet);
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

  const priceListGroups = useMemo(() => {
    if (!buffet) return [];
    const items = buffet.items.filter((i) => i.showOnPriceList);
    return BUFFET_CATEGORY_ORDER.map((cat) => ({
      category: cat,
      items: items.filter((i) => i.category === cat),
    })).filter((g) => g.items.length > 0);
  }, [buffet]);

  const checklistGroups = useMemo(() => {
    if (!buffet) return [];
    const items = buffet.items.filter(
      (i) => i.quantityNeeded > 0 || i.contributions.length > 0
    );
    return BUFFET_CATEGORY_ORDER.map((cat) => ({
      category: cat,
      items: items.filter((i) => i.category === cat),
    })).filter((g) => g.items.length > 0);
  }, [buffet]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-100 text-slate-700">
        <Loader2 className="h-5 w-5 animate-spin mr-2" />
        Lade Druckansicht…
      </div>
    );
  }

  if (error || !buffet) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-slate-100 p-6 text-center text-slate-900">
        <p className="text-base font-semibold">{error ?? "Buffet nicht gefunden."}</p>
        <Button asChild variant="outline">
          <Link href="/dienste">
            <ArrowLeft className="h-4 w-4" />
            Zurück zu Dienste
          </Link>
        </Button>
      </div>
    );
  }

  const eventDateLabel = formatGermanDateTime(buffet.eventStartAt, {
    includeWeekday: true,
    includeUhr: true,
  });

  const showPriceList = mode === "pricelist" || mode === "both";
  const showChecklist = mode === "checklist" || mode === "both";

  return (
    <div className="min-h-screen bg-slate-100 text-slate-950 print:bg-white">
      {/* Steuerleiste (wird beim Drucken komplett ausgeblendet) */}
      <div className="print:hidden sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-2">
            <Button asChild size="sm" variant="ghost">
              <Link href="/dienste">
                <ArrowLeft className="h-4 w-4" />
                Zurück
              </Link>
            </Button>
            <Tabs value={mode} onValueChange={(v) => setMode(v as PrintMode)}>
              <TabsList>
                <TabsTrigger value="pricelist">Preisliste</TabsTrigger>
                <TabsTrigger value="checklist">Theken-Checkliste</TabsTrigger>
                <TabsTrigger value="both">Beides (2 Seiten)</TabsTrigger>
              </TabsList>
            </Tabs>
          </div>

          <Button size="sm" onClick={() => window.print()}>
            <Printer className="h-4 w-4" />
            Drucken / PDF
          </Button>
        </div>
      </div>

      {/* A4 Druck-Container */}
      <div className="mx-auto max-w-[210mm] space-y-8 px-4 py-6 print:max-w-none print:space-y-0 print:p-0">
        {/* SEITE 1: PREISLISTE (THEKEN-AUSHANG) */}
        {showPriceList && (
          <section className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm print:rounded-none print:border-0 print:p-0 print:shadow-none">
            {/* Briefkopf mit Vereinslogo */}
            <header className="flex items-center justify-between gap-4 border-b-2 border-slate-900 pb-5">
              <div className="space-y-1">
                <p className="text-xs font-bold uppercase tracking-widest text-[#d95d24]">
                  {buffet.clubName} · {buffet.teamName}
                </p>
                <h1 className="text-3xl font-black tracking-tight text-slate-950">
                  Preisliste · Heimspiel-Buffet
                </h1>
                <p className="text-sm text-slate-600">
                  {buffet.eventTitle} · {eventDateLabel}
                  {buffet.eventVenueName ? ` · ${buffet.eventVenueName}` : ""}
                </p>
              </div>
              {buffet.clubLogoUrl ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={buffet.clubLogoUrl}
                  alt={`Vereinslogo ${buffet.clubName}`}
                  className="h-16 w-16 shrink-0 rounded-full border border-slate-200 bg-white object-contain p-1"
                />
              ) : (
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-[#d95d24]/12 text-[#d95d24]">
                  <UtensilsCrossed className="h-7 w-7" />
                </div>
              )}
            </header>

            {priceListGroups.length === 0 ? (
              <p className="py-12 text-center text-sm text-slate-500">
                Keine Positionen für die Preisliste hinterlegt.
              </p>
            ) : (
              <div className="mt-6 space-y-6">
                {priceListGroups.map(({ category, items }) => (
                  <div key={category} className="space-y-2.5 break-inside-avoid">
                    <h2 className="border-b border-slate-300 pb-1 text-sm font-extrabold uppercase tracking-wider text-slate-700">
                      {BUFFET_CATEGORY_LABELS[category as BuffetCategory]}
                    </h2>
                    <div className="divide-y divide-slate-200">
                      {items.map((item) => (
                        <div
                          key={item.id}
                          className="flex items-baseline justify-between gap-4 py-2.5"
                        >
                          <div className="min-w-0">
                            <span className="text-lg font-bold text-slate-950">
                              {item.title}
                            </span>
                            {item.allergenNote && (
                              <span className="ml-2 text-xs text-slate-500">
                                ({item.allergenNote})
                              </span>
                            )}
                          </div>
                          <span className="shrink-0 font-mono text-xl font-black text-slate-950">
                            {formatBuffetPrice(item) ?? "–"}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {buffet.priceListFooter && (
              <footer className="mt-8 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3.5 text-center text-sm font-medium text-slate-700">
                {buffet.priceListFooter}
              </footer>
            )}
          </section>
        )}

        {/* SEITE 2: MITBRING-CHECKLISTE (THEKE) */}
        {showChecklist && (
          <section
            className={`rounded-2xl border border-slate-200 bg-white p-8 shadow-sm print:rounded-none print:border-0 print:p-0 print:shadow-none ${
              showPriceList ? "print:break-before-page" : ""
            }`}
          >
            <header className="flex items-center justify-between gap-4 border-b-2 border-slate-900 pb-4">
              <div className="space-y-0.5">
                <p className="text-xs font-bold uppercase tracking-widest text-[#d95d24]">
                  {buffet.clubName} · {buffet.teamName}
                </p>
                <h1 className="text-2xl font-black tracking-tight text-slate-950">
                  Mitbring-Checkliste (Theke)
                </h1>
                <p className="text-sm text-slate-600">
                  {buffet.eventTitle} · {eventDateLabel}
                </p>
              </div>
              <div className="text-right text-xs text-slate-600 font-mono">
                <p className="font-bold text-slate-900">
                  {buffet.summary.coveredItemCount} /{" "}
                  {buffet.summary.neededItemCount} gedeckt
                </p>
                {buffet.summary.openItemCount > 0 && (
                  <p>{buffet.summary.openItemCount} noch offen</p>
                )}
              </div>
            </header>

            {buffet.notes && (
              <p className="mt-4 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700">
                <strong>Hinweis:</strong> {buffet.notes}
              </p>
            )}

            <div className="mt-5 space-y-5">
              {checklistGroups.map(({ category, items }) => (
                <div key={category} className="space-y-2 break-inside-avoid">
                  <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-600">
                    {BUFFET_CATEGORY_LABELS[category as BuffetCategory]}
                  </h2>
                  <table className="w-full border-collapse text-sm">
                    <thead>
                      <tr className="border-b border-slate-300 text-left text-[11px] uppercase tracking-wider text-slate-500">
                        <th className="py-1.5 pr-2 w-8">Da</th>
                        <th className="py-1.5 pr-3">Artikel</th>
                        <th className="py-1.5 pr-3 w-24">Bedarf</th>
                        <th className="py-1.5">Mitbringende &amp; Hinweise</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {items.map((item) => (
                        <tr key={item.id}>
                          <td className="py-2 pr-2 align-top font-mono text-base">
                            {item.contributions.length > 0 &&
                            item.contributions.every((c) => c.brought)
                              ? "☑"
                              : "☐"}
                          </td>
                          <td className="py-2 pr-3 align-top font-semibold text-slate-950">
                            {item.title}
                          </td>
                          <td className="py-2 pr-3 align-top font-mono text-xs text-slate-700">
                            {item.quantityNeeded > 0
                              ? `${item.quantityCovered}/${formatBuffetQuantity(
                                  item.quantityNeeded,
                                  item.unit
                                )}`
                              : "Zusatz"}
                          </td>
                          <td className="py-2 align-top text-xs text-slate-800 space-y-1">
                            {item.contributions.length === 0 ? (
                              <span className="italic text-slate-400">
                                Noch offen ({item.quantityRemaining} benötigt)
                              </span>
                            ) : (
                              item.contributions.map((c) => (
                                <div key={c.id}>
                                  <span className="font-mono mr-1">
                                    {c.brought ? "☑" : "☐"}
                                  </span>
                                  <strong>{c.contributorName}</strong> (
                                  {c.quantity}×)
                                  {c.note ? ` – ${c.note}` : ""}
                                </div>
                              ))
                            )}
                            {item.contributions.length > 0 &&
                              item.quantityRemaining > 0 && (
                                <div className="italic text-slate-500">
                                  + noch {item.quantityRemaining} offen
                                </div>
                              )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}

export default function BuffetPrintPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-slate-100 text-slate-700">
          <Loader2 className="h-5 w-5 animate-spin mr-2" />
          Lade Druckansicht…
        </div>
      }
    >
      <BuffetPrintContent />
    </Suspense>
  );
}
