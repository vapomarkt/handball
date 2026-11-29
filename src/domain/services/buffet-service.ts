import type { BuffetRepository } from "../adapters/buffet-repository";
import {
  CalendarSyncTriggerPort,
  NOOP_CALENDAR_SYNC_TRIGGER,
} from "../adapters/calendar-repositories";
import type { EventRepository } from "../adapters/event-repositories";
import type { CashboxRepository } from "../adapters/m5-repositories";
import type { MemberRepository, TeamRepository } from "../adapters/repositories";
import { DomainError } from "../errors";
import {
  canManageBuffet,
  canManageCashbox,
  canViewTeam,
  type ViewerContext,
} from "../policies/rbac";
import {
  type BuffetItemPayload,
  type BuffetTemplateDTO,
  CreateBuffetContributionSchema,
  CreateBuffetItemSchema,
  CreateBuffetTemplateSchema,
  CreateEventBuffetSchema,
  type EventBuffetDTO,
  type PersonalBuffetContributionDTO,
  SaveBuffetAsTemplateSchema,
  SettleBuffetCashboxSchema,
  type TeamBuffetsOverviewDTO,
  UpdateBuffetContributionSchema,
  UpdateBuffetItemSchema,
  UpdateBuffetTemplateSchema,
  UpdateEventBuffetSchema,
} from "../schemas/buffet";
import {
  DEFAULT_PRICE_LIST_FOOTER,
  HANDBALL_BUFFET_STARTER_ITEMS,
} from "./buffet-presets";

function getViewerMemberIdsForTeam(
  viewer: ViewerContext,
  teamId: string
): string[] {
  return [
    ...viewer.memberships
      .filter((m) => m.teamId === teamId)
      .map((m) => m.memberId),
    ...viewer.linkedChildMemberIds,
  ];
}

function getPermissions(
  viewer: ViewerContext,
  teamId: string,
  clubId: string
): { canManage: boolean; canSettleCashbox: boolean } {
  return {
    canManage: canManageBuffet(viewer, teamId, clubId),
    canSettleCashbox: canManageCashbox(viewer, teamId),
  };
}

function normalizeItems(items: BuffetItemPayload[]): BuffetItemPayload[] {
  return items.map((item, idx) => ({
    ...item,
    sortOrder: item.sortOrder ?? (idx + 1) * 10,
    priceCents: item.isDonationBased ? null : (item.priceCents ?? null),
  }));
}

export class BuffetService {
  constructor(
    private readonly teams: TeamRepository,
    private readonly events: EventRepository,
    private readonly members: MemberRepository,
    private readonly buffets: BuffetRepository,
    private readonly cashbox: CashboxRepository,
    private readonly calendarSyncTrigger: CalendarSyncTriggerPort = NOOP_CALENDAR_SYNC_TRIGGER
  ) {}

  // ==========================================================================
  // Vorlagen (Templates)
  // ==========================================================================

  async listTemplates(
    viewer: ViewerContext,
    teamId: string
  ): Promise<BuffetTemplateDTO[]> {
    const team = await this.teams.findById(teamId);
    if (!team) throw DomainError.notFound("Mannschaft nicht gefunden.");
    if (!canViewTeam(viewer, team.id, team.clubId)) {
      throw DomainError.forbidden("Kein Zugriff auf diese Mannschaft.");
    }
    return this.buffets.listTemplatesByTeam(team.id);
  }

  async createTemplate(
    viewer: ViewerContext,
    teamId: string,
    rawInput: unknown
  ): Promise<BuffetTemplateDTO> {
    const team = await this.teams.findById(teamId);
    if (!team) throw DomainError.notFound("Mannschaft nicht gefunden.");
    if (!canManageBuffet(viewer, team.id, team.clubId)) {
      throw DomainError.forbidden(
        "Nur Trainer, Betreuer, Kassenwart, Eltern oder Helfer dürfen Buffet-Vorlagen verwalten."
      );
    }

    const parsed = CreateBuffetTemplateSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw DomainError.validation(
        "Ungültige Vorlagendaten.",
        parsed.error.flatten().fieldErrors
      );
    }

