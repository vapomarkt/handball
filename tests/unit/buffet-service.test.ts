import { describe, expect, it } from "vitest";
import type {
  BuffetContributionContext,
  BuffetItemContext,
  BuffetRepository,
  BuffetTemplateRecordInput,
  EventBuffetRecordInput,
} from "@/domain/adapters/buffet-repository";
import type { EventRepository } from "@/domain/adapters/event-repositories";
import type { CashboxRepository } from "@/domain/adapters/m5-repositories";
import type {
  MemberRepository,
  TeamRecord,
  TeamRepository,
} from "@/domain/adapters/repositories";
import { DomainError } from "@/domain/errors";
import type { ViewerContext } from "@/domain/policies/rbac";
import type {
  BuffetCategory,
  BuffetItemPayload,
  BuffetTemplateDTO,
  EventBuffetDTO,
  EventBuffetItemDTO,
  UpdateBuffetItemInput,
  UpdateEventBuffetInput,
} from "@/domain/schemas/buffet";
import type {
  CashEntryStatus,
  CreateCashEntryInput,
  TeamCashEntryDTO,
} from "@/domain/schemas/community";
import type { EventEntity } from "@/domain/schemas/event";
import type { TeamMemberEntity } from "@/domain/schemas/member";
import {
  buildBuffetShareSummaryText,
  computeBuffetSummary,
  formatBuffetPrice,
  HANDBALL_BUFFET_STARTER_ITEMS,
  sortBuffetItems,
} from "@/domain/services/buffet-presets";
import { BuffetService } from "@/domain/services/buffet-service";

// ============================================================================
// In-Memory Fakes für schnelle, deterministische Domain-Unit-Tests
// ============================================================================

const CLUB_ID = "club-1";
const TEAM_ID = "team-1";
const EVENT_ID = "event-home-1";

function makeTeam(): TeamRecord {
  return {
    id: TEAM_ID,
    clubId: CLUB_ID,
    seasonId: "season-1",
    name: "mD-Jugend",
    category: "Jugend",
    gender: "MALE",
    leagueName: "Regionsliga",
  };
}

function makeEvent(): EventEntity {
  const startAt = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000);
  return {
    id: EVENT_ID,
    clubId: CLUB_ID,
    teamId: TEAM_ID,
    recurrenceId: null,
    venueId: "venue-1",
    venue: {
      id: "venue-1",
      clubId: CLUB_ID,
      name: "Sporthalle Nord",
      address: null,
      mapsUrl: null,
      latitude: null,
      longitude: null,
      resinPolicy: "RESIN_FORBIDDEN",
      notes: null,
    },
    type: "MATCH",
    title: "Heimspiel vs. TSV Muster",
    description: null,
    startAt,
    endAt: null,
    meetingAt: null,
    rsvpDeadlineAt: null,
    requireDeclineReason: false,
    isCancelled: false,
    matchDetails: {
      id: "md-1",
      eventId: EVENT_ID,
      opponentName: "TSV Muster",
      isHome: true,
      throwOffAt: startAt.toISOString(),
      jerseyColor: null,
      jerseySetId: null,
      jerseySet: null,
      refereeNote: null,
      nominatedMemberIds: [],
      homeScoreHalf: null,
      awayScoreHalf: null,
      homeScoreFull: null,
      awayScoreFull: null,
      scoreManuallyEdited: false,
      officialHomeScoreHalf: null,
      officialAwayScoreHalf: null,
      officialHomeScoreFull: null,
      officialAwayScoreFull: null,
    },
    attendances: [],
  };
}

function makeViewer(opts: {
  userId: string;
  name: string;
  role?: "COACH" | "TREASURER" | "PLAYER" | "PARENT" | "HELPER";
  memberId?: string;
  linkedChildTeamIds?: string[];
  linkedChildMemberIds?: string[];
}): ViewerContext {
  return {
    userId: opts.userId,
    email: `${opts.userId}@example.com`,
    name: opts.name,
    memberships: opts.role
      ? [
          {
            memberId: opts.memberId ?? `member-${opts.userId}`,
            clubId: CLUB_ID,
            teamId: TEAM_ID,
            role: opts.role,
            roles: [opts.role],
          },
        ]
      : [],
    linkedChildMemberIds: opts.linkedChildMemberIds ?? [],
    linkedChildTeamIds: opts.linkedChildTeamIds ?? [],
  };
}

