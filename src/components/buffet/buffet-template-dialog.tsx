"use client";

import { useState } from "react";
import {
  Loader2,
  Pencil,
  Plus,
  Sparkles,
  Star,
  Trash2,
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SelectNative } from "@/components/ui/select-native";
import {
  BUFFET_CATEGORY_LABELS,
  BUFFET_CATEGORY_ORDER,
  type BuffetCategory,
  type BuffetTemplateDTO,
} from "@/domain/schemas/buffet";
import {
  DEFAULT_PRICE_LIST_FOOTER,
  HANDBALL_BUFFET_STARTER_ITEMS,
  formatBuffetPrice,
} from "@/domain/services/buffet-presets";

interface BuffetTemplateDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  teamId: string;
  templates: BuffetTemplateDTO[];
  onChanged: () => Promise<void> | void;
}

interface EditableItemRow {
  localId: string;
  category: BuffetCategory;
  title: string;
  unit: string;
  quantityNeeded: string;
  priceEuro: string;
  priceUnit: string;
  isDonationBased: boolean;
  showOnPriceList: boolean;
  allergenNote: string;
}

function makeEmptyRow(): EditableItemRow {
  return {
    localId: `row-${Math.random().toString(36).slice(2, 9)}`,
    category: "CAKE_SWEETS",
    title: "",
    unit: "",
    quantityNeeded: "1",
    priceEuro: "",
    priceUnit: "",
    isDonationBased: false,
    showOnPriceList: true,
    allergenNote: "",
  };
}

function centsToStr(cents: number | null): string {
  if (cents === null) return "";
  return (cents / 100).toFixed(2).replace(".", ",");
}

function strToCents(raw: string): number | null {
  const cleaned = raw.trim().replace("€", "").replace(",", ".");
  if (!cleaned) return null;
  const val = Number(cleaned);
  if (!Number.isFinite(val) || val < 0) return null;
  return Math.round(val * 100);
}

