import type {
  BuffetCategory,
  BuffetItemPayload,
  BuffetTemplateDTO,
  EventBuffetDTO,
  UpdateBuffetItemInput,
  UpdateEventBuffetInput,
} from "../schemas/buffet";

export interface BuffetTemplateRecordInput {
  name: string;
  description?: string | null;
  priceListFooter?: string | null;
  isDefault: boolean;
  items: BuffetItemPayload[];
}

export interface EventBuffetRecordInput {
  clubId: string;
  teamId: string;
  eventId: string;
  templateId?: string | null;
  title: string;
  notes?: string | null;
  priceListFooter?: string | null;
  allowExtraItems: boolean;
  createdByUserId: string;
  items: BuffetItemPayload[];
}

export interface BuffetItemContext {
  id: string;
  buffetId: string;
  teamId: string;
  clubId: string;
  eventId: string;
  quantityNeeded: number;
  quantityCovered: number;
  isExtraItem: boolean;
  createdByUserId: string | null;
}

export interface BuffetContributionContext {
  id: string;
  itemId: string;
  buffetId: string;
  teamId: string;
  clubId: string;
  eventId: string;
  contributorUserId: string | null;
  contributorMemberId: string | null;
  quantity: number;
  itemQuantityNeeded: number;
  itemQuantityCovered: number;
}

export interface BuffetRepository {
  // Templates
  listTemplatesByTeam(teamId: string): Promise<BuffetTemplateDTO[]>;
  findTemplateById(templateId: string): Promise<BuffetTemplateDTO | null>;
  createTemplate(
    clubId: string,
    teamId: string,
    createdByUserId: string,
    input: BuffetTemplateRecordInput
  ): Promise<BuffetTemplateDTO>;
  updateTemplate(
    templateId: string,
    teamId: string,
    input: {
      name?: string;
      description?: string | null;
      priceListFooter?: string | null;
      isDefault?: boolean;
      items?: BuffetItemPayload[];
    }
  ): Promise<BuffetTemplateDTO>;
  deleteTemplate(templateId: string): Promise<void>;

  // Event Buffets
  listBuffetsByTeam(
    teamId: string,
    viewerUserId: string,
    viewerMemberIds: string[],
    permissions: { canManage: boolean; canSettleCashbox: boolean }
  ): Promise<EventBuffetDTO[]>;
  findBuffetByEventId(
    eventId: string,
    viewerUserId: string,
    viewerMemberIds: string[],
    permissions: { canManage: boolean; canSettleCashbox: boolean }
  ): Promise<EventBuffetDTO | null>;
  createBuffet(
    input: EventBuffetRecordInput,
    viewerUserId: string,
    viewerMemberIds: string[],
    permissions: { canManage: boolean; canSettleCashbox: boolean }
  ): Promise<EventBuffetDTO>;
  updateBuffet(
    buffetId: string,
    input: UpdateEventBuffetInput,
    viewerUserId: string,
    viewerMemberIds: string[],
    permissions: { canManage: boolean; canSettleCashbox: boolean }
  ): Promise<EventBuffetDTO>;
  deleteBuffet(buffetId: string): Promise<void>;
  markSettled(
    buffetId: string,
    data: {
      revenueCents: number;
      expensesCents: number;
      cashIncomeEntryId: string;
      cashExpenseEntryId: string | null;
      settledByUserId: string;
      settledAt: Date;
    },
    viewerUserId: string,
    viewerMemberIds: string[],
    permissions: { canManage: boolean; canSettleCashbox: boolean }
  ): Promise<EventBuffetDTO>;

  // Items
  findItemContext(itemId: string): Promise<BuffetItemContext | null>;
  addItem(
    buffetId: string,
    input: {
      category: BuffetCategory;
      title: string;
      unit?: string | null;
      quantityNeeded: number;
      priceCents?: number | null;
      priceUnit?: string | null;
      isDonationBased: boolean;
      showOnPriceList: boolean;
      isExtraItem: boolean;
      allergenNote?: string | null;
      sortOrder: number;
      createdByUserId: string;
      initialContribution?: {
        contributorUserId: string | null;
        contributorMemberId: string | null;
        contributorName: string;
        quantity: number;
        note: string | null;
      };
    },
    viewerUserId: string,
    viewerMemberIds: string[],
    permissions: { canManage: boolean; canSettleCashbox: boolean }
  ): Promise<EventBuffetDTO>;
  updateItem(
    itemId: string,
    input: UpdateBuffetItemInput,
    viewerUserId: string,
    viewerMemberIds: string[],
    permissions: { canManage: boolean; canSettleCashbox: boolean }
  ): Promise<EventBuffetDTO>;
  deleteItem(
    itemId: string,
    viewerUserId: string,
    viewerMemberIds: string[],
    permissions: { canManage: boolean; canSettleCashbox: boolean }
  ): Promise<EventBuffetDTO>;

  // Contributions
  findContributionContext(
    contributionId: string
  ): Promise<BuffetContributionContext | null>;
  addContribution(
    itemId: string,
    input: {
      contributorUserId: string | null;
      contributorMemberId: string | null;
      contributorName: string;
      quantity: number;
      note?: string | null;
    },
    viewerUserId: string,
    viewerMemberIds: string[],
    permissions: { canManage: boolean; canSettleCashbox: boolean }
  ): Promise<EventBuffetDTO>;
  updateContribution(
    contributionId: string,
    input: {
      quantity?: number;
      note?: string | null;
      brought?: boolean;
    },
    viewerUserId: string,
    viewerMemberIds: string[],
    permissions: { canManage: boolean; canSettleCashbox: boolean }
  ): Promise<EventBuffetDTO>;
  deleteContribution(
    contributionId: string,
    viewerUserId: string,
    viewerMemberIds: string[],
    permissions: { canManage: boolean; canSettleCashbox: boolean }
  ): Promise<EventBuffetDTO>;
}