class InMemoryBuffetRepo implements BuffetRepository {
  private seq = 1;
  templates: BuffetTemplateDTO[] = [];
  buffets: Array<{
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
    settledAt: string | null;
    createdAt: string;
    updatedAt: string;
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
      createdByUserId: string | null;
      contributions: Array<{
        id: string;
        itemId: string;
        contributorUserId: string | null;
        contributorMemberId: string | null;
        contributorName: string;
        quantity: number;
        note: string | null;
        brought: boolean;
        createdAt: string;
      }>;
    }>;
  }> = [];

  private nextId(prefix: string) {
    return `${prefix}-${this.seq++}`;
  }

  private toDTO(
    b: (typeof this.buffets)[number],
    viewerUserId: string,
    viewerMemberIds: string[],
    perms: { canManage: boolean; canSettleCashbox: boolean }
  ): EventBuffetDTO {
    const ev = makeEvent();
    const memberSet = new Set(viewerMemberIds);
    const items: EventBuffetItemDTO[] = sortBuffetItems(b.items).map((item) => {
      const contributions = item.contributions.map((c) => ({
        ...c,
        isMine:
          c.contributorUserId === viewerUserId ||
          (c.contributorMemberId !== null &&
            memberSet.has(c.contributorMemberId)),
      }));
      const quantityCovered = contributions.reduce((s, c) => s + c.quantity, 0);
      return {
        id: item.id,
        buffetId: item.buffetId,
        category: item.category,
        title: item.title,
        unit: item.unit,
        quantityNeeded: item.quantityNeeded,
        quantityCovered,
        quantityRemaining: Math.max(0, item.quantityNeeded - quantityCovered),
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
    return {
      id: b.id,
      clubId: b.clubId,
      clubName: "TV Muster",
      clubLogoUrl: null,
      teamId: b.teamId,
      teamName: "mD-Jugend",
      eventId: b.eventId,
      eventTitle: ev.title,
      eventStartAt: ev.startAt.toISOString(),
      eventVenueName: ev.venue?.name ?? null,
      templateId: b.templateId,
      title: b.title,
      notes: b.notes,
      priceListFooter: b.priceListFooter,
      allowExtraItems: b.allowExtraItems,
      revenueCents: b.revenueCents,
      expensesCents: b.expensesCents,
      cashIncomeEntryId: b.cashIncomeEntryId,
      cashExpenseEntryId: b.cashExpenseEntryId,
      settledAt: b.settledAt,
      canManage: perms.canManage,
      canSettleCashbox: perms.canSettleCashbox,
      items,
      summary: computeBuffetSummary(items),
      createdAt: b.createdAt,
      updatedAt: b.updatedAt,
    };
  }

  async listTemplatesByTeam(teamId: string): Promise<BuffetTemplateDTO[]> {
    return this.templates.filter((t) => t.teamId === teamId);
  }
  async findTemplateById(id: string): Promise<BuffetTemplateDTO | null> {
    return this.templates.find((t) => t.id === id) ?? null;
  }
  async createTemplate(
    clubId: string,
    teamId: string,
    _userId: string,
    input: BuffetTemplateRecordInput
  ): Promise<BuffetTemplateDTO> {
    if (input.isDefault) {
      for (const t of this.templates) {
        if (t.teamId === teamId) t.isDefault = false;
      }
    }
    const id = this.nextId("tpl");
    const now = new Date().toISOString();
    const tpl: BuffetTemplateDTO = {
      id,
      clubId,
      teamId,
      name: input.name,
      description: input.description ?? null,
      priceListFooter: input.priceListFooter ?? null,
      isDefault: input.isDefault,
      items: input.items.map((item, idx) => ({
        id: this.nextId("ti"),
        templateId: id,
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
      createdAt: now,
      updatedAt: now,
    };
    this.templates.push(tpl);
    return tpl;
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
    const tpl = this.templates.find((t) => t.id === templateId)!;
    if (input.isDefault) {
      for (const t of this.templates) {
        if (t.teamId === teamId) t.isDefault = false;
      }
    }
    if (input.name !== undefined) tpl.name = input.name;
    if (input.description !== undefined) tpl.description = input.description;
    if (input.priceListFooter !== undefined)
      tpl.priceListFooter = input.priceListFooter;
    if (input.isDefault !== undefined) tpl.isDefault = input.isDefault;
    if (input.items !== undefined) {
      tpl.items = input.items.map((item, idx) => ({
        id: this.nextId("ti"),
        templateId,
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
      }));
    }
    return tpl;
  }
  async deleteTemplate(templateId: string): Promise<void> {
    this.templates = this.templates.filter((t) => t.id !== templateId);
  }
  async listBuffetsByTeam(
    teamId: string,
    viewerUserId: string,
    viewerMemberIds: string[],
    perms: { canManage: boolean; canSettleCashbox: boolean }
  ): Promise<EventBuffetDTO[]> {
    return this.buffets
      .filter((b) => b.teamId === teamId)
      .map((b) => this.toDTO(b, viewerUserId, viewerMemberIds, perms));
  }
  async findBuffetByEventId(
    eventId: string,
    viewerUserId: string,
    viewerMemberIds: string[],
    perms: { canManage: boolean; canSettleCashbox: boolean }
  ): Promise<EventBuffetDTO | null> {
    const b = this.buffets.find((x) => x.eventId === eventId);
    return b ? this.toDTO(b, viewerUserId, viewerMemberIds, perms) : null;
  }
  async createBuffet(
    input: EventBuffetRecordInput,
    viewerUserId: string,
    viewerMemberIds: string[],
    perms: { canManage: boolean; canSettleCashbox: boolean }
  ): Promise<EventBuffetDTO> {
    const id = this.nextId("buf");
    const now = new Date().toISOString();
    const row = {
      id,
      clubId: input.clubId,
      teamId: input.teamId,
      eventId: input.eventId,
      templateId: input.templateId ?? null,
      title: input.title,
      notes: input.notes ?? null,
      priceListFooter: input.priceListFooter ?? null,
      allowExtraItems: input.allowExtraItems,
      revenueCents: null,
      expensesCents: null,
      cashIncomeEntryId: null,
      cashExpenseEntryId: null,
      settledAt: null,
      createdAt: now,
      updatedAt: now,
      items: input.items.map((item, idx) => ({
        id: this.nextId("bi"),
        buffetId: id,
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
        contributions: [],
      })),
    };
    this.buffets.push(row);
    return this.toDTO(row, viewerUserId, viewerMemberIds, perms);
  }
  async updateBuffet(
    buffetId: string,
    input: UpdateEventBuffetInput,
    viewerUserId: string,
    viewerMemberIds: string[],
    perms: { canManage: boolean; canSettleCashbox: boolean }
  ): Promise<EventBuffetDTO> {
    const b = this.buffets.find((x) => x.id === buffetId)!;
    if (input.title !== undefined) b.title = input.title;
    if (input.notes !== undefined) b.notes = input.notes;
    if (input.priceListFooter !== undefined)
      b.priceListFooter = input.priceListFooter;
    if (input.allowExtraItems !== undefined)
      b.allowExtraItems = input.allowExtraItems;
    return this.toDTO(b, viewerUserId, viewerMemberIds, perms);
  }
  async deleteBuffet(buffetId: string): Promise<void> {
    this.buffets = this.buffets.filter((b) => b.id !== buffetId);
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
    perms: { canManage: boolean; canSettleCashbox: boolean }
  ): Promise<EventBuffetDTO> {
    const b = this.buffets.find((x) => x.id === buffetId)!;
    b.revenueCents = data.revenueCents;
    b.expensesCents = data.expensesCents;
    b.cashIncomeEntryId = data.cashIncomeEntryId;
    b.cashExpenseEntryId = data.cashExpenseEntryId;
    b.settledAt = data.settledAt.toISOString();
    return this.toDTO(b, viewerUserId, viewerMemberIds, perms);
  }
  async findItemContext(itemId: string): Promise<BuffetItemContext | null> {
    for (const b of this.buffets) {
      const item = b.items.find((i) => i.id === itemId);
      if (item) {
        return {
          id: item.id,
          buffetId: b.id,
          teamId: b.teamId,
          clubId: b.clubId,
          eventId: b.eventId,
          quantityNeeded: item.quantityNeeded,
          quantityCovered: item.contributions.reduce((s, c) => s + c.quantity, 0),
          isExtraItem: item.isExtraItem,
          createdByUserId: item.createdByUserId,
        };
      }
    }
    return null;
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
    perms: { canManage: boolean; canSettleCashbox: boolean }
  ): Promise<EventBuffetDTO> {
    const b = this.buffets.find((x) => x.id === buffetId)!;
    const itemId = this.nextId("bi");
    b.items.push({
      id: itemId,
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
      contributions: input.initialContribution
        ? [
            {
              id: this.nextId("bc"),
              itemId,
              contributorUserId: input.initialContribution.contributorUserId,
              contributorMemberId:
                input.initialContribution.contributorMemberId,
              contributorName: input.initialContribution.contributorName,
              quantity: input.initialContribution.quantity,
              note: input.initialContribution.note,
              brought: false,
              createdAt: new Date().toISOString(),
            },
          ]
        : [],
    });
    return this.toDTO(b, viewerUserId, viewerMemberIds, perms);
  }
  async updateItem(
    itemId: string,
    input: UpdateBuffetItemInput,
    viewerUserId: string,
    viewerMemberIds: string[],
    perms: { canManage: boolean; canSettleCashbox: boolean }
  ): Promise<EventBuffetDTO> {
    for (const b of this.buffets) {
      const item = b.items.find((i) => i.id === itemId);
      if (item) {
        if (input.title !== undefined) item.title = input.title;
        if (input.quantityNeeded !== undefined)
          item.quantityNeeded = input.quantityNeeded;
        if (input.priceCents !== undefined) item.priceCents = input.priceCents;
        return this.toDTO(b, viewerUserId, viewerMemberIds, perms);
      }
    }
    throw new Error("Item not found");
  }
  async deleteItem(
    itemId: string,
    viewerUserId: string,
    viewerMemberIds: string[],
    perms: { canManage: boolean; canSettleCashbox: boolean }
  ): Promise<EventBuffetDTO> {
    for (const b of this.buffets) {
      const idx = b.items.findIndex((i) => i.id === itemId);
      if (idx !== -1) {
        b.items.splice(idx, 1);
        return this.toDTO(b, viewerUserId, viewerMemberIds, perms);
      }
    }
    throw new Error("Item not found");
  }
  async findContributionContext(
    contributionId: string
  ): Promise<BuffetContributionContext | null> {
    for (const b of this.buffets) {
      for (const item of b.items) {
        const c = item.contributions.find((x) => x.id === contributionId);
        if (c) {
          return {
            id: c.id,
            itemId: item.id,
            buffetId: b.id,
            teamId: b.teamId,
            clubId: b.clubId,
            eventId: b.eventId,
            contributorUserId: c.contributorUserId,
            contributorMemberId: c.contributorMemberId,
            quantity: c.quantity,
            itemQuantityNeeded: item.quantityNeeded,
            itemQuantityCovered: item.contributions.reduce(
              (s, x) => s + x.quantity,
              0
            ),
          };
        }
      }
    }
    return null;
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
    perms: { canManage: boolean; canSettleCashbox: boolean }
  ): Promise<EventBuffetDTO> {
    for (const b of this.buffets) {
      const item = b.items.find((i) => i.id === itemId);
      if (item) {
        item.contributions.push({
          id: this.nextId("bc"),
          itemId,
          contributorUserId: input.contributorUserId,
          contributorMemberId: input.contributorMemberId,
          contributorName: input.contributorName,
          quantity: input.quantity,
          note: input.note ?? null,
          brought: false,
          createdAt: new Date().toISOString(),
        });
        return this.toDTO(b, viewerUserId, viewerMemberIds, perms);
      }
    }
    throw new Error("Item not found");
  }
  async updateContribution(
    contributionId: string,
    input: { quantity?: number; note?: string | null; brought?: boolean },
    viewerUserId: string,
    viewerMemberIds: string[],
    perms: { canManage: boolean; canSettleCashbox: boolean }
  ): Promise<EventBuffetDTO> {
    for (const b of this.buffets) {
      for (const item of b.items) {
        const c = item.contributions.find((x) => x.id === contributionId);
        if (c) {
          if (input.quantity !== undefined) c.quantity = input.quantity;
          if (input.note !== undefined) c.note = input.note;
          if (input.brought !== undefined) c.brought = input.brought;
          return this.toDTO(b, viewerUserId, viewerMemberIds, perms);
        }
      }
    }
    throw new Error("Contribution not found");
  }
  async deleteContribution(
    contributionId: string,
    viewerUserId: string,
    viewerMemberIds: string[],
    perms: { canManage: boolean; canSettleCashbox: boolean }
  ): Promise<EventBuffetDTO> {
    for (const b of this.buffets) {
      for (const item of b.items) {
        const idx = item.contributions.findIndex((x) => x.id === contributionId);
        if (idx !== -1) {
          item.contributions.splice(idx, 1);
          return this.toDTO(b, viewerUserId, viewerMemberIds, perms);
        }
      }
    }
    throw new Error("Contribution not found");
  }
}

function makeHarness() {
  const buffetRepo = new InMemoryBuffetRepo();
  const cashEntries: TeamCashEntryDTO[] = [];
  let cashSeq = 1;

  const teamRepo = {
    findById: async (id: string) => (id === TEAM_ID ? makeTeam() : null),
  } as unknown as TeamRepository;

  const eventRepo = {
    findById: async (id: string) => (id === EVENT_ID ? makeEvent() : null),
  } as unknown as EventRepository;

  const memberRepo = {
    findById: async (id: string): Promise<TeamMemberEntity | null> =>
      id === "member-player"
        ? ({
            id: "member-player",
            clubId: CLUB_ID,
            teamId: TEAM_ID,
            userId: "user-player",
            firstName: "Max",
            lastName: "Mustermann",
          } as TeamMemberEntity)
        : null,
  } as unknown as MemberRepository;

  const cashboxRepo = {
    createEntry: async (
      clubId: string,
      teamId: string,
      _userId: string,
      input: CreateCashEntryInput & { status: CashEntryStatus }
    ): Promise<TeamCashEntryDTO> => {
      const entry: TeamCashEntryDTO = {
        id: `cash-${cashSeq++}`,
        clubId,
        teamId,
        memberId: input.memberId ?? null,
        memberName: null,
        type: input.type,
        status: input.status,
        title: input.title,
        amountCents: input.amountCents,
        notes: input.notes ?? null,
        paidAt: input.status === "PAID" ? new Date().toISOString() : null,
        createdAt: new Date().toISOString(),
      };
      cashEntries.push(entry);
      return entry;
    },
  } as unknown as CashboxRepository;

  const service = new BuffetService(
    teamRepo,
    eventRepo,
    memberRepo,
    buffetRepo,
    cashboxRepo
  );

  return { service, buffetRepo, cashEntries };
}

// ============================================================================
// Tests
// ============================================================================

describe("BuffetService – Heimspiel-Buffet, Vorlagen, Eltern/Helfer-RBAC & Kasse", () => {
  const linkedParent = makeViewer({
    userId: "user-parent",
    name: "Sabine Weber",
    linkedChildTeamIds: [TEAM_ID],
    linkedChildMemberIds: ["child-1"],
  });
  const helper = makeViewer({
    userId: "user-helper",
    name: "Klaus Helfer",
    role: "HELPER",
  });
  const player = makeViewer({
    userId: "user-player",
    name: "Max Mustermann",
    role: "PLAYER",
    memberId: "member-player",
  });
  const coach = makeViewer({
    userId: "user-coach",
    name: "Trainer Tom",
    role: "COACH",
  });
  const treasurer = makeViewer({
    userId: "user-treasurer",
    name: "Kassenwartin Lisa",
    role: "TREASURER",
  });

  it("erlaubt Eltern (auch über reinen GuardianLink) und Helfern, Vorlagen & Buffets zu erstellen, während reine Spieler gesperrt sind", async () => {
    const { service } = makeHarness();

    // Spieler darf keine Vorlage anlegen
    await expect(
      service.createTemplate(player, TEAM_ID, {
        name: "Standard-Heimspiel",
        useStarterPreset: true,
      })
    ).rejects.toMatchObject({ httpStatus: 403 });

    // Verknüpftes Elternteil ohne eigene TeamMember-Zeile darf Vorlage mit Starterset anlegen
    const tpl = await service.createTemplate(linkedParent, TEAM_ID, {
      name: "Standard-Heimspiel",
      useStarterPreset: true,
    });
    expect(tpl.isDefault).toBe(true);
    expect(tpl.items.length).toBe(HANDBALL_BUFFET_STARTER_ITEMS.length);

    // Helfer darf Spieltags-Buffet aus dieser Vorlage erstellen
    const buffet = await service.createEventBuffet(helper, TEAM_ID, EVENT_ID, {
      templateId: tpl.id,
    });
    expect(buffet.items.length).toBe(tpl.items.length);
    expect(buffet.canManage).toBe(true);
    expect(buffet.canSettleCashbox).toBe(false);

    // Doppeltes Buffet für denselben Termin wird mit 409 abgewiesen
    await expect(
      service.createEventBuffet(coach, TEAM_ID, EVENT_ID, {
        useStarterPreset: true,
      })
    ).rejects.toMatchObject({ httpStatus: 409 });
  });

  it("trennt Spieltags-Änderungen sauber von der Vorlage und unterstützt Mengen-Splitting + Überbuchungsschutz", async () => {
    const { service } = makeHarness();

    const tpl = await service.createTemplate(linkedParent, TEAM_ID, {
      name: "Standard",
      useStarterPreset: true,
    });
    const buffet = await service.createEventBuffet(
      linkedParent,
      TEAM_ID,
      EVENT_ID,
      { templateId: tpl.id }
    );

    const cakeItem = buffet.items.find((i) => i.title === "Kuchen")!;
    expect(cakeItem.quantityNeeded).toBe(3);

    // Spieltags-Bedarf erhöhen ändert Vorlage NICHT
    await service.updateItem(linkedParent, TEAM_ID, EVENT_ID, cakeItem.id, {
      quantityNeeded: 4,
    });
    const reloadedTemplates = await service.listTemplates(linkedParent, TEAM_ID);
    expect(
      reloadedTemplates[0].items.find((i) => i.title === "Kuchen")
        ?.quantityNeeded
    ).toBe(3);

    // Elternteil bringt 2 Kuchen mit, Spieler bringt 2 Kuchen mit
    const afterParent = await service.addContribution(
      linkedParent,
      TEAM_ID,
      EVENT_ID,
      cakeItem.id,
      { quantity: 2, note: "Käsekuchen & Marmorkuchen" }
    );
    expect(
      afterParent.items.find((i) => i.id === cakeItem.id)?.quantityRemaining
    ).toBe(2);

    // Überbuchung (3 statt verbleibender 2) wird sauber abgewiesen
    await expect(
      service.addContribution(player, TEAM_ID, EVENT_ID, cakeItem.id, {
        quantity: 3,
      })
    ).rejects.toBeInstanceOf(DomainError);

    const afterPlayer = await service.addContribution(
      player,
      TEAM_ID,
      EVENT_ID,
      cakeItem.id,
      { quantity: 2, note: "Schokokuchen" }
    );
    const updatedCake = afterPlayer.items.find((i) => i.id === cakeItem.id)!;
    expect(updatedCake.quantityCovered).toBe(4);
    expect(updatedCake.quantityRemaining).toBe(0);

    // Persönliche Dashboard-Übersicht enthält die eigene Zusage des Elternteils
    const overview = await service.listTeamBuffets(linkedParent, TEAM_ID);
    expect(overview.myUpcomingContributions).toHaveLength(1);
    expect(overview.myUpcomingContributions[0].note).toBe(
      "Käsekuchen & Marmorkuchen"
    );

    // Spieler darf fremde Zusage nicht löschen
    const parentContribution = updatedCake.contributions.find(
      (c) => c.contributorUserId === linkedParent.userId
    )!;
    await expect(
      service.deleteContribution(player, TEAM_ID, EVENT_ID, parentContribution.id)
    ).rejects.toMatchObject({ httpStatus: 403 });
  });

  it("erlaubt Spielern spontane Zusatzbeiträge, wenn allowExtraItems aktiv ist, und schließt sie aus gespeicherten Vorlagen aus", async () => {
    const { service } = makeHarness();

    await service.createEventBuffet(coach, TEAM_ID, EVENT_ID, {
      useStarterPreset: true,
      allowExtraItems: true,
    });

    const withExtra = await service.addItem(player, TEAM_ID, EVENT_ID, {
      category: "SAVORY",
      title: "Nudelsalat",
      quantityNeeded: 1,
      unit: "Schüssel",
      initialContributionNote: "vegetarisch",
    });

    const extra = withExtra.items.find((i) => i.title === "Nudelsalat")!;
    expect(extra.isExtraItem).toBe(true);
    expect(extra.contributions).toHaveLength(1);
    expect(extra.contributions[0].contributorName).toBe("Max Mustermann");

    const savedTpl = await service.saveBuffetAsTemplate(
      linkedParent,
      TEAM_ID,
      EVENT_ID,
      { name: "Neu gespeichert", includeExtraItems: false }
    );
    expect(savedTpl.items.some((i) => i.title === "Nudelsalat")).toBe(false);
  });

  it("beschränkt die 1-Klick-Kassenübergabe strikt auf TREASURER und verhindert Doppelbuchung", async () => {
    const { service, cashEntries } = makeHarness();

    await service.createEventBuffet(linkedParent, TEAM_ID, EVENT_ID, {
      useStarterPreset: true,
    });

    // Trainer & Eltern ohne TREASURER-Rolle dürfen nicht in die Kasse buchen
    await expect(
      service.settleToCashbox(coach, TEAM_ID, EVENT_ID, {
        revenueCents: 12000,
        expensesCents: 2500,
      })
    ).rejects.toMatchObject({ httpStatus: 403 });

    await expect(
      service.settleToCashbox(linkedParent, TEAM_ID, EVENT_ID, {
        revenueCents: 12000,
        expensesCents: 2500,
      })
    ).rejects.toMatchObject({ httpStatus: 403 });

    // Kassenwart bucht Einnahmen + Auslagen korrekt
    const settled = await service.settleToCashbox(
      treasurer,
      TEAM_ID,
      EVENT_ID,
      {
        revenueCents: 14250,
        expensesCents: 2400,
        notes: "Kasse nach Heimspiel",
      }
    );
    expect(settled.settledAt).not.toBeNull();
    expect(settled.revenueCents).toBe(14250);
    expect(settled.expensesCents).toBe(2400);
    expect(cashEntries).toHaveLength(2);
    expect(cashEntries[0].type).toBe("INCOME");
    expect(cashEntries[0].amountCents).toBe(14250);
    expect(cashEntries[1].type).toBe("EXPENSE");
    expect(cashEntries[1].amountCents).toBe(2400);

    // Doppelbuchung wird mit 409 abgewiesen
    await expect(
      service.settleToCashbox(treasurer, TEAM_ID, EVENT_ID, {
        revenueCents: 5000,
        expensesCents: 0,
      })
    ).rejects.toMatchObject({ httpStatus: 409 });
  });

  it("formatiert Preise & erzeugt kompakten WhatsApp-Teilen-Text nur mit offenen Positionen", async () => {
    expect(
      formatBuffetPrice({
        priceCents: 150,
        priceUnit: "Stück",
        isDonationBased: false,
      })
    ).toBe("1,50 € / Stück");
    expect(
      formatBuffetPrice({
        priceCents: null,
        priceUnit: null,
        isDonationBased: true,
      })
    ).toBe("auf Spendenbasis");
    expect(
      formatBuffetPrice({
        priceCents: null,
        priceUnit: null,
        isDonationBased: false,
      })
    ).toBeNull();

    const { service } = makeHarness();
    const buffet = await service.createEventBuffet(
      linkedParent,
      TEAM_ID,
      EVENT_ID,
      {
        items: [
          {
            category: "CAKE_SWEETS",
            title: "Kuchen",
            unit: "Kuchen",
            quantityNeeded: 2,
            isDonationBased: false,
            showOnPriceList: true,
          },
          {
            category: "EQUIPMENT",
            title: "Servietten",
            unit: "Paket",
            quantityNeeded: 1,
            isDonationBased: false,
            showOnPriceList: false,
          },
        ],
      }
    );

    const servietten = buffet.items.find((i) => i.title === "Servietten")!;
    const after = await service.addContribution(
      linkedParent,
      TEAM_ID,
      EVENT_ID,
      servietten.id,
      { quantity: 1 }
    );

    const shareText = buildBuffetShareSummaryText(after, "Sa, 05.12. 14:00 Uhr");
    expect(shareText).toContain("2× Kuchen");
    expect(shareText).not.toContain("Servietten");
  });
});
