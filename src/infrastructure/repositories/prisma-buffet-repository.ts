import type {
  BuffetContributionContext,
  BuffetItemContext,
  BuffetRepository,
  BuffetTemplateRecordInput,
  EventBuffetRecordInput,
} from "@/domain/adapters/buffet-repository";
import type {
  BuffetCategory,
  BuffetItemPayload,
  BuffetTemplateDTO,
  EventBuffetDTO,
  EventBuffetItemDTO,
  UpdateBuffetItemInput,
  UpdateEventBuffetInput,
} from "@/domain/schemas/buffet";
import {
  computeBuffetSummary,
  sortBuffetItems,
} from "@/domain/services/buffet-presets";
import { prisma } from "../db/prisma";

const BUFFET_INCLUDE = {
  club: { select: { name: true, logoUrl: true } },
  team: { select: { name: true } },
  event: {
    select: {
      title: true,
      startAt: true,
      venue: { select: { name: true } },
    },
  },
  items: {
    orderBy: [{ sortOrder: "asc" as const }, { createdAt: "asc" as const }],
    include: {
      contributions: {
        include: {
          contributorMember: {
            select: {
              user: { select: { image: true } },
            },
          },
        },
        orderBy: [{ createdAt: "asc" as const }],
      },
    },
  },
};

async function loadContributorAvatarMap(
  rows: Array<{
    items: Array<{
      contributions: Array<{ contributorUserId: string | null }>;
    }>;
  }>
): Promise<Map<string, string | null>> {
  const ids = new Set<string>();
  for (const r of rows) {
    for (const item of r.items) {
      for (const c of item.contributions) {
        if (c.contributorUserId) ids.add(c.contributorUserId);
      }
    }
  }
  if (ids.size === 0) return new Map();
  const users = await prisma.user.findMany({
    where: { id: { in: Array.from(ids) } },
    select: { id: true, image: true },
  });
  return new Map(users.map((u) => [u.id, u.image ?? null]));
}

