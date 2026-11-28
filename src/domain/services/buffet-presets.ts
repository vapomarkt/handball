import { formatCentsEur } from "./cashbox-service";
import {
  BUFFET_CATEGORY_LABELS,
  BUFFET_CATEGORY_ORDER,
  type BuffetCategory,
  type BuffetItemPayload,
  type EventBuffetDTO,
  type EventBuffetItemDTO,
  type EventBuffetSummaryDTO,
} from "../schemas/buffet";

export const DEFAULT_PRICE_LIST_FOOTER =
  "Der gesamte Erlös kommt unserer Mannschaftskasse zugute. Vielen Dank für eure Unterstützung!";

/**
 * Handball-Starterset für ein typisches Heimspiel-Buffet.
 * Speisen & Getränke stehen standardmäßig auf der Preisliste,
 * Ausstattung (Servietten, Wechselgeld) nur auf der Mitbringliste.
 */
export const HANDBALL_BUFFET_STARTER_ITEMS: ReadonlyArray<
  Required<
    Pick<
      BuffetItemPayload,
      | "category"
      | "title"
      | "quantityNeeded"
      | "isDonationBased"
      | "showOnPriceList"
      | "sortOrder"
    >
  > & {
    unit: string | null;
    priceCents: number | null;
    priceUnit: string | null;
    allergenNote: string | null;
  }
> = [
  {
    category: "CAKE_SWEETS",
    title: "Kuchen",
    unit: "Kuchen",
    quantityNeeded: 3,
    priceCents: 150,
    priceUnit: "Stück",
    isDonationBased: false,
    showOnPriceList: true,
    allergenNote: null,
    sortOrder: 10,
  },
  {
    category: "SAVORY",
    title: "Belegte Brötchen",
    unit: "Stück",
    quantityNeeded: 20,
    priceCents: 200,
    priceUnit: "Stück",
    isDonationBased: false,
    showOnPriceList: true,
    allergenNote: null,
    sortOrder: 20,
  },
  {
    category: "SAVORY",
    title: "Brezeln",
    unit: "Stück",
    quantityNeeded: 20,
    priceCents: 150,
    priceUnit: "Stück",
    isDonationBased: false,
    showOnPriceList: true,
    allergenNote: null,
    sortOrder: 30,
  },
  {
    category: "DRINKS",
    title: "Kaffee (Kanne + Milch & Zucker)",
    unit: "Kannen",
    quantityNeeded: 2,
    priceCents: 150,
    priceUnit: "Becher",
    isDonationBased: false,
    showOnPriceList: true,
    allergenNote: null,
    sortOrder: 40,
  },
  {
    category: "DRINKS",
    title: "Wasser / Apfelschorle",
    unit: "Kisten",
    quantityNeeded: 2,
    priceCents: 200,
    priceUnit: "Flasche",
    isDonationBased: false,
    showOnPriceList: true,
    allergenNote: null,
    sortOrder: 50,
  },
  {
    category: "EQUIPMENT",
    title: "Servietten, Pappteller & Becher",
    unit: "Paket",
    quantityNeeded: 1,
    priceCents: null,
    priceUnit: null,
    isDonationBased: false,
    showOnPriceList: false,
    allergenNote: null,
    sortOrder: 60,
  },
  {
    category: "EQUIPMENT",
    title: "Wechselgeld (50 €)",
    unit: "Kasse",
    quantityNeeded: 1,
    priceCents: null,
    priceUnit: null,
    isDonationBased: false,
    showOnPriceList: false,
    allergenNote: null,
    sortOrder: 70,
  },
];

export function formatBuffetPrice(item: {
  priceCents: number | null;
  priceUnit: string | null;
  isDonationBased: boolean;
}): string | null {
  if (item.isDonationBased) {
    return item.priceUnit ? `Spende / ${item.priceUnit}` : "auf Spendenbasis";
  }
  if (item.priceCents === null || item.priceCents === undefined) {
    return null;
  }
  if (item.priceCents === 0) {
    return "Gratis";
  }
  const formatted = formatCentsEur(item.priceCents);
  return item.priceUnit ? `${formatted} / ${item.priceUnit}` : formatted;
}

