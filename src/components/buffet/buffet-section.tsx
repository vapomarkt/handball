"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  BookmarkPlus,
  Check,
  CheckCircle2,
  Circle,
  Copy,
  Loader2,
  Minus,
  MoreHorizontal,
  Pencil,
  Plus,
  Printer,
  Settings2,
  Sparkles,
  Trash2,
  UtensilsCrossed,
  Wallet,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SelectNative } from "@/components/ui/select-native";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { UserAvatar } from "@/components/ui/user-avatar";
import { formatGermanDateTime } from "@/domain/date-time";
import {
  BUFFET_CATEGORY_LABELS,
  BUFFET_CATEGORY_ORDER,
  type BuffetCategory,
  type BuffetTemplateDTO,
  type EventBuffetDTO,
  type EventBuffetItemDTO,
} from "@/domain/schemas/buffet";
import {
  buildBuffetShareSummaryText,
  formatBuffetPrice,
  formatBuffetQuantity,
} from "@/domain/services/buffet-presets";
import { formatCentsEur } from "@/domain/services/cashbox-service";
import { BuffetItemDialog } from "./buffet-item-dialog";
import { BuffetSettleCashboxDialog } from "./buffet-settle-cashbox-dialog";

interface BuffetSectionProps {
  teamId: string;
  eventId: string;
  canManage: boolean;
  initialBuffet?: EventBuffetDTO | null;
  onChanged?: () => void;
}

