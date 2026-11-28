"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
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
  type EventBuffetDTO,
  type EventBuffetItemDTO,
} from "@/domain/schemas/buffet";

interface BuffetItemDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  teamId: string;
  eventId: string;
  editingItem?: EventBuffetItemDTO | null;
  /** Wenn true, trägt sich der Nutzer direkt als Mitbringender ein (Zusatzbeitrag). */
  extraMode?: boolean;
  onSaved: (buffet: EventBuffetDTO) => void;
}

function centsToEuroInput(cents: number | null | undefined): string {
  if (cents === null || cents === undefined) return "";
  return (cents / 100).toFixed(2).replace(".", ",");
}

function parseEuroToCents(raw: string): number | null {
  const cleaned = raw.trim().replace("€", "").replace(",", ".");
  if (!cleaned) return null;
  const val = Number(cleaned);
  if (!Number.isFinite(val) || val < 0) return null;
  return Math.round(val * 100);
}

export function BuffetItemDialog({
  open,
  onOpenChange,
  teamId,
  eventId,
  editingItem = null,
  extraMode = false,
  onSaved,
}: BuffetItemDialogProps) {
  const isEditing = Boolean(editingItem);

  const [category, setCategory] = useState<BuffetCategory>(
    editingItem?.category ?? "CAKE_SWEETS"
  );
  const [title, setTitle] = useState(editingItem?.title ?? "");
  const [unit, setUnit] = useState(editingItem?.unit ?? "");
  const [quantityNeeded, setQuantityNeeded] = useState(
    String(editingItem?.quantityNeeded ?? 1)
  );
  const [showOnPriceList, setShowOnPriceList] = useState(
    editingItem ? editingItem.showOnPriceList : !extraMode
  );
  const [isDonationBased, setIsDonationBased] = useState(
    editingItem?.isDonationBased ?? false
  );
  const [priceEuro, setPriceEuro] = useState(
    centsToEuroInput(editingItem?.priceCents)
  );
  const [priceUnit, setPriceUnit] = useState(editingItem?.priceUnit ?? "");
  const [allergenNote, setAllergenNote] = useState(
    editingItem?.allergenNote ?? ""
  );
  const [contributionNote, setContributionNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);

    try {
      const parsedQty = Math.max(0, Math.round(Number(quantityNeeded) || 0));
      const parsedCents = isDonationBased ? null : parseEuroToCents(priceEuro);

      const url = isEditing
        ? `/api/v1/teams/${encodeURIComponent(teamId)}/events/${encodeURIComponent(eventId)}/buffet/items/${encodeURIComponent(editingItem!.id)}`
        : `/api/v1/teams/${encodeURIComponent(teamId)}/events/${encodeURIComponent(eventId)}/buffet/items`;

      const body: Record<string, unknown> = {
        category,
        title: title.trim(),
        unit: unit.trim() || null,
        quantityNeeded: extraMode ? Math.max(1, parsedQty) : parsedQty,
        showOnPriceList:
          category === "EQUIPMENT" ? false : showOnPriceList,
        isDonationBased,
        priceCents: parsedCents,
        priceUnit: priceUnit.trim() || null,
        allergenNote: allergenNote.trim() || null,
      };

      if (!isEditing && extraMode) {
        body.isExtraItem = true;
        body.initialContributionNote = contributionNote.trim() || null;
      }

      const res = await fetch(url, {
        method: isEditing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error?.message || "Position konnte nicht gespeichert werden.");
        return;
      }
      onSaved(data.buffet);
      onOpenChange(false);
    } catch {
      setError("Netzwerkfehler beim Speichern.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {isEditing
              ? "Position bearbeiten"
              : extraMode
                ? "Eigenen Beitrag ergänzen"
                : "Position hinzufügen"}
          </DialogTitle>
          <DialogDescription>
            {extraMode
              ? "Du ergänzt das Buffet um einen freiwilligen Beitrag und wirst direkt als Mitbringender eingetragen."
              : "Lege Bedarf und optionalen Verkaufspreis für die Theken-Preisliste fest."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="bi-cat">Kategorie</Label>
              <SelectNative
                id="bi-cat"
                value={category}
                onChange={(e) => {
                  const next = e.target.value as BuffetCategory;
                  setCategory(next);
                  if (next === "EQUIPMENT") {
                    setShowOnPriceList(false);
                  }
                }}
              >
                {BUFFET_CATEGORY_ORDER.map((c) => (
                  <option key={c} value={c}>
                    {BUFFET_CATEGORY_LABELS[c]}
                  </option>
                ))}
              </SelectNative>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="bi-title">Bezeichnung *</Label>
              <Input
                id="bi-title"
                required
                placeholder={
                  extraMode
                    ? "z. B. Obstspieße, Nudelsalat"
                    : "z. B. Kuchen, Belegte Brötchen"
                }
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="bi-qty">
                {extraMode ? "Deine Menge *" : "Benötigte Menge"}
              </Label>
              <Input
                id="bi-qty"
                type="number"
                min={extraMode ? 1 : 0}
                max={500}
                value={quantityNeeded}
                onChange={(e) => setQuantityNeeded(e.target.value)}
              />
              {!extraMode && (
                <p className="text-[11px] text-muted-foreground">
                  0 = nur auf der Preisliste (kein Mitbringen nötig)
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="bi-unit">Einheit (optional)</Label>
              <Input
                id="bi-unit"
                placeholder="z. B. Stück, Kuchen, Kisten, Kannen"
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
              />
            </div>
          </div>

          {extraMode ? (
            <div className="space-y-1.5">
              <Label htmlFor="bi-note">Hinweis (optional)</Label>
              <Input
                id="bi-note"
                placeholder="z. B. laktosefrei, ohne Nüsse, vegan"
                value={contributionNote}
                onChange={(e) => setContributionNote(e.target.value)}
              />
            </div>
          ) : (
            <div className="rounded-xl border border-border bg-muted/25 p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="inline-flex items-center gap-2 text-sm font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showOnPriceList}
                    disabled={category === "EQUIPMENT"}
                    onChange={(e) => setShowOnPriceList(e.target.checked)}
                    className="h-4 w-4 accent-primary"
                  />
                  Auf der Preisliste anzeigen
                </label>

                {showOnPriceList && category !== "EQUIPMENT" && (
                  <label className="inline-flex items-center gap-2 text-xs text-muted-foreground cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isDonationBased}
                      onChange={(e) => setIsDonationBased(e.target.checked)}
                      className="h-4 w-4 accent-primary"
                    />
                    Auf Spendenbasis
                  </label>
                )}
              </div>

              {showOnPriceList && category !== "EQUIPMENT" && (
                <>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {!isDonationBased && (
                      <div className="space-y-1">
                        <Label htmlFor="bi-price" className="text-xs">
                          Verkaufspreis (€)
                        </Label>
                        <Input
                          id="bi-price"
                          placeholder="z. B. 1,50"
                          value={priceEuro}
                          onChange={(e) => setPriceEuro(e.target.value)}
                          className="h-9 text-xs font-mono"
                        />
                      </div>
                    )}
                    <div className="space-y-1">
                      <Label htmlFor="bi-punit" className="text-xs">
                        Verkaufseinheit (optional)
                      </Label>
                      <Input
                        id="bi-punit"
                        placeholder="z. B. Stück, Becher, 0,5 l"
                        value={priceUnit}
                        onChange={(e) => setPriceUnit(e.target.value)}
                        className="h-9 text-xs"
                      />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="bi-allergen" className="text-xs">
                      Zusatz- / Allergenhinweis (optional)
                    </Label>
                    <Input
                      id="bi-allergen"
                      placeholder="z. B. vegetarisch, zzgl. 1 € Pfand"
                      value={allergenNote}
                      onChange={(e) => setAllergenNote(e.target.value)}
                      className="h-9 text-xs"
                    />
                  </div>
                </>
              )}
            </div>
          )}

          {error && (
            <p role="alert" className="text-xs text-destructive">
              {error}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Abbrechen
            </Button>
            <Button type="submit" disabled={saving}>
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              {isEditing
                ? "Änderungen speichern"
                : extraMode
                  ? "Beitrag eintragen"
                  : "Position hinzufügen"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
