import { z } from "zod";

export const BuffetCategorySchema = z.enum([
  "CAKE_SWEETS",
  "SAVORY",
  "DRINKS",
  "EQUIPMENT",
  "OTHER",
]);
export type BuffetCategory = z.infer<typeof BuffetCategorySchema>;

export const BUFFET_CATEGORY_ORDER: readonly BuffetCategory[] = [
  "CAKE_SWEETS",
  "SAVORY",
  "DRINKS",
  "EQUIPMENT",
  "OTHER",
];

export const BUFFET_CATEGORY_LABELS: Record<BuffetCategory, string> = {
  CAKE_SWEETS: "Kuchen & Süßes",
  SAVORY: "Herzhaftes",
  DRINKS: "Getränke",
  EQUIPMENT: "Ausstattung & Zubehör",
  OTHER: "Sonstiges",
};

const optionalTrimmed = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .transform((v) => (v === "" ? null : v))
    .optional();

export const BuffetItemPayloadSchema = z.object({
  category: BuffetCategorySchema.default("CAKE_SWEETS"),
  title: z
    .string()
    .trim()
    .min(2, "Bezeichnung erforderlich (mind. 2 Zeichen).")
    .max(100),
  unit: optionalTrimmed(30),
  quantityNeeded: z.number().int().min(0).max(500).default(1),
  priceCents: z.number().int().min(0).max(100_000).nullable().optional(),
  priceUnit: optionalTrimmed(30),
  isDonationBased: z.boolean().default(false),
  showOnPriceList: z.boolean().default(true),
  allergenNote: optionalTrimmed(120),
  sortOrder: z.number().int().min(0).max(1000).optional(),
});
export type BuffetItemPayload = z.infer<typeof BuffetItemPayloadSchema>;

export const CreateBuffetTemplateSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Vorlagenname erforderlich (mind. 2 Zeichen).")
    .max(80),
  description: optionalTrimmed(240),
  priceListFooter: optionalTrimmed(240),
  isDefault: z.boolean().default(false),
  useStarterPreset: z.boolean().default(false),
  items: z.array(BuffetItemPayloadSchema).max(100).optional(),
});
export type CreateBuffetTemplateInput = z.infer<
  typeof CreateBuffetTemplateSchema
>;

export const UpdateBuffetTemplateSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  description: optionalTrimmed(240),
  priceListFooter: optionalTrimmed(240),
  isDefault: z.boolean().optional(),
  items: z.array(BuffetItemPayloadSchema).max(100).optional(),
});
export type UpdateBuffetTemplateInput = z.infer<
  typeof UpdateBuffetTemplateSchema
>;

export const CreateEventBuffetSchema = z.object({
  title: z.string().trim().min(2).max(120).optional(),
  notes: optionalTrimmed(500),
  priceListFooter: optionalTrimmed(240),
  allowExtraItems: z.boolean().default(true),
  templateId: z.string().min(1).nullable().optional(),
  useStarterPreset: z.boolean().default(false),
  items: z.array(BuffetItemPayloadSchema).max(100).optional(),
});
export type CreateEventBuffetInput = z.infer<typeof CreateEventBuffetSchema>;

export const UpdateEventBuffetSchema = z.object({
  title: z.string().trim().min(2).max(120).optional(),
  notes: optionalTrimmed(500),
  priceListFooter: optionalTrimmed(240),
  allowExtraItems: z.boolean().optional(),
});
export type UpdateEventBuffetInput = z.infer<typeof UpdateEventBuffetSchema>;

export const SaveBuffetAsTemplateSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Vorlagenname erforderlich (mind. 2 Zeichen).")
    .max(80),
  description: optionalTrimmed(240),
  isDefault: z.boolean().default(false),
  includeExtraItems: z.boolean().default(false),
});
export type SaveBuffetAsTemplateInput = z.infer<
  typeof SaveBuffetAsTemplateSchema
>;

export const CreateBuffetItemSchema = BuffetItemPayloadSchema.extend({
  isExtraItem: z.boolean().optional(),
  initialContributorName: optionalTrimmed(80),
  initialContributionNote: optionalTrimmed(160),
});
export type CreateBuffetItemInput = z.infer<typeof CreateBuffetItemSchema>;

export const UpdateBuffetItemSchema = z.object({
  category: BuffetCategorySchema.optional(),
  title: z.string().trim().min(2).max(100).optional(),
  unit: optionalTrimmed(30),
  quantityNeeded: z.number().int().min(0).max(500).optional(),
  priceCents: z.number().int().min(0).max(100_000).nullable().optional(),
  priceUnit: optionalTrimmed(30),
  isDonationBased: z.boolean().optional(),
  showOnPriceList: z.boolean().optional(),
  allergenNote: optionalTrimmed(120),
  sortOrder: z.number().int().min(0).max(1000).optional(),
});
export type UpdateBuffetItemInput = z.infer<typeof UpdateBuffetItemSchema>;