function mapTemplate(row: {
  id: string;
  clubId: string;
  teamId: string;
  name: string;
  description: string | null;
  priceListFooter: string | null;
  isDefault: boolean;
  createdAt: Date;
  updatedAt: Date;
  items: Array<{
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
  }>;
}): BuffetTemplateDTO {
  return {
    id: row.id,
    clubId: row.clubId,
    teamId: row.teamId,
    name: row.name,
    description: row.description,
    priceListFooter: row.priceListFooter,
    isDefault: row.isDefault,
    items: sortBuffetItems(row.items).map((i) => ({
      id: i.id,
      templateId: i.templateId,
      category: i.category,
      title: i.title,
      unit: i.unit,
      quantityNeeded: i.quantityNeeded,
      priceCents: i.priceCents,
      priceUnit: i.priceUnit,
      isDonationBased: i.isDonationBased,
      showOnPriceList: i.showOnPriceList,
      allergenNote: i.allergenNote,
      sortOrder: i.sortOrder,
    })),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapEventBuffet(
  row: {
    id: string;
    clubId: string;
    teamId: string;
    eventId: string;
    templateId: string | null;
    title: string;
    notes: string | null;
    priceListFooter: string | null;
    allowExtraItems: boolean;
    revenueCents: number | null;
    expensesCents: number | null;
    cashIncomeEntryId: string | null;
    cashExpenseEntryId: string | null;
    settledAt: Date | null;
    createdAt: Date;
    updatedAt: Date;
    club: { name: string; logoUrl: string | null };
    team: { name: string };
    event: { title: string; startAt: Date; venue: { name: string } | null };
    items: Array<{
      id: string;
      buffetId: string;
      category: BuffetCategory;
      title: string;
      unit: string | null;
      quantityNeeded: number;
      priceCents: number | null;
      priceUnit: string | null;
      isDonationBased: boolean;
      showOnPriceList: boolean;
      isExtraItem: boolean;
      allergenNote: string | null;
      sortOrder: number;
      contributions: Array<{
        id: string;
        itemId: string;
        contributorUserId: string | null;
        contributorMemberId: string | null;
        contributorMember: { user: { image: string | null } | null } | null;
        contributorName: string;
        quantity: number;
        note: string | null;
        brought: boolean;
        createdAt: Date;
      }>;
    }>;
  },
  viewerUserId: string,
  viewerMemberIds: string[],
  permissions: { canManage: boolean; canSettleCashbox: boolean },
  avatarMap: Map<string, string | null>
): EventBuffetDTO {
  const memberSet = new Set(viewerMemberIds);
  const items: EventBuffetItemDTO[] = sortBuffetItems(row.items).map((item) => {
    const contributions = item.contributions.map((c) => ({
      id: c.id,
      itemId: c.itemId,
      contributorUserId: c.contributorUserId,
      contributorMemberId: c.contributorMemberId,
      contributorName: c.contributorName,
      contributorAvatarUrl:
        (c.contributorUserId ? avatarMap.get(c.contributorUserId) : null) ??
        c.contributorMember?.user?.image ??
        null,
      quantity: c.quantity,
      note: c.note,
      brought: c.brought,
      isMine:
        c.contributorUserId === viewerUserId ||
        (c.contributorMemberId !== null && memberSet.has(c.contributorMemberId)),
      createdAt: c.createdAt.toISOString(),
    }));
    const quantityCovered = contributions.reduce(
      (sum, c) => sum + c.quantity,
      0
    );
    const quantityRemaining = Math.max(0, item.quantityNeeded - quantityCovered);

    return {
      id: item.id,
      buffetId: item.buffetId,
      category: item.category,
      title: item.title,
      unit: item.unit,
      quantityNeeded: item.quantityNeeded,
      quantityCovered,
      quantityRemaining,
      priceCents: item.priceCents,
      priceUnit: item.priceUnit,
      isDonationBased: item.isDonationBased,
      showOnPriceList: item.showOnPriceList,
      isExtraItem: item.isExtraItem,
      allergenNote: item.allergenNote,
      sortOrder: item.sortOrder,
      contributions,
    };
  });

  const summary = computeBuffetSummary(items);

  return {
    id: row.id,
    clubId: row.clubId,
    clubName: row.club.name,
    clubLogoUrl: row.club.logoUrl,
    teamId: row.teamId,
    teamName: row.team.name,
    eventId: row.eventId,
    eventTitle: row.event.title,
    eventStartAt: row.event.startAt.toISOString(),
    eventVenueName: row.event.venue?.name ?? null,
    templateId: row.templateId,
    title: row.title,
    notes: row.notes,
    priceListFooter: row.priceListFooter,
    allowExtraItems: row.allowExtraItems,
    revenueCents: row.revenueCents,
    expensesCents: row.expensesCents,
    cashIncomeEntryId: row.cashIncomeEntryId,
    cashExpenseEntryId: row.cashExpenseEntryId,
    settledAt: row.settledAt ? row.settledAt.toISOString() : null,
    canManage: permissions.canManage,
    canSettleCashbox: permissions.canSettleCashbox,
    items,
    summary,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export class PrismaBuffetRepository implements BuffetRepository {
  async listTemplatesByTeam(teamId: string): Promise<BuffetTemplateDTO[]> {
    const rows = await prisma.buffetTemplate.findMany({
      where: { teamId },
      include: {
        items: { orderBy: [{ sortOrder: "asc" }] },
      },
      orderBy: [{ isDefault: "desc" }, { name: "asc" }],
    });
    return rows.map(mapTemplate);
  }

  async findTemplateById(
    templateId: string
  ): Promise<BuffetTemplateDTO | null> {
    const row = await prisma.buffetTemplate.findUnique({
      where: { id: templateId },
      include: {
        items: { orderBy: [{ sortOrder: "asc" }] },
      },
    });
    return row ? mapTemplate(row) : null;
  }

  async createTemplate(
    clubId: string,
    teamId: string,
    createdByUserId: string,
    input: BuffetTemplateRecordInput
  ): Promise<BuffetTemplateDTO> {
    const created = await prisma.$transaction(async (tx) => {
      if (input.isDefault) {
        await tx.buffetTemplate.updateMany({
          where: { teamId, isDefault: true },
          data: { isDefault: false },
        });
      }
      return tx.buffetTemplate.create({
        data: {
          clubId,
          teamId,
          name: input.name,
          description: input.description ?? null,
          priceListFooter: input.priceListFooter ?? null,
          isDefault: input.isDefault,
          createdByUserId,
          items: {
            create: input.items.map((item, idx) => ({
              category: item.category,
              title: item.title,
              unit: item.unit ?? null,
              quantityNeeded: item.quantityNeeded,
              priceCents: item.priceCents ?? null,
              priceUnit: item.priceUnit ?? null,
              isDonationBased: item.isDonationBased,
              showOnPriceList: item.showOnPriceList,
              allergenNote: item.allergenNote ?? null,
              sortOrder: item.sortOrder ?? (idx + 1) * 10,
            })),
          },
        },
        include: {
          items: { orderBy: [{ sortOrder: "asc" }] },
        },
      });
    });
    return mapTemplate(created);
  }

  async updateTemplate(
    templateId: string,
    teamId: string,
    input: {
      name?: string;
      description?: string | null;
      priceListFooter?: string | null;
      isDefault?: boolean;
      items?: BuffetItemPayload[];
    }
  ): Promise<BuffetTemplateDTO> {
    const updated = await prisma.$transaction(async (tx) => {
      if (input.isDefault === true) {
        await tx.buffetTemplate.updateMany({
          where: { teamId, isDefault: true, id: { not: templateId } },
          data: { isDefault: false },
        });
      }
      if (input.items !== undefined) {
        await tx.buffetTemplateItem.deleteMany({
          where: { templateId },
        });
      }
      return tx.buffetTemplate.update({
        where: { id: templateId },
        data: {
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.description !== undefined
            ? { description: input.description }
            : {}),
          ...(input.priceListFooter !== undefined
            ? { priceListFooter: input.priceListFooter }
            : {}),
          ...(input.isDefault !== undefined
            ? { isDefault: input.isDefault }
            : {}),
          ...(input.items !== undefined
            ? {
                items: {
                  create: input.items.map((item, idx) => ({
                    category: item.category,
                    title: item.title,
                    unit: item.unit ?? null,
                    quantityNeeded: item.quantityNeeded,
                    priceCents: item.priceCents ?? null,
                    priceUnit: item.priceUnit ?? null,
                    isDonationBased: item.isDonationBased,
                    showOnPriceList: item.showOnPriceList,
                    allergenNote: item.allergenNote ?? null,
                    sortOrder: item.sortOrder ?? (idx + 1) * 10,
                  })),
                },
              }
            : {}),
        },
        include: {
          items: { orderBy: [{ sortOrder: "asc" }] },
        },
      });
    });
    return mapTemplate(updated);
  }

  async deleteTemplate(templateId: string): Promise<void> {
    await prisma.buffetTemplate.delete({ where: { id: templateId } });
  }

  async listBuffetsByTeam(
    teamId: string,
    viewerUserId: string,
    viewerMemberIds: string[],
    permissions: { canManage: boolean; canSettleCashbox: boolean }
  ): Promise<EventBuffetDTO[]> {
    const rows = await prisma.eventBuffet.findMany({
      where: { teamId },
      include: BUFFET_INCLUDE,
      orderBy: [{ event: { startAt: "asc" } }],
    });
    const avatarMap = await loadContributorAvatarMap(rows);
    return rows.map((row) =>
      mapEventBuffet(row, viewerUserId, viewerMemberIds, permissions, avatarMap)
    );
  }

  async findBuffetByEventId(
    eventId: string,
    viewerUserId: string,
    viewerMemberIds: string[],
    permissions: { canManage: boolean; canSettleCashbox: boolean }
  ): Promise<EventBuffetDTO | null> {
    const row = await prisma.eventBuffet.findUnique({
      where: { eventId },
      include: BUFFET_INCLUDE,
    });
    if (!row) return null;
    const avatarMap = await loadContributorAvatarMap([row]);
    return mapEventBuffet(
      row,
      viewerUserId,
      viewerMemberIds,
      permissions,
      avatarMap
    );
  }

  private async findBuffetByIdOrThrow(
    buffetId: string,
    viewerUserId: string,
    viewerMemberIds: string[],
    permissions: { canManage: boolean; canSettleCashbox: boolean }
  ): Promise<EventBuffetDTO> {
    const row = await prisma.eventBuffet.findUniqueOrThrow({
      where: { id: buffetId },
      include: BUFFET_INCLUDE,
    });
    const avatarMap = await loadContributorAvatarMap([row]);
    return mapEventBuffet(
      row,
      viewerUserId,
      viewerMemberIds,
      permissions,
      avatarMap
    );
  }

  async createBuffet(
    input: EventBuffetRecordInput,
    viewerUserId: string,
    viewerMemberIds: string[],
    permissions: { canManage: boolean; canSettleCashbox: boolean }
  ): Promise<EventBuffetDTO> {
    const row = await prisma.eventBuffet.create({
      data: {
        clubId: input.clubId,
        teamId: input.teamId,
        eventId: input.eventId,
        templateId: input.templateId ?? null,
        title: input.title,
        notes: input.notes ?? null,
        priceListFooter: input.priceListFooter ?? null,
        allowExtraItems: input.allowExtraItems,
        createdByUserId: input.createdByUserId,
        items: {
          create: input.items.map((item, idx) => ({
            category: item.category,
            title: item.title,
            unit: item.unit ?? null,
            quantityNeeded: item.quantityNeeded,
            priceCents: item.priceCents ?? null,
            priceUnit: item.priceUnit ?? null,
            isDonationBased: item.isDonationBased,
            showOnPriceList: item.showOnPriceList,
            isExtraItem: false,
            allergenNote: item.allergenNote ?? null,
            sortOrder: item.sortOrder ?? (idx + 1) * 10,
            createdByUserId: input.createdByUserId,
          })),
        },
      },
      include: BUFFET_INCLUDE,
    });
    const avatarMap = await loadContributorAvatarMap([row]);
    return mapEventBuffet(
      row,
      viewerUserId,
      viewerMemberIds,
      permissions,
      avatarMap
    );
  }

  async updateBuffet(
    buffetId: string,
    input: UpdateEventBuffetInput,
    viewerUserId: string,
    viewerMemberIds: string[],
    permissions: { canManage: boolean; canSettleCashbox: boolean }
  ): Promise<EventBuffetDTO> {
    const row = await prisma.eventBuffet.update({
      where: { id: buffetId },
      data: {
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.notes !== undefined ? { notes: input.notes } : {}),
        ...(input.priceListFooter !== undefined
          ? { priceListFooter: input.priceListFooter }
          : {}),
        ...(input.allowExtraItems !== undefined
          ? { allowExtraItems: input.allowExtraItems }
          : {}),
      },
      include: BUFFET_INCLUDE,
    });
    const avatarMap = await loadContributorAvatarMap([row]);
    return mapEventBuffet(
      row,
      viewerUserId,
      viewerMemberIds,
      permissions,
      avatarMap
    );
  }

  async deleteBuffet(buffetId: string): Promise<void> {
    await prisma.eventBuffet.delete({ where: { id: buffetId } });
  }

  async markSettled(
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
  ): Promise<EventBuffetDTO> {
    const row = await prisma.eventBuffet.update({
      where: { id: buffetId },
      data: {
        revenueCents: data.revenueCents,
        expensesCents: data.expensesCents,
        cashIncomeEntryId: data.cashIncomeEntryId,
        cashExpenseEntryId: data.cashExpenseEntryId,
        settledByUserId: data.settledByUserId,
        settledAt: data.settledAt,
      },
      include: BUFFET_INCLUDE,
    });
    const avatarMap = await loadContributorAvatarMap([row]);
    return mapEventBuffet(
      row,
      viewerUserId,
      viewerMemberIds,
      permissions,
      avatarMap
    );
  }

  async findItemContext(itemId: string): Promise<BuffetItemContext | null> {
    const row = await prisma.eventBuffetItem.findUnique({
      where: { id: itemId },
      include: {
        buffet: { select: { id: true, teamId: true, clubId: true, eventId: true } },
        contributions: { select: { quantity: true } },
      },
    });
    if (!row) return null;
    return {
      id: row.id,
      buffetId: row.buffet.id,
      teamId: row.buffet.teamId,
      clubId: row.buffet.clubId,
      eventId: row.buffet.eventId,
      quantityNeeded: row.quantityNeeded,
      quantityCovered: row.contributions.reduce((s, c) => s + c.quantity, 0),
      isExtraItem: row.isExtraItem,
      createdByUserId: row.createdByUserId,
    };
  }

  async addItem(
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
  ): Promise<EventBuffetDTO> {
    await prisma.eventBuffetItem.create({
      data: {
        buffetId,
        category: input.category,
        title: input.title,
        unit: input.unit ?? null,
        quantityNeeded: input.quantityNeeded,
        priceCents: input.priceCents ?? null,
        priceUnit: input.priceUnit ?? null,
        isDonationBased: input.isDonationBased,
        showOnPriceList: input.showOnPriceList,
        isExtraItem: input.isExtraItem,
        allergenNote: input.allergenNote ?? null,
        sortOrder: input.sortOrder,
        createdByUserId: input.createdByUserId,
        ...(input.initialContribution
          ? {
              contributions: {
                create: {
                  contributorUserId: input.initialContribution.contributorUserId,
                  contributorMemberId:
                    input.initialContribution.contributorMemberId,
                  contributorName: input.initialContribution.contributorName,
                  quantity: input.initialContribution.quantity,
                  note: input.initialContribution.note,
                },
              },
            }
          : {}),
      },
    });
    return this.findBuffetByIdOrThrow(
      buffetId,
      viewerUserId,
      viewerMemberIds,
      permissions
    );
  }

  async updateItem(
    itemId: string,
    input: UpdateBuffetItemInput,
    viewerUserId: string,
    viewerMemberIds: string[],
    permissions: { canManage: boolean; canSettleCashbox: boolean }
  ): Promise<EventBuffetDTO> {
    const updated = await prisma.eventBuffetItem.update({
      where: { id: itemId },
      data: {
        ...(input.category !== undefined ? { category: input.category } : {}),
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.unit !== undefined ? { unit: input.unit } : {}),
        ...(input.quantityNeeded !== undefined
          ? { quantityNeeded: input.quantityNeeded }
          : {}),
        ...(input.priceCents !== undefined
          ? { priceCents: input.priceCents }
          : {}),
        ...(input.priceUnit !== undefined
          ? { priceUnit: input.priceUnit }
          : {}),
        ...(input.isDonationBased !== undefined
          ? { isDonationBased: input.isDonationBased }
          : {}),
        ...(input.showOnPriceList !== undefined
          ? { showOnPriceList: input.showOnPriceList }
          : {}),
        ...(input.allergenNote !== undefined
          ? { allergenNote: input.allergenNote }
          : {}),
        ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
      },
      select: { buffetId: true },
    });
    return this.findBuffetByIdOrThrow(
      updated.buffetId,
      viewerUserId,
      viewerMemberIds,
      permissions
    );
  }

  async deleteItem(
    itemId: string,
    viewerUserId: string,
    viewerMemberIds: string[],
    permissions: { canManage: boolean; canSettleCashbox: boolean }
  ): Promise<EventBuffetDTO> {
    const deleted = await prisma.eventBuffetItem.delete({
      where: { id: itemId },
      select: { buffetId: true },
    });
    return this.findBuffetByIdOrThrow(
      deleted.buffetId,
      viewerUserId,
      viewerMemberIds,
      permissions
    );
  }

  async findContributionContext(
    contributionId: string
  ): Promise<BuffetContributionContext | null> {
    const row = await prisma.buffetContribution.findUnique({
      where: { id: contributionId },
      include: {
        item: {
          include: {
            buffet: {
              select: { id: true, teamId: true, clubId: true, eventId: true },
            },
            contributions: { select: { quantity: true } },
          },
        },
      },
    });
    if (!row) return null;
    return {
      id: row.id,
      itemId: row.itemId,
      buffetId: row.item.buffet.id,
      teamId: row.item.buffet.teamId,
      clubId: row.item.buffet.clubId,
      eventId: row.item.buffet.eventId,
      contributorUserId: row.contributorUserId,
      contributorMemberId: row.contributorMemberId,
      quantity: row.quantity,
      itemQuantityNeeded: row.item.quantityNeeded,
      itemQuantityCovered: row.item.contributions.reduce(
        (s, c) => s + c.quantity,
        0
      ),
    };
  }

  async addContribution(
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
  ): Promise<EventBuffetDTO> {
    const item = await prisma.eventBuffetItem.findUniqueOrThrow({
      where: { id: itemId },
      select: { buffetId: true },
    });
    await prisma.buffetContribution.create({
      data: {
        itemId,
        contributorUserId: input.contributorUserId,
        contributorMemberId: input.contributorMemberId,
        contributorName: input.contributorName,
        quantity: input.quantity,
        note: input.note ?? null,
      },
    });
    return this.findBuffetByIdOrThrow(
      item.buffetId,
      viewerUserId,
      viewerMemberIds,
      permissions
    );
  }

  async updateContribution(
    contributionId: string,
    input: {
      quantity?: number;
      note?: string | null;
      brought?: boolean;
    },
    viewerUserId: string,
    viewerMemberIds: string[],
    permissions: { canManage: boolean; canSettleCashbox: boolean }
  ): Promise<EventBuffetDTO> {
    const updated = await prisma.buffetContribution.update({
      where: { id: contributionId },
      data: {
        ...(input.quantity !== undefined ? { quantity: input.quantity } : {}),
        ...(input.note !== undefined ? { note: input.note } : {}),
        ...(input.brought !== undefined ? { brought: input.brought } : {}),
      },
      select: { item: { select: { buffetId: true } } },
    });
    return this.findBuffetByIdOrThrow(
      updated.item.buffetId,
      viewerUserId,
      viewerMemberIds,
      permissions
    );
  }

  async deleteContribution(
    contributionId: string,
    viewerUserId: string,
    viewerMemberIds: string[],
    permissions: { canManage: boolean; canSettleCashbox: boolean }
  ): Promise<EventBuffetDTO> {
    const deleted = await prisma.buffetContribution.delete({
      where: { id: contributionId },
      select: { item: { select: { buffetId: true } } },
    });
    return this.findBuffetByIdOrThrow(
      deleted.item.buffetId,
      viewerUserId,
      viewerMemberIds,
      permissions
    );
  }
}