export function BuffetTemplateDialog({
  open,
  onOpenChange,
  teamId,
  templates,
  onChanged,
}: BuffetTemplateDialogProps) {
  const [mode, setMode] = useState<"list" | "edit">("list");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [priceListFooter, setPriceListFooter] = useState(
    DEFAULT_PRICE_LIST_FOOTER
  );
  const [isDefault, setIsDefault] = useState(false);
  const [rows, setRows] = useState<EditableItemRow[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<BuffetTemplateDTO | null>(
    null
  );

  function startNew(withStarter: boolean) {
    setEditingId(null);
    setName(withStarter ? "Standard-Heimspiel" : "");
    setDescription(
      withStarter
        ? "Typisches Handball-Heimspiel mit Kuchen, Brötchen, Getränken und Zubehör."
        : ""
    );
    setPriceListFooter(DEFAULT_PRICE_LIST_FOOTER);
    setIsDefault(templates.length === 0);
    setRows(
      withStarter
        ? HANDBALL_BUFFET_STARTER_ITEMS.map((item, idx) => ({
            localId: `starter-${idx}`,
            category: item.category,
            title: item.title,
            unit: item.unit ?? "",
            quantityNeeded: String(item.quantityNeeded),
            priceEuro: centsToStr(item.priceCents),
            priceUnit: item.priceUnit ?? "",
            isDonationBased: item.isDonationBased,
            showOnPriceList: item.showOnPriceList,
            allergenNote: item.allergenNote ?? "",
          }))
        : [makeEmptyRow()]
    );
    setError(null);
    setMode("edit");
  }

  function startEdit(tpl: BuffetTemplateDTO) {
    setEditingId(tpl.id);
    setName(tpl.name);
    setDescription(tpl.description ?? "");
    setPriceListFooter(tpl.priceListFooter ?? "");
    setIsDefault(tpl.isDefault);
    setRows(
      tpl.items.length > 0
        ? tpl.items.map((item) => ({
            localId: item.id,
            category: item.category,
            title: item.title,
            unit: item.unit ?? "",
            quantityNeeded: String(item.quantityNeeded),
            priceEuro: centsToStr(item.priceCents),
            priceUnit: item.priceUnit ?? "",
            isDonationBased: item.isDonationBased,
            showOnPriceList: item.showOnPriceList,
            allergenNote: item.allergenNote ?? "",
          }))
        : [makeEmptyRow()]
    );
    setError(null);
    setMode("edit");
  }

  function updateRow(localId: string, patch: Partial<EditableItemRow>) {
    setRows((prev) =>
      prev.map((r) => (r.localId === localId ? { ...r, ...patch } : r))
    );
  }

  function removeRow(localId: string) {
    setRows((prev) => prev.filter((r) => r.localId !== localId));
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);

    const validItems = rows
      .filter((r) => r.title.trim().length >= 2)
      .map((r, idx) => ({
        category: r.category,
        title: r.title.trim(),
        unit: r.unit.trim() || null,
        quantityNeeded: Math.max(0, Math.round(Number(r.quantityNeeded) || 0)),
        priceCents: r.isDonationBased ? null : strToCents(r.priceEuro),
        priceUnit: r.priceUnit.trim() || null,
        isDonationBased: r.isDonationBased,
        showOnPriceList:
          r.category === "EQUIPMENT" ? false : r.showOnPriceList,
        allergenNote: r.allergenNote.trim() || null,
        sortOrder: (idx + 1) * 10,
      }));

    try {
      const url = editingId
        ? `/api/v1/teams/${encodeURIComponent(teamId)}/buffet-templates/${encodeURIComponent(editingId)}`
        : `/api/v1/teams/${encodeURIComponent(teamId)}/buffet-templates`;
      const res = await fetch(url, {
        method: editingId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          description: description.trim() || null,
          priceListFooter: priceListFooter.trim() || null,
          isDefault,
          items: validItems,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error?.message || "Vorlage konnte nicht gespeichert werden.");
        return;
      }
      await onChanged();
      setMode("list");
    } catch {
      setError("Netzwerkfehler beim Speichern der Vorlage.");
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    const res = await fetch(
      `/api/v1/teams/${encodeURIComponent(teamId)}/buffet-templates/${encodeURIComponent(deleteTarget.id)}`,
      { method: "DELETE" }
    );
    if (res.ok) {
      await onChanged();
    }
  }

  return (
    <>
      <Dialog
        open={open}
        onOpenChange={(next) => {
          if (!next) setMode("list");
          onOpenChange(next);
        }}
      >
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>
              {mode === "list"
                ? "Buffet-Vorlagen"
                : editingId
                  ? "Vorlage bearbeiten"
                  : "Neue Buffet-Vorlage"}
            </DialogTitle>
            <DialogDescription>
              {mode === "list"
                ? "Wiederverwendbare Standard-Listen für eure Heimspiele – mit Mengen und Theken-Preisen."
                : "Änderungen an einer Vorlage gelten für künftige Buffets und verändern laufende Spieltage nicht."}
            </DialogDescription>
          </DialogHeader>

          {mode === "list" ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <Button size="sm" onClick={() => startNew(templates.length === 0)}>
                  <Plus className="h-4 w-4" />
                  Neue Vorlage
                </Button>
                {templates.length > 0 && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => startNew(true)}
                  >
                    <Sparkles className="h-3.5 w-3.5 text-primary" />
                    Mit Handball-Starterset
                  </Button>
                )}
              </div>

              {templates.length === 0 ? (
                <div className="rounded-xl border border-dashed border-border p-6 text-center space-y-2.5">
                  <p className="text-sm font-semibold">
                    Noch keine Buffet-Vorlage gespeichert
                  </p>
                  <p className="text-xs text-muted-foreground max-w-md mx-auto">
                    Starte mit dem bewährten Handball-Starterset (Kuchen,
                    Brötchen, Brezeln, Kaffee, Getränke, Zubehör) und passe
                    Mengen &amp; Preise nach Bedarf an.
                  </p>
                  <Button size="sm" onClick={() => startNew(true)}>
                    <Sparkles className="h-4 w-4" />
                    Standard-Heimspiel anlegen
                  </Button>
                </div>
              ) : (
                <div className="space-y-2.5 max-h-[60vh] overflow-y-auto pr-1">
                  {templates.map((tpl) => (
                    <div
                      key={tpl.id}
                      className="rounded-xl border border-border p-3.5 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="font-bold text-sm">{tpl.name}</p>
                            {tpl.isDefault && (
                              <Badge variant="fit" className="gap-1">
                                <Star className="h-3 w-3" />
                                Standard
                              </Badge>
                            )}
                            <Badge variant="secondary">
                              {tpl.items.length} Positionen
                            </Badge>
                          </div>
                          {tpl.description && (
                            <p className="text-xs text-muted-foreground">
                              {tpl.description}
                            </p>
                          )}
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => startEdit(tpl)}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            Bearbeiten
                          </Button>
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            className="h-8 w-8 text-muted-foreground hover:text-destructive"
                            aria-label={`Vorlage ${tpl.name} löschen`}
                            onClick={() => setDeleteTarget(tpl)}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </div>

                      {tpl.items.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {tpl.items.slice(0, 8).map((item) => {
                            const price = item.showOnPriceList
                              ? formatBuffetPrice(item)
                              : null;
                            return (
                              <span
                                key={item.id}
                                className="inline-flex items-center gap-1 rounded-md bg-muted px-2 py-0.5 text-[11px] text-muted-foreground"
                              >
                                <span className="font-medium text-foreground">
                                  {item.quantityNeeded > 0
                                    ? `${item.quantityNeeded}× `
                                    : ""}
                                  {item.title}
                                </span>
                                {price && (
                                  <span className="font-mono">· {price}</span>
                                )}
                              </span>
                            );
                          })}
                          {tpl.items.length > 8 && (
                            <span className="text-[11px] text-muted-foreground self-center">
                              +{tpl.items.length - 8} weitere
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <form onSubmit={handleSave} className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="tpl-name">Vorlagenname *</Label>
                  <Input
                    id="tpl-name"
                    required
                    placeholder="z. B. Standard-Heimspiel"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="tpl-desc">Kurzbeschreibung</Label>
                  <Input
                    id="tpl-desc"
                    placeholder="z. B. Für reguläre Jugend-Heimspiele"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="tpl-footer">
                  Fußzeile auf der gedruckten Preisliste (optional)
                </Label>
                <Input
                  id="tpl-footer"
                  placeholder="z. B. Der Erlös kommt der Mannschaftskasse zugute!"
                  value={priceListFooter}
                  onChange={(e) => setPriceListFooter(e.target.value)}
                />
              </div>

              <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={isDefault}
                  onChange={(e) => setIsDefault(e.target.checked)}
                  className="h-4 w-4 accent-primary"
                />
                Als Standard-Vorlage vorauswählen
              </label>

              {/* Positionen */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <Label>Positionen ({rows.length})</Label>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setRows((prev) => [...prev, makeEmptyRow()])}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Zeile hinzufügen
                  </Button>
                </div>

                <div className="space-y-2.5 max-h-[38vh] overflow-y-auto pr-1">
                  {rows.map((row) => (
                    <div
                      key={row.localId}
                      className="rounded-xl border border-border bg-muted/20 p-3 space-y-2"
                    >
                      <div className="grid gap-2 sm:grid-cols-12">
                        <div className="sm:col-span-4">
                          <SelectNative
                            aria-label="Kategorie"
                            value={row.category}
                            onChange={(e) => {
                              const next = e.target.value as BuffetCategory;
                              updateRow(row.localId, {
                                category: next,
                                ...(next === "EQUIPMENT"
                                  ? { showOnPriceList: false }
                                  : {}),
                              });
                            }}
                            className="h-9 text-xs"
                          >
                            {BUFFET_CATEGORY_ORDER.map((c) => (
                              <option key={c} value={c}>
                                {BUFFET_CATEGORY_LABELS[c]}
                              </option>
                            ))}
                          </SelectNative>
                        </div>
                        <div className="sm:col-span-5">
                          <Input
                            aria-label="Bezeichnung"
                            placeholder="Artikel (z. B. Kuchen)"
                            value={row.title}
                            onChange={(e) =>
                              updateRow(row.localId, { title: e.target.value })
                            }
                            className="h-9 text-xs"
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <Input
                            aria-label="Menge"
                            type="number"
                            min={0}
                            max={500}
                            placeholder="Anz."
                            value={row.quantityNeeded}
                            onChange={(e) =>
                              updateRow(row.localId, {
                                quantityNeeded: e.target.value,
                              })
                            }
                            className="h-9 text-xs font-mono"
                          />
                        </div>
                        <div className="sm:col-span-1 flex justify-end">
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            aria-label="Zeile entfernen"
                            className="h-9 w-9 text-muted-foreground hover:text-destructive"
                            onClick={() => removeRow(row.localId)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </div>

                      <div className="grid gap-2 sm:grid-cols-12 items-center">
                        <div className="sm:col-span-3">
                          <Input
                            aria-label="Einheit"
                            placeholder="Einheit (Kuchen)"
                            value={row.unit}
                            onChange={(e) =>
                              updateRow(row.localId, { unit: e.target.value })
                            }
                            className="h-8 text-xs"
                          />
                        </div>
                        <div className="sm:col-span-3">
                          <Input
                            aria-label="Preis in Euro"
                            placeholder="Preis € (1,50)"
                            disabled={
                              !row.showOnPriceList ||
                              row.isDonationBased ||
                              row.category === "EQUIPMENT"
                            }
                            value={row.priceEuro}
                            onChange={(e) =>
                              updateRow(row.localId, {
                                priceEuro: e.target.value,
                              })
                            }
                            className="h-8 text-xs font-mono"
                          />
                        </div>
                        <div className="sm:col-span-3">
                          <Input
                            aria-label="Verkaufseinheit"
                            placeholder="je Stück / Becher"
                            disabled={
                              !row.showOnPriceList ||
                              row.category === "EQUIPMENT"
                            }
                            value={row.priceUnit}
                            onChange={(e) =>
                              updateRow(row.localId, {
                                priceUnit: e.target.value,
                              })
                            }
                            className="h-8 text-xs"
                          />
                        </div>
                        <div className="sm:col-span-3 flex flex-wrap items-center gap-2 text-[11px]">
                          <label className="inline-flex items-center gap-1 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={row.showOnPriceList}
                              disabled={row.category === "EQUIPMENT"}
                              onChange={(e) =>
                                updateRow(row.localId, {
                                  showOnPriceList: e.target.checked,
                                })
                              }
                              className="accent-primary"
                            />
                            Preisliste
                          </label>
                          {row.showOnPriceList && row.category !== "EQUIPMENT" && (
                            <label className="inline-flex items-center gap-1 cursor-pointer text-muted-foreground">
                              <input
                                type="checkbox"
                                checked={row.isDonationBased}
                                onChange={(e) =>
                                  updateRow(row.localId, {
                                    isDonationBased: e.target.checked,
                                  })
                                }
                                className="accent-primary"
                              />
                              Spende
                            </label>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {error && (
                <p role="alert" className="text-xs text-destructive">
                  {error}
                </p>
              )}

              <div className="flex justify-between gap-2 pt-1">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setMode("list")}
                >
                  Zurück
                </Button>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => onOpenChange(false)}
                  >
                    Abbrechen
                  </Button>
                  <Button type="submit" disabled={saving}>
                    {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                    Vorlage speichern
                  </Button>
                </div>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(next) => {
          if (!next) setDeleteTarget(null);
        }}
        title="Vorlage löschen?"
        description={
          deleteTarget
            ? `Vorlage „${deleteTarget.name}“ wirklich löschen? Bestehende Spieltags-Buffets bleiben erhalten.`
            : undefined
        }
        confirmLabel="Vorlage löschen"
        onConfirm={handleConfirmDelete}
      />
    </>
  );
}