export function BuffetSection({
  teamId,
  eventId,
  canManage,
  initialBuffet,
  onChanged,
}: BuffetSectionProps) {
  const [buffet, setBuffet] = useState<EventBuffetDTO | null>(
    initialBuffet ?? null
  );
  const [templates, setTemplates] = useState<BuffetTemplateDTO[]>([]);
  const [loading, setLoading] = useState(initialBuffet === undefined);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [viewMode, setViewMode] = useState<"bring" | "pricelist">("bring");
  const [onlyOpen, setOnlyOpen] = useState(false);

  // Quick-Create state (wenn noch kein Buffet existiert)
  const [selectedSource, setSelectedSource] = useState("starter");
  const [creating, setCreating] = useState(false);

  // Inline 1-Tap Mitbringen state
  const [pledgingItemId, setPledgingItemId] = useState<string | null>(null);
  const [pledgeQty, setPledgeQty] = useState(1);
  const [pledgeNote, setPledgeNote] = useState("");
  const [submittingPledge, setSubmittingPledge] = useState(false);

  // Dialogs
  const [itemDialogOpen, setItemDialogOpen] = useState(false);
  const [itemDialogExtra, setItemDialogExtra] = useState(false);
  const [editingItem, setEditingItem] = useState<EventBuffetItemDTO | null>(
    null
  );
  const [settleOpen, setSettleOpen] = useState(false);
  const [saveTplOpen, setSaveTplOpen] = useState(false);
  const [saveTplName, setSaveTplName] = useState("");
  const [saveTplDefault, setSaveTplDefault] = useState(false);
  const [savingTpl, setSavingTpl] = useState(false);

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [editTitle, setEditTitle] = useState("");
  const [editNotes, setEditNotes] = useState("");
  const [editFooter, setEditFooter] = useState("");
  const [editAllowExtra, setEditAllowExtra] = useState(true);
  const [savingSettings, setSavingSettings] = useState(false);

  const [deleteBuffetConfirm, setDeleteBuffetConfirm] = useState(false);
  const [deleteItemTarget, setDeleteItemTarget] =
    useState<EventBuffetItemDTO | null>(null);

  useEffect(() => {
    if (initialBuffet !== undefined) return;
    let active = true;
    Promise.all([
      fetch(
        `/api/v1/teams/${encodeURIComponent(teamId)}/events/${encodeURIComponent(eventId)}/buffet`,
        { cache: "no-store" }
      ),
      canManage
        ? fetch(
            `/api/v1/teams/${encodeURIComponent(teamId)}/buffet-templates`,
            { cache: "no-store" }
          )
        : Promise.resolve(null),
    ])
      .then(async ([bRes, tRes]) => {
        if (!active) return;
        if (bRes.ok) {
          const data = await bRes.json();
          setBuffet(data.buffet ?? null);
        }
        if (tRes?.ok) {
          const tData = await tRes.json();
          const list: BuffetTemplateDTO[] = tData.templates ?? [];
          setTemplates(list);
          const def = list.find((t) => t.isDefault) ?? list[0];
          if (def) setSelectedSource(`tpl:${def.id}`);
        }
        setError(null);
      })
      .catch(() => {
        if (active) setError("Buffet-Daten konnten nicht geladen werden.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [initialBuffet, teamId, eventId, canManage]);

  function applyUpdatedBuffet(next: EventBuffetDTO) {
    setBuffet(next);
    setError(null);
    onChanged?.();
  }

  async function handleQuickCreate() {
    setCreating(true);
    setError(null);
    try {
      const payload: Record<string, unknown> = { allowExtraItems: true };
      if (selectedSource.startsWith("tpl:")) {
        payload.templateId = selectedSource.slice(4);
      } else if (selectedSource === "starter") {
        payload.useStarterPreset = true;
      }
      const res = await fetch(
        `/api/v1/teams/${encodeURIComponent(teamId)}/events/${encodeURIComponent(eventId)}/buffet`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error?.message || "Buffet konnte nicht erstellt werden.");
        return;
      }
      applyUpdatedBuffet(data.buffet);
    } catch {
      setError("Netzwerkfehler beim Erstellen des Buffets.");
    } finally {
      setCreating(false);
    }
  }

  function startPledge(item: EventBuffetItemDTO) {
    setPledgingItemId(item.id);
    setPledgeQty(1);
    setPledgeNote("");
    setError(null);
  }

  async function handleSubmitPledge(item: EventBuffetItemDTO) {
    setSubmittingPledge(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/v1/teams/${encodeURIComponent(teamId)}/events/${encodeURIComponent(eventId)}/buffet/items/${encodeURIComponent(item.id)}/contributions`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            quantity: pledgeQty,
            note: pledgeNote.trim() || null,
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error?.message || "Konnte nicht eingetragen werden.");
        return;
      }
      setPledgingItemId(null);
      setPledgeNote("");
      applyUpdatedBuffet(data.buffet);
    } catch {
      setError("Netzwerkfehler beim Eintragen.");
    } finally {
      setSubmittingPledge(false);
    }
  }

  async function handleToggleBrought(contributionId: string, next: boolean) {
    setError(null);
    try {
      const res = await fetch(
        `/api/v1/teams/${encodeURIComponent(teamId)}/events/${encodeURIComponent(eventId)}/buffet/contributions/${encodeURIComponent(contributionId)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ brought: next }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error?.message || "Status konnte nicht geändert werden.");
        return;
      }
      applyUpdatedBuffet(data.buffet);
    } catch {
      setError("Netzwerkfehler.");
    }
  }

  async function handleRemoveContribution(contributionId: string) {
    setError(null);
    try {
      const res = await fetch(
        `/api/v1/teams/${encodeURIComponent(teamId)}/events/${encodeURIComponent(eventId)}/buffet/contributions/${encodeURIComponent(contributionId)}`,
        { method: "DELETE" }
      );
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error?.message || "Zusage konnte nicht entfernt werden.");
        return;
      }
      applyUpdatedBuffet(data.buffet);
    } catch {
      setError("Netzwerkfehler.");
    }
  }

  async function handleConfirmDeleteItem() {
    if (!deleteItemTarget) return;
    const res = await fetch(
      `/api/v1/teams/${encodeURIComponent(teamId)}/events/${encodeURIComponent(eventId)}/buffet/items/${encodeURIComponent(deleteItemTarget.id)}`,
      { method: "DELETE" }
    );
    const data = await res.json();
    if (res.ok && data.buffet) {
      applyUpdatedBuffet(data.buffet);
    }
  }

  async function handleConfirmDeleteBuffet() {
    const res = await fetch(
      `/api/v1/teams/${encodeURIComponent(teamId)}/events/${encodeURIComponent(eventId)}/buffet`,
      { method: "DELETE" }
    );
    if (res.ok) {
      setBuffet(null);
      onChanged?.();
    }
  }

  async function handleCopyOpenSummary() {
    if (!buffet) return;
    const dateLabel = formatGermanDateTime(buffet.eventStartAt, {
      includeWeekday: true,
      includeUhr: true,
    });
    const text = buildBuffetShareSummaryText(buffet, dateLabel);
    try {
      await navigator.clipboard.writeText(text);
      setNotice("Offene Mitbringliste für WhatsApp / Chat kopiert.");
      setTimeout(() => setNotice(null), 3500);
    } catch {
      setError("Kopieren in die Zwischenablage nicht möglich.");
    }
  }

  async function handleSaveAsTemplate(e: React.FormEvent) {
    e.preventDefault();
    if (!saveTplName.trim()) return;
    setSavingTpl(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/v1/teams/${encodeURIComponent(teamId)}/events/${encodeURIComponent(eventId)}/buffet/save-template`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: saveTplName.trim(),
            isDefault: saveTplDefault,
            includeExtraItems: false,
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error?.message || "Vorlage konnte nicht gespeichert werden.");
        return;
      }
      setSaveTplOpen(false);
      setSaveTplName("");
      setNotice(`Vorlage „${data.template.name}“ gespeichert.`);
      setTimeout(() => setNotice(null), 3500);
      onChanged?.();
    } finally {
      setSavingTpl(false);
    }
  }

  function openSettings() {
    if (!buffet) return;
    setEditTitle(buffet.title);
    setEditNotes(buffet.notes ?? "");
    setEditFooter(buffet.priceListFooter ?? "");
    setEditAllowExtra(buffet.allowExtraItems);
    setSettingsOpen(true);
  }

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    setSavingSettings(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/v1/teams/${encodeURIComponent(teamId)}/events/${encodeURIComponent(eventId)}/buffet`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: editTitle.trim(),
            notes: editNotes.trim() || null,
            priceListFooter: editFooter.trim() || null,
            allowExtraItems: editAllowExtra,
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error?.message || "Speichern fehlgeschlagen.");
        return;
      }
      setSettingsOpen(false);
      applyUpdatedBuffet(data.buffet);
    } finally {
      setSavingSettings(false);
    }
  }

  const groupedBringItems = useMemo(() => {
    if (!buffet) return [];
    const filtered = buffet.items.filter((item) => {
      if (onlyOpen) {
        return item.quantityNeeded > 0 && item.quantityRemaining > 0;
      }
      return item.quantityNeeded > 0 || item.contributions.length > 0;
    });
    return BUFFET_CATEGORY_ORDER.map((cat) => ({
      category: cat,
      items: filtered.filter((i) => i.category === cat),
    })).filter((g) => g.items.length > 0);
  }, [buffet, onlyOpen]);

  const groupedPriceListItems = useMemo(() => {
    if (!buffet) return [];
    const visible = buffet.items.filter((i) => i.showOnPriceList);
    return BUFFET_CATEGORY_ORDER.map((cat) => ({
      category: cat,
      items: visible.filter((i) => i.category === cat),
    })).filter((g) => g.items.length > 0);
  }, [buffet]);

  if (loading) {
    return (
      <div className="rounded-xl border border-border p-4 text-xs text-muted-foreground flex items-center gap-2">
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
        Lade Heimspiel-Buffet…
      </div>
    );
  }

  // Kein Buffet vorhanden
  if (!buffet) {
    if (!canManage) return null;
    return (
      <div
        data-testid="buffet-empty-setup"
        className="rounded-xl border border-dashed border-border bg-muted/20 p-4 space-y-3"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="space-y-0.5">
            <h3 className="text-sm font-bold flex items-center gap-1.5">
              <UtensilsCrossed className="h-4 w-4 text-primary" />
              Heimspiel-Buffet organisieren
            </h3>
            <p className="text-xs text-muted-foreground">
              Mitbringliste &amp; druckbare Preisliste in 1 Klick aus einer
              Vorlage starten.
            </p>
          </div>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <SelectNative
            aria-label="Buffet-Vorlage wählen"
            value={selectedSource}
            onChange={(e) => setSelectedSource(e.target.value)}
            className="h-9 text-xs sm:flex-1"
          >
            {templates.map((tpl) => (
              <option key={tpl.id} value={`tpl:${tpl.id}`}>
                Vorlage: {tpl.name} ({tpl.items.length} Pos.)
              </option>
            ))}
            <option value="starter">
              Handball-Starterset (7 Standard-Positionen)
            </option>
            <option value="empty">Leeres Buffet starten</option>
          </SelectNative>

          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={creating}
            onClick={() => void handleQuickCreate()}
            className="shrink-0"
          >
            {creating ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Sparkles className="h-3.5 w-3.5 text-primary" />
            )}
            Buffet aktivieren
          </Button>
        </div>

        {error && (
          <p role="alert" className="text-xs text-destructive">
            {error}
          </p>
        )}
      </div>
    );
  }

  const progressPercent =
    buffet.summary.neededItemCount > 0
      ? Math.round(
          (buffet.summary.coveredItemCount / buffet.summary.neededItemCount) *
            100
        )
      : 100;
  const printHref = `/druck/buffet/${encodeURIComponent(eventId)}?teamId=${encodeURIComponent(teamId)}`;

  return (
    <div
      data-testid="buffet-section"
      className="rounded-xl border border-border p-4 space-y-3.5"
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-bold flex items-center gap-1.5">
              <UtensilsCrossed className="h-4 w-4 text-primary shrink-0" />
              <span className="truncate">{buffet.title}</span>
            </h3>
            {buffet.summary.openItemCount > 0 ? (
              <Badge variant="unavailable">
                Noch {buffet.summary.openItemCount} offen
              </Badge>
            ) : (
              <Badge variant="fit">Vollständig</Badge>
            )}
            {buffet.settledAt && buffet.revenueCents !== null && (
              <Badge variant="secondary" className="font-mono">
                In Kasse:{" "}
                {formatCentsEur(
                  buffet.revenueCents - (buffet.expensesCents ?? 0)
                )}
              </Badge>
            )}
          </div>
          {buffet.notes && (
            <p className="text-xs text-muted-foreground">{buffet.notes}</p>
          )}
        </div>

        {/* Overflow-Menü für alle sekundären & Experten-Aktionen */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              className="h-9 w-9 shrink-0 text-muted-foreground"
              aria-label="Buffet-Optionen"
            >
              <MoreHorizontal className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-60">
            <DropdownMenuItem onSelect={() => void handleCopyOpenSummary()}>
              <Copy className="h-4 w-4 text-muted-foreground" />
              <span>Offene Liste kopieren (Chat)</span>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link href={printHref} target="_blank" rel="noopener noreferrer">
                <Printer className="h-4 w-4 text-muted-foreground" />
                <span>A4-Druckansicht &amp; Checkliste</span>
              </Link>
            </DropdownMenuItem>

            {buffet.canSettleCashbox && !buffet.settledAt && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => setSettleOpen(true)}>
                  <Wallet className="h-4 w-4 text-primary" />
                  <span>Einnahmen in Kasse buchen</span>
                </DropdownMenuItem>
              </>
            )}

            {buffet.canManage && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onSelect={() => {
                    setSaveTplName("Standard-Heimspiel");
                    setSaveTplDefault(false);
                    setSaveTplOpen(true);
                  }}
                >
                  <BookmarkPlus className="h-4 w-4 text-muted-foreground" />
                  <span>Als Vorlage speichern</span>
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={openSettings}>
                  <Settings2 className="h-4 w-4 text-muted-foreground" />
                  <span>Buffet-Einstellungen</span>
                </DropdownMenuItem>
                <DropdownMenuItem
                  destructive
                  onSelect={() => setDeleteBuffetConfirm(true)}
                >
                  <Trash2 className="h-4 w-4" />
                  <span>Buffet löschen</span>
                </DropdownMenuItem>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {/* Fortschrittsbalken */}
      {buffet.summary.neededItemCount > 0 && (
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[11px] text-muted-foreground">
            <span>
              {buffet.summary.coveredItemCount} von{" "}
              {buffet.summary.neededItemCount} Positionen gedeckt
            </span>
            <span className="font-mono">{progressPercent} %</span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full bg-emerald-600 dark:bg-emerald-500 transition-all"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </div>
      )}

      {/* Ruhiger Segmented Switch: Mitbringen vs. Preisliste */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Tabs
          value={viewMode}
          onValueChange={(v) => setViewMode(v as "bring" | "pricelist")}
        >
          <TabsList>
            <TabsTrigger value="bring">
              Mitbringen ({buffet.summary.neededItemCount})
            </TabsTrigger>
            <TabsTrigger value="pricelist">
              Preisliste ({buffet.summary.priceListItemCount})
            </TabsTrigger>
          </TabsList>
        </Tabs>

        {viewMode === "bring" &&
          buffet.summary.openItemCount > 0 &&
          buffet.summary.coveredItemCount > 0 && (
            <button
              type="button"
              onClick={() => setOnlyOpen((prev) => !prev)}
              className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                onlyOpen
                  ? "border-primary bg-primary/10 text-primary"
                  : "border-border text-muted-foreground hover:bg-muted"
              }`}
            >
              {onlyOpen
                ? "Alle anzeigen"
                : `Nur offene (${buffet.summary.openItemCount})`}
            </button>
          )}
      </div>

      {notice && (
        <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200">
          {notice}
        </p>
      )}
      {error && (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      )}

      {/* ANSICHT 1: MITBRINGLISTE */}
      {viewMode === "bring" ? (
        <div className="space-y-4">
          {groupedBringItems.length === 0 ? (
            <p className="text-xs text-muted-foreground py-2">
              {onlyOpen
                ? "Alle Positionen sind vollständig abgedeckt!"
                : "Noch keine Mitbring-Positionen angelegt."}
            </p>
          ) : (
            groupedBringItems.map(({ category, items }) => (
              <div key={category} className="space-y-2">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  {BUFFET_CATEGORY_LABELS[category as BuffetCategory]}
                </p>

                <div className="space-y-2">
                  {items.map((item) => {
                    const isCovered =
                      item.quantityNeeded > 0 && item.quantityRemaining <= 0;
                    const priceLabel = item.showOnPriceList
                      ? formatBuffetPrice(item)
                      : null;
                    const isPledging = pledgingItemId === item.id;

                    return (
                      <div
                        key={item.id}
                        data-testid={`buffet-item-${item.id}`}
                        className="rounded-xl border border-border bg-card p-3 space-y-2.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {isCovered ? (
                                <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                              ) : (
                                <Circle className="h-4 w-4 text-amber-500 shrink-0" />
                              )}
                              <span className="font-semibold text-sm text-foreground">
                                {item.title}
                              </span>
                              {item.isExtraItem && (
                                <Badge variant="secondary" className="text-[10px]">
                                  Zusatz
                                </Badge>
                              )}
                            </div>

                            <p className="text-xs text-muted-foreground pl-5.5">
                              {item.quantityNeeded > 0 ? (
                                <>
                                  <span
                                    className={
                                      isCovered
                                        ? "font-medium text-emerald-700 dark:text-emerald-400"
                                        : "font-medium text-foreground"
                                    }
                                  >
                                    {item.quantityCovered} /{" "}
                                    {formatBuffetQuantity(
                                      item.quantityNeeded,
                                      item.unit
                                    )}
                                  </span>
                                  {!isCovered && (
                                    <span>
                                      {" "}
                                      · noch {item.quantityRemaining} offen
                                    </span>
                                  )}
                                </>
                              ) : (
                                <span>Freiwilliger Beitrag</span>
                              )}
                              {priceLabel && (
                                <span className="font-mono"> · {priceLabel}</span>
                              )}
                            </p>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            {!isCovered && item.quantityNeeded > 0 && !isPledging && (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                className="min-h-9 text-xs"
                                onClick={() => startPledge(item)}
                              >
                                <Plus className="h-3.5 w-3.5 text-primary" />
                                Mitbringen
                              </Button>
                            )}

                            {buffet.canManage && (
                              <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                  <Button
                                    type="button"
                                    size="icon"
                                    variant="ghost"
                                    className="h-9 w-9 text-muted-foreground"
                                    aria-label={`Optionen für ${item.title}`}
                                  >
                                    <MoreHorizontal className="h-4 w-4" />
                                  </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end">
                                  <DropdownMenuItem
                                    onSelect={() => {
                                      setEditingItem(item);
                                      setItemDialogExtra(false);
                                      setItemDialogOpen(true);
                                    }}
                                  >
                                    <Pencil className="h-4 w-4 text-muted-foreground" />
                                    <span>Bearbeiten</span>
                                  </DropdownMenuItem>
                                  <DropdownMenuItem
                                    destructive
                                    onSelect={() => setDeleteItemTarget(item)}
                                  >
                                    <Trash2 className="h-4 w-4" />
                                    <span>Löschen</span>
                                  </DropdownMenuItem>
                                </DropdownMenuContent>
                              </DropdownMenu>
                            )}
                          </div>
                        </div>

                        {/* Inline 1-Tap Mitbringen-Formular */}
                        {isPledging && (
                          <div className="rounded-lg border border-primary/30 bg-muted/30 p-2.5 space-y-2">
                            <div className="flex flex-wrap items-center gap-2">
                              {item.quantityRemaining > 1 && (
                                <div className="inline-flex items-center rounded-lg border border-border bg-card">
                                  <button
                                    type="button"
                                    aria-label="Menge verringern"
                                    onClick={() =>
                                      setPledgeQty((q) => Math.max(1, q - 1))
                                    }
                                    className="h-9 w-9 inline-flex items-center justify-center hover:bg-muted rounded-l-lg cursor-pointer"
                                  >
                                    <Minus className="h-3.5 w-3.5" />
                                  </button>
                                  <span className="px-2.5 text-xs font-mono font-bold">
                                    {pledgeQty}
                                  </span>
                                  <button
                                    type="button"
                                    aria-label="Menge erhöhen"
                                    onClick={() =>
                                      setPledgeQty((q) =>
                                        Math.min(item.quantityRemaining, q + 1)
                                      )
                                    }
                                    className="h-9 w-9 inline-flex items-center justify-center hover:bg-muted rounded-r-lg cursor-pointer"
                                  >
                                    <Plus className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              )}
                              <Input
                                aria-label="Notiz zu deinem Beitrag"
                                placeholder="Optional: z. B. Käsekuchen, ohne Nüsse…"
                                value={pledgeNote}
                                onChange={(e) => setPledgeNote(e.target.value)}
                                className="h-9 text-xs flex-1 min-w-[160px]"
                              />
                            </div>
                            <div className="flex justify-end gap-1.5">
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                onClick={() => setPledgingItemId(null)}
                              >
                                Abbrechen
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                disabled={submittingPledge}
                                onClick={() => void handleSubmitPledge(item)}
                              >
                                {submittingPledge && (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                )}
                                Ich bringe{" "}
                                {formatBuffetQuantity(pledgeQty, item.unit)} mit
                              </Button>
                            </div>
                          </div>
                        )}

                        {/* Bestehende Zusagen */}
                        {item.contributions.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 pl-5.5">
                            {item.contributions.map((c) => {
                              const canEditThis = c.isMine || buffet.canManage;
                              return (
                                <div
                                  key={c.id}
                                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 text-xs ${
                                    c.brought
                                      ? "border-emerald-300 bg-emerald-50/70 text-emerald-950 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200"
                                      : c.isMine
                                        ? "border-primary/40 bg-primary/8 text-foreground"
                                        : "border-border bg-muted/40 text-foreground"
                                  }`}
                                >
                                  {canEditThis && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        void handleToggleBrought(c.id, !c.brought)
                                      }
                                      title={
                                        c.brought
                                          ? "Als noch offen markieren"
                                          : "An der Theke als mitgebracht abhaken"
                                      }
                                      className="inline-flex items-center justify-center cursor-pointer"
                                      aria-label={
                                        c.brought
                                          ? `${c.contributorName} abhaken rückgängig`
                                          : `${c.contributorName} als mitgebracht abhaken`
                                      }
                                    >
                                      <Check
                                        className={`h-3.5 w-3.5 ${
                                          c.brought
                                            ? "text-emerald-600 dark:text-emerald-400"
                                            : "text-muted-foreground/50 hover:text-foreground"
                                        }`}
                                      />
                                    </button>
                                  )}
                                  <UserAvatar
                                    src={c.contributorAvatarUrl}
                                    name={c.contributorName}
                                    size="2xs"
                                    decorative
                                  />
                                  <span className="font-medium">
                                    {c.contributorName}
                                  </span>
                                  <span className="font-mono text-muted-foreground">
                                    {c.quantity}×
                                  </span>
                                  {c.note && (
                                    <span className="text-muted-foreground">
                                      ({c.note})
                                    </span>
                                  )}
                                  {canEditThis && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        void handleRemoveContribution(c.id)
                                      }
                                      aria-label={`Zusage von ${c.contributorName} entfernen`}
                                      className="ml-0.5 text-muted-foreground hover:text-destructive cursor-pointer"
                                    >
                                      <X className="h-3 w-3" />
                                    </button>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))
          )}

          {/* Untere dezente Ergänzungs-Aktion */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex flex-wrap gap-2">
              {buffet.canManage ? (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setEditingItem(null);
                    setItemDialogExtra(false);
                    setItemDialogOpen(true);
                  }}
                >
                  <Plus className="h-3.5 w-3.5" />
                  Position hinzufügen
                </Button>
              ) : (
                buffet.allowExtraItems && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setEditingItem(null);
                      setItemDialogExtra(true);
                      setItemDialogOpen(true);
                    }}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Eigenen Beitrag ergänzen
                  </Button>
                )
              )}
            </div>

            {buffet.canSettleCashbox && !buffet.settledAt && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setSettleOpen(true)}
              >
                <Wallet className="h-3.5 w-3.5 text-primary" />
                Einnahmen in Kasse
              </Button>
            )}
          </div>
        </div>
      ) : (
        /* ANSICHT 2: PREISLISTE */
        <div className="space-y-4">
          {groupedPriceListItems.length === 0 ? (
            <p className="text-xs text-muted-foreground py-2">
              Noch keine Positionen für die Preisliste markiert.
            </p>
          ) : (
            <div className="rounded-xl border border-border bg-muted/15 p-4 space-y-4">
              {groupedPriceListItems.map(({ category, items }) => (
                <div key={category} className="space-y-1.5">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground border-b border-border pb-1">
                    {BUFFET_CATEGORY_LABELS[category as BuffetCategory]}
                  </p>
                  <div className="divide-y divide-border/50">
                    {items.map((item) => (
                      <div
                        key={item.id}
                        className="flex items-baseline justify-between gap-3 py-1.5 text-sm"
                      >
                        <div className="min-w-0">
                          <span className="font-medium text-foreground">
                            {item.title}
                          </span>
                          {item.allergenNote && (
                            <span className="ml-1.5 text-xs text-muted-foreground">
                              ({item.allergenNote})
                            </span>
                          )}
                        </div>
                        <span className="font-mono font-bold text-foreground shrink-0">
                          {formatBuffetPrice(item) ?? "–"}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}

              {buffet.priceListFooter && (
                <p className="border-t border-border pt-2.5 text-xs text-muted-foreground">
                  {buffet.priceListFooter}
                </p>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button asChild size="sm" variant="outline">
              <Link href={printHref} target="_blank" rel="noopener noreferrer">
                <Printer className="h-3.5 w-3.5 text-primary" />
                A4-Preisliste drucken
              </Link>
            </Button>

            {buffet.canManage && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => {
                  setEditingItem(null);
                  setItemDialogExtra(false);
                  setItemDialogOpen(true);
                }}
              >
                <Plus className="h-3.5 w-3.5" />
                Preis-Position hinzufügen
              </Button>
            )}
          </div>
        </div>
      )}

      {/* Dialoge */}
      <BuffetItemDialog
        key={`item-dlg-${itemDialogOpen}-${editingItem?.id ?? "new"}-${itemDialogExtra}`}
        open={itemDialogOpen}
        onOpenChange={setItemDialogOpen}
        teamId={teamId}
        eventId={eventId}
        editingItem={editingItem}
        extraMode={itemDialogExtra}
        onSaved={applyUpdatedBuffet}
      />

      {buffet.canSettleCashbox && (
        <BuffetSettleCashboxDialog
          key={`settle-${settleOpen}`}
          open={settleOpen}
          onOpenChange={setSettleOpen}
          teamId={teamId}
          eventId={eventId}
          buffetTitle={buffet.title}
          onSettled={(updated) => {
            applyUpdatedBuffet(updated);
            setNotice("Einnahmen wurden in die Mannschaftskasse gebucht.");
            setTimeout(() => setNotice(null), 4000);
          }}
        />
      )}

      {/* Als Vorlage speichern */}
      <Dialog open={saveTplOpen} onOpenChange={setSaveTplOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Als Buffet-Vorlage speichern</DialogTitle>
            <DialogDescription>
              Speichert die regulären Positionen und Preise dieses Buffets als
              Vorlage für künftige Heimspiele.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveAsTemplate} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="save-tpl-name">Name der Vorlage *</Label>
              <Input
                id="save-tpl-name"
                required
                placeholder="z. B. Standard-Heimspiel, Turnier-Buffet"
                value={saveTplName}
                onChange={(e) => setSaveTplName(e.target.value)}
              />
            </div>
            <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={saveTplDefault}
                onChange={(e) => setSaveTplDefault(e.target.checked)}
                className="h-4 w-4 accent-primary"
              />
              Als Standard-Vorlage festlegen
            </label>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setSaveTplOpen(false)}
              >
                Abbrechen
              </Button>
              <Button type="submit" disabled={savingTpl}>
                {savingTpl && <Loader2 className="h-4 w-4 animate-spin" />}
                Vorlage speichern
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Buffet-Einstellungen */}
      <Dialog open={settingsOpen} onOpenChange={setSettingsOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Buffet-Einstellungen</DialogTitle>
            <DialogDescription>
              Titel, Team-Hinweis und Fußzeile für die gedruckte Preisliste.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveSettings} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="bs-title">Titel *</Label>
              <Input
                id="bs-title"
                required
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="bs-notes">Hinweis fürs Team / Aufbau</Label>
              <Input
                id="bs-notes"
                placeholder="z. B. Aufbau ab 13:15 Uhr im Foyer"
                value={editNotes}
                onChange={(e) => setEditNotes(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="bs-footer">Fußzeile auf der Preisliste</Label>
              <Input
                id="bs-footer"
                placeholder="z. B. Der Erlös kommt der Mannschaftskasse zugute!"
                value={editFooter}
                onChange={(e) => setEditFooter(e.target.value)}
              />
            </div>
            <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={editAllowExtra}
                onChange={(e) => setEditAllowExtra(e.target.checked)}
                className="h-4 w-4 accent-primary"
              />
              Spieler &amp; Eltern dürfen eigene Zusatzbeiträge ergänzen
            </label>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setSettingsOpen(false)}
              >
                Abbrechen
              </Button>
              <Button type="submit" disabled={savingSettings}>
                {savingSettings && <Loader2 className="h-4 w-4 animate-spin" />}
                Speichern
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={deleteItemTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteItemTarget(null);
        }}
        title="Position löschen?"
        description={
          deleteItemTarget
            ? `Position „${deleteItemTarget.title}“ inkl. aller bisherigen Mitbring-Zusagen löschen?`
            : undefined
        }
        confirmLabel="Position löschen"
        onConfirm={handleConfirmDeleteItem}
      />

      <ConfirmDialog
        open={deleteBuffetConfirm}
        onOpenChange={setDeleteBuffetConfirm}
        title="Buffet löschen?"
        description="Dieses Spieltags-Buffet inkl. aller Mitbring-Zusagen endgültig löschen? Gespeicherte Vorlagen bleiben erhalten."
        confirmLabel="Buffet löschen"
        onConfirm={handleConfirmDeleteBuffet}
      />
    </div>
  );
}