    const data = parsed.data;
    const items =
      data.items && data.items.length > 0
        ? normalizeItems(data.items)
        : data.useStarterPreset
          ? HANDBALL_BUFFET_STARTER_ITEMS.map((item) => ({ ...item }))
          : [];

    const existing = await this.buffets.listTemplatesByTeam(team.id);
    if (
      existing.some(
        (t) => t.name.toLowerCase() === data.name.toLowerCase()
      )
    ) {
      throw DomainError.conflict(
        `Eine Buffet-Vorlage mit dem Namen „${data.name}“ existiert bereits.`
      );
    }

    const shouldBeDefault = data.isDefault || existing.length === 0;
    const footer =
      data.priceListFooter !== undefined
        ? data.priceListFooter
        : data.useStarterPreset
          ? DEFAULT_PRICE_LIST_FOOTER
          : null;

    return this.buffets.createTemplate(team.clubId, team.id, viewer.userId, {
      name: data.name,
      description: data.description ?? null,
      priceListFooter: footer,
      isDefault: shouldBeDefault,
      items,
    });
  }

  async updateTemplate(
    viewer: ViewerContext,
    teamId: string,
    templateId: string,
    rawInput: unknown
  ): Promise<BuffetTemplateDTO> {
    const template = await this.buffets.findTemplateById(templateId);
    if (!template || template.teamId !== teamId) {
      throw DomainError.notFound("Buffet-Vorlage nicht gefunden.");
    }
    if (!canManageBuffet(viewer, template.teamId, template.clubId)) {
      throw DomainError.forbidden(
        "Keine Berechtigung zum Bearbeiten von Buffet-Vorlagen."
      );
    }

    const parsed = UpdateBuffetTemplateSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw DomainError.validation(
        "Ungültige Vorlagendaten.",
        parsed.error.flatten().fieldErrors
      );
    }

    const data = parsed.data;
    if (data.name && data.name.toLowerCase() !== template.name.toLowerCase()) {
      const existing = await this.buffets.listTemplatesByTeam(teamId);
      if (
        existing.some(
          (t) =>
            t.id !== templateId &&
            t.name.toLowerCase() === data.name!.toLowerCase()
        )
      ) {
        throw DomainError.conflict(
          `Eine Buffet-Vorlage mit dem Namen „${data.name}“ existiert bereits.`
        );
      }
    }

    return this.buffets.updateTemplate(templateId, teamId, {
      name: data.name,
      description: data.description,
      priceListFooter: data.priceListFooter,
      isDefault: data.isDefault,
      items: data.items ? normalizeItems(data.items) : undefined,
    });
  }

  async deleteTemplate(
    viewer: ViewerContext,
    teamId: string,
    templateId: string
  ): Promise<void> {
    const template = await this.buffets.findTemplateById(templateId);
    if (!template || template.teamId !== teamId) {
      throw DomainError.notFound("Buffet-Vorlage nicht gefunden.");
    }
    if (!canManageBuffet(viewer, template.teamId, template.clubId)) {
      throw DomainError.forbidden(
        "Keine Berechtigung zum Löschen von Buffet-Vorlagen."
      );
    }
    await this.buffets.deleteTemplate(templateId);
  }

  // ==========================================================================
  // Spieltags-Buffets
  // ==========================================================================

  async listTeamBuffets(
    viewer: ViewerContext,
    teamId: string,
    nowMs = Date.now()
  ): Promise<TeamBuffetsOverviewDTO> {
    const team = await this.teams.findById(teamId);
    if (!team) throw DomainError.notFound("Mannschaft nicht gefunden.");
    if (!canViewTeam(viewer, team.id, team.clubId)) {
      throw DomainError.forbidden("Kein Zugriff auf diese Mannschaft.");
    }

    const perms = getPermissions(viewer, team.id, team.clubId);
    const viewerMemberIds = getViewerMemberIdsForTeam(viewer, team.id);
    const buffets = await this.buffets.listBuffetsByTeam(
      team.id,
      viewer.userId,
      viewerMemberIds,
      perms
    );

    // Anstehende eigene Mitbring-Zusagen fürs Dashboard (inkl. heutiger Spieltag mit 4h Puffer)
    const cutoff = nowMs - 4 * 60 * 60 * 1000;
    const myUpcomingContributions: PersonalBuffetContributionDTO[] = [];
    for (const b of buffets) {
      const startMs = Date.parse(b.eventStartAt);
      if (Number.isFinite(startMs) && startMs < cutoff) continue;
      for (const item of b.items) {
        for (const c of item.contributions) {
          if (!c.isMine) continue;
          myUpcomingContributions.push({
            contributionId: c.id,
            buffetId: b.id,
            eventId: b.eventId,
            eventTitle: b.eventTitle,
            eventStartAt: b.eventStartAt,
            buffetTitle: b.title,
            itemTitle: item.title,
            unit: item.unit,
            quantity: c.quantity,
            note: c.note,
            brought: c.brought,
          });
        }
      }
    }
    myUpcomingContributions.sort(
      (a, b) => Date.parse(a.eventStartAt) - Date.parse(b.eventStartAt)
    );

    return {
      buffets,
      myUpcomingContributions,
      canManage: perms.canManage,
      canSettleCashbox: perms.canSettleCashbox,
    };
  }

  async getEventBuffet(
    viewer: ViewerContext,
    teamId: string,
    eventId: string
  ): Promise<EventBuffetDTO | null> {
    const event = await this.events.findById(eventId);
    if (!event || event.teamId !== teamId) {
      throw DomainError.notFound("Termin nicht gefunden.");
    }
    if (!canViewTeam(viewer, event.teamId, event.clubId)) {
      throw DomainError.forbidden("Kein Zugriff auf diesen Termin.");
    }
    const perms = getPermissions(viewer, event.teamId, event.clubId);
    const viewerMemberIds = getViewerMemberIdsForTeam(viewer, event.teamId);
    return this.buffets.findBuffetByEventId(
      eventId,
      viewer.userId,
      viewerMemberIds,
      perms
    );
  }

  async createEventBuffet(
    viewer: ViewerContext,
    teamId: string,
    eventId: string,
    rawInput: unknown
  ): Promise<EventBuffetDTO> {
    const event = await this.events.findById(eventId);
    if (!event || event.teamId !== teamId) {
      throw DomainError.notFound("Termin nicht gefunden.");
    }
    if (!canManageBuffet(viewer, event.teamId, event.clubId)) {
      throw DomainError.forbidden(
        "Nur Trainer, Betreuer, Kassenwart, Eltern oder Helfer dürfen ein Buffet anlegen."
      );
    }

    const perms = getPermissions(viewer, event.teamId, event.clubId);
    const viewerMemberIds = getViewerMemberIdsForTeam(viewer, event.teamId);
    const existing = await this.buffets.findBuffetByEventId(
      eventId,
      viewer.userId,
      viewerMemberIds,
      perms
    );
    if (existing) {
      throw DomainError.conflict(
        "Für diesen Termin existiert bereits ein Buffet."
      );
    }

    const parsed = CreateEventBuffetSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw DomainError.validation(
        "Ungültige Buffet-Daten.",
        parsed.error.flatten().fieldErrors
      );
    }
    const data = parsed.data;

    let items: BuffetItemPayload[] = [];
    let resolvedFooter = data.priceListFooter ?? null;
    let resolvedTemplateId: string | null = null;

    if (data.templateId) {
      const template = await this.buffets.findTemplateById(data.templateId);
      if (!template || template.teamId !== teamId) {
        throw DomainError.notFound("Ausgewählte Buffet-Vorlage nicht gefunden.");
      }
      resolvedTemplateId = template.id;
      items = template.items.map((i) => ({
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
      }));
      if (data.priceListFooter === undefined) {
        resolvedFooter = template.priceListFooter ?? DEFAULT_PRICE_LIST_FOOTER;
      }
    } else if (data.items && data.items.length > 0) {
      items = normalizeItems(data.items);
    } else if (data.useStarterPreset) {
      items = HANDBALL_BUFFET_STARTER_ITEMS.map((item) => ({ ...item }));
      if (data.priceListFooter === undefined) {
        resolvedFooter = DEFAULT_PRICE_LIST_FOOTER;
      }
    }

    const defaultTitle = event.matchDetails?.opponentName
      ? `Buffet · ${event.title}`
      : `Buffet · ${event.title}`;

    return this.buffets.createBuffet(
      {
        clubId: event.clubId,
        teamId: event.teamId,
        eventId: event.id,
        templateId: resolvedTemplateId,
        title: data.title ?? defaultTitle,
        notes: data.notes ?? null,
        priceListFooter: resolvedFooter,
        allowExtraItems: data.allowExtraItems,
        createdByUserId: viewer.userId,
        items,
      },
      viewer.userId,
      viewerMemberIds,
      perms
    );
  }

  async updateEventBuffet(
    viewer: ViewerContext,
    teamId: string,
    eventId: string,
    rawInput: unknown
  ): Promise<EventBuffetDTO> {
    const event = await this.events.findById(eventId);
    if (!event || event.teamId !== teamId) {
      throw DomainError.notFound("Termin nicht gefunden.");
    }
    if (!canManageBuffet(viewer, event.teamId, event.clubId)) {
      throw DomainError.forbidden(
        "Keine Berechtigung zum Bearbeiten dieses Buffets."
      );
    }
    const perms = getPermissions(viewer, event.teamId, event.clubId);
    const viewerMemberIds = getViewerMemberIdsForTeam(viewer, event.teamId);
    const buffet = await this.buffets.findBuffetByEventId(
      eventId,
      viewer.userId,
      viewerMemberIds,
      perms
    );
    if (!buffet) throw DomainError.notFound("Buffet nicht gefunden.");

    const parsed = UpdateEventBuffetSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw DomainError.validation(
        "Ungültige Buffet-Daten.",
        parsed.error.flatten().fieldErrors
      );
    }

    return this.buffets.updateBuffet(
      buffet.id,
      parsed.data,
      viewer.userId,
      viewerMemberIds,
      perms
    );
  }

  async deleteEventBuffet(
    viewer: ViewerContext,
    teamId: string,
    eventId: string
  ): Promise<void> {
    const event = await this.events.findById(eventId);
    if (!event || event.teamId !== teamId) {
      throw DomainError.notFound("Termin nicht gefunden.");
    }
    if (!canManageBuffet(viewer, event.teamId, event.clubId)) {
      throw DomainError.forbidden(
        "Keine Berechtigung zum Löschen dieses Buffets."
      );
    }
    const perms = getPermissions(viewer, event.teamId, event.clubId);
    const viewerMemberIds = getViewerMemberIdsForTeam(viewer, event.teamId);
    const buffet = await this.buffets.findBuffetByEventId(
      eventId,
      viewer.userId,
      viewerMemberIds,
      perms
    );
    if (!buffet) throw DomainError.notFound("Buffet nicht gefunden.");
    await this.buffets.deleteBuffet(buffet.id);
  }

  async saveBuffetAsTemplate(
    viewer: ViewerContext,
    teamId: string,
    eventId: string,
    rawInput: unknown
  ): Promise<BuffetTemplateDTO> {
    const event = await this.events.findById(eventId);
    if (!event || event.teamId !== teamId) {
      throw DomainError.notFound("Termin nicht gefunden.");
    }
    if (!canManageBuffet(viewer, event.teamId, event.clubId)) {
      throw DomainError.forbidden(
        "Keine Berechtigung zum Speichern von Buffet-Vorlagen."
      );
    }
    const perms = getPermissions(viewer, event.teamId, event.clubId);
    const viewerMemberIds = getViewerMemberIdsForTeam(viewer, event.teamId);
    const buffet = await this.buffets.findBuffetByEventId(
      eventId,
      viewer.userId,
      viewerMemberIds,
      perms
    );
    if (!buffet) throw DomainError.notFound("Buffet nicht gefunden.");

    const parsed = SaveBuffetAsTemplateSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw DomainError.validation(
        "Ungültige Vorlagendaten.",
        parsed.error.flatten().fieldErrors
      );
    }

    const sourceItems = parsed.data.includeExtraItems
      ? buffet.items
      : buffet.items.filter((i) => !i.isExtraItem);

    const existing = await this.buffets.listTemplatesByTeam(teamId);
    if (
      existing.some(
        (t) => t.name.toLowerCase() === parsed.data.name.toLowerCase()
      )
    ) {
      throw DomainError.conflict(
        `Eine Buffet-Vorlage mit dem Namen „${parsed.data.name}“ existiert bereits.`
      );
    }

    return this.buffets.createTemplate(
      buffet.clubId,
      buffet.teamId,
      viewer.userId,
      {
        name: parsed.data.name,
        description: parsed.data.description ?? null,
        priceListFooter: buffet.priceListFooter,
        isDefault: parsed.data.isDefault || existing.length === 0,
        items: sourceItems.map((i, idx) => ({
          category: i.category,
          title: i.title,
          unit: i.unit,
          quantityNeeded: i.quantityNeeded,
          priceCents: i.priceCents,
          priceUnit: i.priceUnit,
          isDonationBased: i.isDonationBased,
          showOnPriceList: i.showOnPriceList,
          allergenNote: i.allergenNote,
          sortOrder: (idx + 1) * 10,
        })),
      }
    );
  }

  // ==========================================================================
  // Positionen (Items)
  // ==========================================================================

  async addItem(
    viewer: ViewerContext,
    teamId: string,
    eventId: string,
    rawInput: unknown
  ): Promise<EventBuffetDTO> {
    const event = await this.events.findById(eventId);
    if (!event || event.teamId !== teamId) {
      throw DomainError.notFound("Termin nicht gefunden.");
    }
    if (!canViewTeam(viewer, event.teamId, event.clubId)) {
      throw DomainError.forbidden("Kein Zugriff auf diesen Termin.");
    }

    const perms = getPermissions(viewer, event.teamId, event.clubId);
    const viewerMemberIds = getViewerMemberIdsForTeam(viewer, event.teamId);
    const buffet = await this.buffets.findBuffetByEventId(
      eventId,
      viewer.userId,
      viewerMemberIds,
      perms
    );
    if (!buffet) throw DomainError.notFound("Buffet nicht gefunden.");

    const parsed = CreateBuffetItemSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw DomainError.validation(
        "Ungültige Artikeldaten.",
        parsed.error.flatten().fieldErrors
      );
    }
    const data = parsed.data;

    const isExtra = data.isExtraItem === true || !perms.canManage;
    if (!perms.canManage && !buffet.allowExtraItems) {
      throw DomainError.forbidden(
        "Spontane Zusatzbeiträge sind für dieses Buffet deaktiviert."
      );
    }

    const ownMembership = viewer.memberships.find((m) => m.teamId === teamId);
    const nextSortOrder =
      data.sortOrder ?? (buffet.items.length + 1) * 10;

    return this.buffets.addItem(
      buffet.id,
      {
        category: data.category,
        title: data.title,
        unit: data.unit ?? null,
        quantityNeeded: isExtra ? Math.max(1, data.quantityNeeded) : data.quantityNeeded,
        priceCents: data.isDonationBased ? null : (data.priceCents ?? null),
        priceUnit: data.priceUnit ?? null,
        isDonationBased: data.isDonationBased,
        showOnPriceList: isExtra ? (data.priceCents !== null && data.priceCents !== undefined) || data.isDonationBased : data.showOnPriceList,
        isExtraItem: isExtra,
        allergenNote: data.allergenNote ?? null,
        sortOrder: nextSortOrder,
        createdByUserId: viewer.userId,
        // Wenn jemand einen spontanen Zusatzbeitrag anlegt, wird er direkt als Mitbringender eingetragen
        initialContribution: isExtra
          ? {
              contributorUserId: viewer.userId,
              contributorMemberId: ownMembership?.memberId ?? null,
              contributorName: data.initialContributorName || viewer.name,
              quantity: Math.max(1, data.quantityNeeded),
              note: data.initialContributionNote ?? null,
            }
          : undefined,
      },
      viewer.userId,
      viewerMemberIds,
      perms
    );
  }

  async updateItem(
    viewer: ViewerContext,
    teamId: string,
    eventId: string,
    itemId: string,
    rawInput: unknown
  ): Promise<EventBuffetDTO> {
    const ctx = await this.buffets.findItemContext(itemId);
    if (!ctx || ctx.teamId !== teamId || ctx.eventId !== eventId) {
      throw DomainError.notFound("Buffet-Position nicht gefunden.");
    }
    const perms = getPermissions(viewer, ctx.teamId, ctx.clubId);
    const isOwnExtra =
      ctx.isExtraItem && ctx.createdByUserId === viewer.userId;
    if (!perms.canManage && !isOwnExtra) {
      throw DomainError.forbidden(
        "Keine Berechtigung zum Bearbeiten dieser Position."
      );
    }

    const parsed = UpdateBuffetItemSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw DomainError.validation(
        "Ungültige Artikeldaten.",
        parsed.error.flatten().fieldErrors
      );
    }

    const viewerMemberIds = getViewerMemberIdsForTeam(viewer, ctx.teamId);
    return this.buffets.updateItem(
      itemId,
      {
        ...parsed.data,
        priceCents: parsed.data.isDonationBased
          ? null
          : parsed.data.priceCents,
      },
      viewer.userId,
      viewerMemberIds,
      perms
    );
  }

  async deleteItem(
    viewer: ViewerContext,
    teamId: string,
    eventId: string,
    itemId: string
  ): Promise<EventBuffetDTO> {
    const ctx = await this.buffets.findItemContext(itemId);
    if (!ctx || ctx.teamId !== teamId || ctx.eventId !== eventId) {
      throw DomainError.notFound("Buffet-Position nicht gefunden.");
    }
    const perms = getPermissions(viewer, ctx.teamId, ctx.clubId);
    const isOwnExtra =
      ctx.isExtraItem && ctx.createdByUserId === viewer.userId;
    if (!perms.canManage && !isOwnExtra) {
      throw DomainError.forbidden(
        "Keine Berechtigung zum Löschen dieser Position."
      );
    }

    const viewerMemberIds = getViewerMemberIdsForTeam(viewer, ctx.teamId);
    return this.buffets.deleteItem(itemId, viewer.userId, viewerMemberIds, perms);
  }

  // ==========================================================================
  // Mitbring-Zusagen (Contributions)
  // ==========================================================================

  async addContribution(
    viewer: ViewerContext,
    teamId: string,
    eventId: string,
    itemId: string,
    rawInput: unknown
  ): Promise<EventBuffetDTO> {
    const ctx = await this.buffets.findItemContext(itemId);
    if (!ctx || ctx.teamId !== teamId || ctx.eventId !== eventId) {
      throw DomainError.notFound("Buffet-Position nicht gefunden.");
    }
    if (!canViewTeam(viewer, ctx.teamId, ctx.clubId)) {
      throw DomainError.forbidden("Kein Zugriff auf dieses Buffet.");
    }

    const parsed = CreateBuffetContributionSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw DomainError.validation(
        "Ungültige Mitbring-Zusage.",
        parsed.error.flatten().fieldErrors
      );
    }
    const data = parsed.data;
    const perms = getPermissions(viewer, ctx.teamId, ctx.clubId);

    // Überbuchungs-Schutz bei klar definiertem Bedarf (verhindert z. B. 5× Wechselgeld)
    if (ctx.quantityNeeded > 0) {
      const remaining = Math.max(0, ctx.quantityNeeded - ctx.quantityCovered);
      if (remaining === 0) {
        throw DomainError.conflict(
          "Diese Position ist bereits vollständig abgedeckt."
        );
      }
      if (data.quantity > remaining) {
        throw DomainError.validation(
          `Es werden nur noch ${remaining} benötigt.`
        );
      }
    }

    let contributorUserId: string | null = viewer.userId;
    let contributorMemberId: string | null =
      viewer.memberships.find((m) => m.teamId === teamId)?.memberId ?? null;
    let contributorName = data.contributorName || viewer.name;

    // Organisatoren dürfen auch ein anderes Teammitglied direkt eintragen
    if (data.contributorMemberId && data.contributorMemberId !== contributorMemberId) {
      if (!perms.canManage) {
        throw DomainError.forbidden(
          "Nur Organisatoren dürfen andere Mitglieder direkt eintragen."
        );
      }
      const targetMember = await this.members.findById(data.contributorMemberId);
      if (!targetMember || targetMember.teamId !== teamId) {
        throw DomainError.notFound("Ausgewähltes Teammitglied nicht gefunden.");
      }
      contributorMemberId = targetMember.id;
      contributorUserId = targetMember.userId;
      contributorName =
        data.contributorName ||
        `${targetMember.firstName} ${targetMember.lastName}`.trim();
    }

    const viewerMemberIds = getViewerMemberIdsForTeam(viewer, ctx.teamId);
    const updatedBuffet = await this.buffets.addContribution(
      itemId,
      {
        contributorUserId,
        contributorMemberId,
        contributorName,
        quantity: data.quantity,
        note: data.note ?? null,
      },
      viewer.userId,
      viewerMemberIds,
      perms
    );
    await this.calendarSyncTrigger.notifyUsersChanged(
      [viewer.userId, contributorUserId].filter((id): id is string =>
        Boolean(id)
      )
    );
    return updatedBuffet;
  }

  async updateContribution(
    viewer: ViewerContext,
    teamId: string,
    eventId: string,
    contributionId: string,
    rawInput: unknown
  ): Promise<EventBuffetDTO> {
    const ctx = await this.buffets.findContributionContext(contributionId);
    if (!ctx || ctx.teamId !== teamId || ctx.eventId !== eventId) {
      throw DomainError.notFound("Mitbring-Zusage nicht gefunden.");
    }
    const perms = getPermissions(viewer, ctx.teamId, ctx.clubId);
    const viewerMemberIds = getViewerMemberIdsForTeam(viewer, ctx.teamId);
    const isMine =
      ctx.contributorUserId === viewer.userId ||
      (ctx.contributorMemberId !== null &&
        viewerMemberIds.includes(ctx.contributorMemberId));

    if (!isMine && !perms.canManage) {
      throw DomainError.forbidden(
        "Du kannst nur deine eigene Mitbring-Zusage bearbeiten."
      );
    }

    const parsed = UpdateBuffetContributionSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw DomainError.validation(
        "Ungültige Änderungen an der Mitbring-Zusage.",
        parsed.error.flatten().fieldErrors
      );
    }

    if (
      parsed.data.quantity !== undefined &&
      ctx.itemQuantityNeeded > 0
    ) {
      const otherCovered = ctx.itemQuantityCovered - ctx.quantity;
      const maxForThis = Math.max(0, ctx.itemQuantityNeeded - otherCovered);
      if (parsed.data.quantity > maxForThis) {
        throw DomainError.validation(
          `Maximal ${maxForThis} möglich (Gesamtbedarf: ${ctx.itemQuantityNeeded}).`
        );
      }
    }

    const updatedBuffet = await this.buffets.updateContribution(
      contributionId,
      parsed.data,
      viewer.userId,
      viewerMemberIds,
      perms
    );
    await this.calendarSyncTrigger.notifyUsersChanged(
      [viewer.userId, ctx.contributorUserId].filter((id): id is string =>
        Boolean(id)
      )
    );
    return updatedBuffet;
  }

  async deleteContribution(
    viewer: ViewerContext,
    teamId: string,
    eventId: string,
    contributionId: string
  ): Promise<EventBuffetDTO> {
    const ctx = await this.buffets.findContributionContext(contributionId);
    if (!ctx || ctx.teamId !== teamId || ctx.eventId !== eventId) {
      throw DomainError.notFound("Mitbring-Zusage nicht gefunden.");
    }
    const perms = getPermissions(viewer, ctx.teamId, ctx.clubId);
    const viewerMemberIds = getViewerMemberIdsForTeam(viewer, ctx.teamId);
    const isMine =
      ctx.contributorUserId === viewer.userId ||
      (ctx.contributorMemberId !== null &&
        viewerMemberIds.includes(ctx.contributorMemberId));

    if (!isMine && !perms.canManage) {
      throw DomainError.forbidden(
        "Du kannst nur deine eigene Mitbring-Zusage zurückziehen."
      );
    }

    const updatedBuffet = await this.buffets.deleteContribution(
      contributionId,
      viewer.userId,
      viewerMemberIds,
      perms
    );
    await this.calendarSyncTrigger.notifyUsersChanged(
      [viewer.userId, ctx.contributorUserId].filter((id): id is string =>
        Boolean(id)
      )
    );
    return updatedBuffet;
  }

  // ==========================================================================
  // 1-Klick Kassen-Übergabe (nur TREASURER)
  // ==========================================================================

  async settleToCashbox(
    viewer: ViewerContext,
    teamId: string,
    eventId: string,
    rawInput: unknown
  ): Promise<EventBuffetDTO> {
    const event = await this.events.findById(eventId);
    if (!event || event.teamId !== teamId) {
      throw DomainError.notFound("Termin nicht gefunden.");
    }
    if (!canManageCashbox(viewer, event.teamId)) {
      throw DomainError.forbidden(
        "Nur Mitglieder mit der Rolle Kassenwart dürfen Buffet-Einnahmen in die Mannschaftskasse buchen."
      );
    }

    const perms = getPermissions(viewer, event.teamId, event.clubId);
    const viewerMemberIds = getViewerMemberIdsForTeam(viewer, event.teamId);
    const buffet = await this.buffets.findBuffetByEventId(
      eventId,
      viewer.userId,
      viewerMemberIds,
      perms
    );
    if (!buffet) throw DomainError.notFound("Buffet nicht gefunden.");
    if (buffet.settledAt || buffet.cashIncomeEntryId) {
      throw DomainError.conflict(
        "Die Einnahmen dieses Buffets wurden bereits in die Mannschaftskasse gebucht."
      );
    }

    const parsed = SettleBuffetCashboxSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw DomainError.validation(
        "Ungültige Abrechnungsdaten.",
        parsed.error.flatten().fieldErrors
      );
    }
    const { revenueCents, expensesCents, notes } = parsed.data;

    const incomeEntry = await this.cashbox.createEntry(
      event.clubId,
      event.teamId,
      viewer.userId,
      {
        type: "INCOME",
        status: "PAID",
        title: `Buffet-Einnahmen · ${event.title}`.slice(0, 120),
        amountCents: revenueCents,
        memberId: null,
        notes: notes ?? null,
      }
    );

    let expenseEntryId: string | null = null;
    if (expensesCents >= 50) {
      const expenseEntry = await this.cashbox.createEntry(
        event.clubId,
        event.teamId,
        viewer.userId,
        {
          type: "EXPENSE",
          status: "PAID",
          title: `Buffet-Auslagen · ${event.title}`.slice(0, 120),
          amountCents: expensesCents,
          memberId: null,
          notes: notes ?? null,
        }
      );
      expenseEntryId = expenseEntry.id;
    }

    return this.buffets.markSettled(
      buffet.id,
      {
        revenueCents,
        expensesCents,
        cashIncomeEntryId: incomeEntry.id,
        cashExpenseEntryId: expenseEntryId,
        settledByUserId: viewer.userId,
        settledAt: new Date(),
      },
      viewer.userId,
      viewerMemberIds,
      perms
    );
  }
}