export function formatBuffetQuantity(
  quantity: number,
  unit: string | null | undefined
): string {
  return unit ? `${quantity} ${unit}` : `${quantity}×`;
}

export function sortBuffetItems<
  T extends { category: BuffetCategory; sortOrder: number; title: string },
>(items: readonly T[]): T[] {
  const rank = (c: BuffetCategory) => {
    const idx = BUFFET_CATEGORY_ORDER.indexOf(c);
    return idx === -1 ? 99 : idx;
  };
  return items.slice().sort((a, b) => {
    const catDiff = rank(a.category) - rank(b.category);
    if (catDiff !== 0) return catDiff;
    if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder;
    return a.title.localeCompare(b.title, "de");
  });
}

export function computeBuffetSummary(
  items: readonly EventBuffetItemDTO[]
): EventBuffetSummaryDTO {
  let neededItemCount = 0;
  let coveredItemCount = 0;
  let openItemCount = 0;
  let totalNeededUnits = 0;
  let totalCoveredUnits = 0;
  let priceListItemCount = 0;
  let myContributionCount = 0;
  let broughtCount = 0;
  let totalContributionCount = 0;

  for (const item of items) {
    if (item.showOnPriceList) {
      priceListItemCount += 1;
    }
    if (item.quantityNeeded > 0) {
      neededItemCount += 1;
      totalNeededUnits += item.quantityNeeded;
      totalCoveredUnits += Math.min(item.quantityCovered, item.quantityNeeded);
      if (item.quantityRemaining <= 0) {
        coveredItemCount += 1;
      } else {
        openItemCount += 1;
      }
    }
    for (const c of item.contributions) {
      totalContributionCount += 1;
      if (c.isMine) myContributionCount += 1;
      if (c.brought) broughtCount += 1;
    }
  }

  return {
    totalItems: items.length,
    neededItemCount,
    coveredItemCount,
    openItemCount,
    totalNeededUnits,
    totalCoveredUnits,
    priceListItemCount,
    myContributionCount,
    broughtCount,
    totalContributionCount,
  };
}

/**
 * Erzeugt einen kompakten Text für WhatsApp / Elterngruppen mit allen noch offenen Positionen.
 */
export function buildBuffetShareSummaryText(
  buffet: Pick<EventBuffetDTO, "title" | "eventTitle" | "items" | "summary">,
  eventDateLabel?: string
): string {
  const header = eventDateLabel
    ? `Heimspiel-Buffet (${eventDateLabel}) – ${buffet.title}`
    : `Heimspiel-Buffet – ${buffet.title}`;

  const openItems = sortBuffetItems(
    buffet.items.filter((i) => i.quantityNeeded > 0 && i.quantityRemaining > 0)
  );

  if (openItems.length === 0) {
    return `${header}\nAlle Positionen sind komplett abgedeckt – vielen Dank an alle Helfer!`;
  }

  const lines: string[] = [header, "", "Noch offen:"];
  let lastCategory: BuffetCategory | null = null;
  for (const item of openItems) {
    if (item.category !== lastCategory) {
      lines.push(`\n${BUFFET_CATEGORY_LABELS[item.category]}:`);
      lastCategory = item.category;
    }
    const sameWord =
      item.unit &&
      item.unit.trim().toLowerCase() === item.title.trim().toLowerCase();
    const label = sameWord
      ? `${item.quantityRemaining}× ${item.title}`
      : `${formatBuffetQuantity(item.quantityRemaining, item.unit)} ${item.title}`;
    lines.push(`• ${label}`);
  }
  lines.push("", "Bitte direkt in ThrowOff eintragen, wer etwas mitbringen kann!");
  return lines.join("\n");
}