export const CreateBuffetContributionSchema = z.object({
  quantity: z.number().int().min(1, "Menge muss mind. 1 sein.").max(500).default(1),
  note: optionalTrimmed(160),
  contributorMemberId: z.string().min(1).nullable().optional(),
  contributorName: optionalTrimmed(80),
});
export type CreateBuffetContributionInput = z.infer<
  typeof CreateBuffetContributionSchema
>;

export const UpdateBuffetContributionSchema = z.object({
  quantity: z.number().int().min(1).max(500).optional(),
  note: optionalTrimmed(160),
  brought: z.boolean().optional(),
});
export type UpdateBuffetContributionInput = z.infer<
  typeof UpdateBuffetContributionSchema
>;

export const SettleBuffetCashboxSchema = z.object({
  revenueCents: z
    .number()
    .int()
    .min(50, "Einnahmen müssen mindestens 0,50 € betragen.")
    .max(10_000_000),
  expensesCents: z.number().int().min(0).max(10_000_000).default(0),
  notes: optionalTrimmed(240),
});
export type SettleBuffetCashboxInput = z.infer<
  typeof SettleBuffetCashboxSchema
>;

// ============================================================================
// DTOs
// ============================================================================

export interface BuffetTemplateItemDTO {
  id: string;
  templateId: string;
  category: BuffetCategory;
  title: string;
  unit: string | null;
  quantityNeeded: number;
  priceCents: number | null;
  priceUnit: string | null;
  isDonationBased: boolean;
  showOnPriceList: boolean;
  allergenNote: string | null;
  sortOrder: number;
}

export interface BuffetTemplateDTO {
  id: string;
  clubId: string;
  teamId: string;
  name: string;
  description: string | null;
  priceListFooter: string | null;
  isDefault: boolean;
  items: BuffetTemplateItemDTO[];
  createdAt: string;
  updatedAt: string;
}

export interface BuffetContributionDTO {
  id: string;
  itemId: string;
  contributorUserId: string | null;
  contributorMemberId: string | null;
  contributorName: string;
  contributorAvatarUrl?: string | null;
  quantity: number;
  note: string | null;
  brought: boolean;
  isMine: boolean;
  createdAt: string;
}

export interface EventBuffetItemDTO {
  id: string;
  buffetId: string;
  category: BuffetCategory;
  title: string;
  unit: string | null;
  quantityNeeded: number;
  quantityCovered: number;
  quantityRemaining: number;
  priceCents: number | null;
  priceUnit: string | null;
  isDonationBased: boolean;
  showOnPriceList: boolean;
  isExtraItem: boolean;
  allergenNote: string | null;
  sortOrder: number;
  contributions: BuffetContributionDTO[];
}

export interface EventBuffetSummaryDTO {
  totalItems: number;
  neededItemCount: number;
  coveredItemCount: number;
  openItemCount: number;
  totalNeededUnits: number;
  totalCoveredUnits: number;
  priceListItemCount: number;
  myContributionCount: number;
  broughtCount: number;
  totalContributionCount: number;
}

export interface EventBuffetDTO {
  id: string;
  clubId: string;
  clubName: string;
  clubLogoUrl: string | null;
  teamId: string;
  teamName: string;
  eventId: string;
  eventTitle: string;
  eventStartAt: string;
  eventVenueName: string | null;
  templateId: string | null;
  title: string;
  notes: string | null;
  priceListFooter: string | null;
  allowExtraItems: boolean;
  revenueCents: number | null;
  expensesCents: number | null;
  cashIncomeEntryId: string | null;
  cashExpenseEntryId: string | null;
  settledAt: string | null;
  canManage: boolean;
  canSettleCashbox: boolean;
  items: EventBuffetItemDTO[];
  summary: EventBuffetSummaryDTO;
  createdAt: string;
  updatedAt: string;
}

export interface PersonalBuffetContributionDTO {
  contributionId: string;
  buffetId: string;
  eventId: string;
  eventTitle: string;
  eventStartAt: string;
  buffetTitle: string;
  itemTitle: string;
  unit: string | null;
  quantity: number;
  note: string | null;
  brought: boolean;
}

export interface TeamBuffetsOverviewDTO {
  buffets: EventBuffetDTO[];
  myUpcomingContributions: PersonalBuffetContributionDTO[];
  canManage: boolean;
  canSettleCashbox: boolean;
}
