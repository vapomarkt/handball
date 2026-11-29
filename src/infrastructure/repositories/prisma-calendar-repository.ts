import { Prisma } from "@prisma/client";
import {
  CalendarOAuthStateRecord,
  CalendarRepository,
  ExternalCalendarConnectionRecord,
  ExternalCalendarEventMappingRecord,
  PersonalCalendarDataset,
  TeamCalendarFeedRecord,
  TeamPublicEventSource,
  UserCalendarSettingsRecord,
} from "@/domain/adapters/calendar-repositories";
import {
  CalendarEventBuffetItemContext,
  CalendarEventCarpoolContext,
  CalendarEventRsvpContext,
  CalendarPersonalDutySource,
  CalendarPersonalEventSource,
  CalendarPreferencesDTO,
  CalendarSelectableTeamDTO,
  ExternalCalendarConnectionStatus,
  ExternalCalendarProvider,
} from "@/domain/schemas/calendar";
import {
  formatMemberRoles,
  hasMemberRole,
  normalizeMemberRoles,
  type RsvpStatus,
} from "@/domain/schemas/handball";
import { prisma } from "../db/prisma";

function mapUserSettings(row: {
  id: string;
  userId: string;
  feedTokenHash: string;
  feedTokenEncrypted: string;
  selectedTeamIds: string[];
  includeTraining: boolean;
  includeMatch: boolean;
  includeTournament: boolean;
  includeClubEvent: boolean;
  includeDuties: boolean;
  includeBuffetNotes: boolean;
  blockFromMeetingTime: boolean;
  hideDeclinedEvents: boolean;
  reminderMinutes: number | null;
  emailShortNoticeChanges: boolean;
  feedLastAccessedAt: Date | null;
  feedAccessCount: number;
  feedRotatedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}): UserCalendarSettingsRecord {
  const validReminder =
    row.reminderMinutes === 15 ||
    row.reminderMinutes === 30 ||
    row.reminderMinutes === 60 ||
    row.reminderMinutes === 120
      ? row.reminderMinutes
      : null;

  return {
    id: row.id,
    userId: row.userId,
    feedTokenHash: row.feedTokenHash,
    feedTokenEncrypted: row.feedTokenEncrypted,
    preferences: {
      selectedTeamIds: row.selectedTeamIds,
      includeTraining: row.includeTraining,
      includeMatch: row.includeMatch,
      includeTournament: row.includeTournament,
      includeClubEvent: row.includeClubEvent,
      includeDuties: row.includeDuties,
      includeBuffetNotes: row.includeBuffetNotes,
      blockFromMeetingTime: row.blockFromMeetingTime,
      hideDeclinedEvents: row.hideDeclinedEvents,
      reminderMinutes: validReminder,
      emailShortNoticeChanges: row.emailShortNoticeChanges,
    },
    feedLastAccessedAt: row.feedLastAccessedAt,
    feedAccessCount: row.feedAccessCount,
    feedRotatedAt: row.feedRotatedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function mapTeamFeed(row: {
  id: string;
  clubId: string;
  teamId: string;
  isEnabled: boolean;
  feedTokenHash: string;
  feedTokenEncrypted: string;
  includeTraining: boolean;
  includeMatch: boolean;
  includeTournament: boolean;
  includeClubEvent: boolean;
  blockFromMeetingTime: boolean;
  lastAccessedAt: Date | null;
  createdByUserId: string;
  createdAt: Date;
  updatedAt: Date;
  team: { name: string; usesResin: boolean };
  club: { name: string };
}): TeamCalendarFeedRecord {
  return {
    id: row.id,
    clubId: row.clubId,
    teamId: row.teamId,
    teamName: row.team.name,
    clubName: row.club.name,
    teamUsesResin: row.team.usesResin,
    isEnabled: row.isEnabled,
    feedTokenHash: row.feedTokenHash,
    feedTokenEncrypted: row.feedTokenEncrypted,
    includeTraining: row.includeTraining,
    includeMatch: row.includeMatch,
    includeTournament: row.includeTournament,
    includeClubEvent: row.includeClubEvent,
    blockFromMeetingTime: row.blockFromMeetingTime,
    lastAccessedAt: row.lastAccessedAt,
    createdByUserId: row.createdByUserId,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function mapConnection(row: {
  id: string;
  userId: string;
  provider: ExternalCalendarProvider;
  status: ExternalCalendarConnectionStatus;
  externalAccountEmail: string | null;
  externalCalendarId: string | null;
  externalCalendarName: string;
  accessTokenEncrypted: string;
  refreshTokenEncrypted: string | null;
  tokenExpiresAt: Date | null;
  grantedScopes: string | null;
  lastSyncedAt: Date | null;
  lastSyncError: string | null;
  consecutiveErrors: number;
  createdAt: Date;
  updatedAt: Date;
  _count?: { mappings: number };
}): ExternalCalendarConnectionRecord {
  return {
    id: row.id,
    userId: row.userId,
    provider: row.provider,
    status: row.status,
    externalAccountEmail: row.externalAccountEmail,
    externalCalendarId: row.externalCalendarId,
    externalCalendarName: row.externalCalendarName,
    accessTokenEncrypted: row.accessTokenEncrypted,
    refreshTokenEncrypted: row.refreshTokenEncrypted,
    tokenExpiresAt: row.tokenExpiresAt,
    grantedScopes: row.grantedScopes,
    lastSyncedAt: row.lastSyncedAt,
    lastSyncError: row.lastSyncError,
    consecutiveErrors: row.consecutiveErrors,
    syncedEventCount: row._count?.mappings ?? 0,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

const EVENT_WITH_CALENDAR_RELATIONS = Prisma.validator<Prisma.EventDefaultArgs>()({
  include: {
    club: { select: { name: true } },
    team: { select: { id: true, name: true, usesResin: true } },
    venue: {
      select: {
        name: true,
        address: true,
        mapsUrl: true,
        latitude: true,
        longitude: true,
        resinPolicy: true,
      },
    },
    matchDetails: {
      include: {
        jerseySet: { select: { name: true, colors: true } },
      },
    },
    attendances: {
      select: {
        memberId: true,
        status: true,
      },
    },
    carpools: {
      select: {
        driverMemberId: true,
        departureLocation: true,
        departureTime: true,
        bookings: {
          select: {
            passengerMemberId: true,
          },
        },
      },
    },
    buffet: {
      select: {
        items: {
          select: {
            title: true,
            unit: true,
            contributions: {
              select: {
                contributorUserId: true,
                contributorMemberId: true,
                quantity: true,
                brought: true,
              },
            },
          },
        },
      },
    },
  },
});

type EventWithCalendarRelations = Prisma.EventGetPayload<
  typeof EVENT_WITH_CALENDAR_RELATIONS
>;

interface TeamMemberSubject {
  memberId: string;
  teamId: string;
  displayName: string;
  isChild: boolean;
  isRsvpSubject: boolean;
}

function mapEventToPersonalSource(
  ev: EventWithCalendarRelations,
  userId: string,
  subjectsByTeam: Map<string, TeamMemberSubject[]>
): CalendarPersonalEventSource {
  const subjects = subjectsByTeam.get(ev.teamId) ?? [];
  const subjectMemberIds = new Set(subjects.map((s) => s.memberId));
  const attendanceByMemberId = new Map(
    ev.attendances.map((a) => [a.memberId, a.status as RsvpStatus])
  );
  const nominatedSet = new Set(ev.matchDetails?.nominatedMemberIds ?? []);

  const rsvps: CalendarEventRsvpContext[] = subjects
    .filter((s) => s.isRsvpSubject)
    .map((s) => ({
      memberId: s.memberId,
      displayName: s.displayName,
      isChild: s.isChild,
      status: attendanceByMemberId.get(s.memberId) ?? "PENDING",
      isNominated: nominatedSet.has(s.memberId),
    }));

  const carpools: CalendarEventCarpoolContext[] = [];
  for (const cp of ev.carpools) {
    if (subjectMemberIds.has(cp.driverMemberId)) {
      carpools.push({
        role: "DRIVER",
        departureLocation: cp.departureLocation,
        departureTime: cp.departureTime,
      });
    } else {
      for (const booking of cp.bookings) {
        const subject = subjects.find(
          (s) => s.memberId === booking.passengerMemberId
        );
        if (subject) {
          carpools.push({
            role: "PASSENGER",
            departureLocation: cp.departureLocation,
            departureTime: cp.departureTime,
            ...(subject.isChild ? { forName: subject.displayName } : {}),
          });
        }
      }
    }
  }

  const buffetContributions: CalendarEventBuffetItemContext[] = [];
  if (ev.buffet) {
    for (const item of ev.buffet.items) {
      for (const c of item.contributions) {
        const isMine =
          c.contributorUserId === userId ||
          (c.contributorMemberId !== null &&
            subjectMemberIds.has(c.contributorMemberId));
        if (isMine) {
          buffetContributions.push({
            title: item.title,
            quantity: c.quantity,
            unit: item.unit,
            brought: c.brought,
          });
        }
      }
    }
  }

  return {
    id: ev.id,
    teamId: ev.teamId,
    teamName: ev.team.name,
    clubName: ev.club.name,
    teamUsesResin: ev.team.usesResin,
    type: ev.type,
    title: ev.title,
    description: ev.description,
    startAt: ev.startAt,
    endAt: ev.endAt,
    meetingAt: ev.meetingAt,
    isCancelled: ev.isCancelled,
    updatedAt: ev.updatedAt,
    venue: ev.venue
      ? {
          name: ev.venue.name,
          address: ev.venue.address,
          mapsUrl: ev.venue.mapsUrl,
          latitude: ev.venue.latitude,
          longitude: ev.venue.longitude,
          resinPolicy: ev.venue.resinPolicy,
        }
      : null,
    matchDetails: ev.matchDetails
      ? {
          opponentName: ev.matchDetails.opponentName,
          isHome: ev.matchDetails.isHome,
          jerseyColor: ev.matchDetails.jerseyColor,
          jerseySetName: ev.matchDetails.jerseySet?.name ?? null,
          jerseySetColors: ev.matchDetails.jerseySet?.colors ?? null,
          homeScoreFull: ev.matchDetails.homeScoreFull,
          awayScoreFull: ev.matchDetails.awayScoreFull,
          updatedAt: ev.matchDetails.updatedAt,
        }
      : null,
    rsvps,
    carpools,
    buffetContributions,
  };
}

export class PrismaCalendarRepository implements CalendarRepository {
  async findUserSettingsByUserId(
    userId: string
  ): Promise<UserCalendarSettingsRecord | null> {
    const row = await prisma.userCalendarSettings.findUnique({
      where: { userId },
    });
    return row ? mapUserSettings(row) : null;
  }

  async findUserSettingsByTokenHash(
    tokenHash: string
  ): Promise<UserCalendarSettingsRecord | null> {
    const row = await prisma.userCalendarSettings.findUnique({
      where: { feedTokenHash: tokenHash },
    });
    return row ? mapUserSettings(row) : null;
  }

  async createUserSettings(input: {
    userId: string;
    feedTokenHash: string;
    feedTokenEncrypted: string;
  }): Promise<UserCalendarSettingsRecord> {
    const row = await prisma.userCalendarSettings.create({
      data: {
        userId: input.userId,
        feedTokenHash: input.feedTokenHash,
        feedTokenEncrypted: input.feedTokenEncrypted,
      },
    });
    return mapUserSettings(row);
  }

  async updateUserPreferences(
    userId: string,
    preferences: Partial<CalendarPreferencesDTO>
  ): Promise<UserCalendarSettingsRecord> {
    const row = await prisma.userCalendarSettings.update({
      where: { userId },
      data: {
        ...(preferences.selectedTeamIds !== undefined
          ? { selectedTeamIds: preferences.selectedTeamIds }
          : {}),
        ...(preferences.includeTraining !== undefined
          ? { includeTraining: preferences.includeTraining }
          : {}),
        ...(preferences.includeMatch !== undefined
          ? { includeMatch: preferences.includeMatch }
          : {}),
        ...(preferences.includeTournament !== undefined
          ? { includeTournament: preferences.includeTournament }
          : {}),
        ...(preferences.includeClubEvent !== undefined
          ? { includeClubEvent: preferences.includeClubEvent }
          : {}),
        ...(preferences.includeDuties !== undefined
          ? { includeDuties: preferences.includeDuties }
          : {}),
        ...(preferences.includeBuffetNotes !== undefined
          ? { includeBuffetNotes: preferences.includeBuffetNotes }
          : {}),
        ...(preferences.blockFromMeetingTime !== undefined
          ? { blockFromMeetingTime: preferences.blockFromMeetingTime }
          : {}),
        ...(preferences.hideDeclinedEvents !== undefined
          ? { hideDeclinedEvents: preferences.hideDeclinedEvents }
          : {}),
        ...(preferences.reminderMinutes !== undefined
          ? { reminderMinutes: preferences.reminderMinutes }
          : {}),
        ...(preferences.emailShortNoticeChanges !== undefined
          ? { emailShortNoticeChanges: preferences.emailShortNoticeChanges }
          : {}),
      },
    });
    return mapUserSettings(row);
  }

  async rotateUserFeedToken(
    userId: string,
    feedTokenHash: string,
    feedTokenEncrypted: string,
    rotatedAt: Date
  ): Promise<UserCalendarSettingsRecord> {
    const row = await prisma.userCalendarSettings.update({
      where: { userId },
      data: {
        feedTokenHash,
        feedTokenEncrypted,
        feedRotatedAt: rotatedAt,
      },
    });
    return mapUserSettings(row);
  }

  async recordUserFeedAccess(userId: string, accessedAt: Date): Promise<void> {
    await prisma.userCalendarSettings.update({
      where: { userId },
      data: {
        feedLastAccessedAt: accessedAt,
        feedAccessCount: { increment: 1 },
      },
    });
  }

  private async loadUserTeamContext(userId: string): Promise<{
    userName: string;
    availableTeams: CalendarSelectableTeamDTO[];
    teamIds: string[];
    allRelevantMemberIds: string[];
    subjectsByTeam: Map<string, TeamMemberSubject[]>;
    memberNameById: Map<string, { name: string; isChild: boolean }>;
  }> {
    const [user, memberships, guardianLinks] = await Promise.all([
      prisma.user.findUnique({
        where: { id: userId },
        select: { name: true },
      }),
      prisma.teamMember.findMany({
        where: { userId },
        include: {
          club: { select: { name: true } },
          team: { select: { id: true, name: true } },
        },
        orderBy: [{ club: { name: "asc" } }, { team: { name: "asc" } }],
      }),
      prisma.guardianLink.findMany({
        where: { guardianUserId: userId },
        include: {
          childMember: {
            include: {
              club: { select: { name: true } },
              team: { select: { id: true, name: true } },
            },
          },
        },
      }),
    ]);

    const teamMeta = new Map<
      string,
      { teamName: string; clubName: string; relationParts: string[] }
    >();
    const subjectsByTeam = new Map<string, TeamMemberSubject[]>();
    const memberNameById = new Map<string, { name: string; isChild: boolean }>();
    const allRelevantMemberIds = new Set<string>();

    const addSubject = (teamId: string, subject: TeamMemberSubject) => {
      const list = subjectsByTeam.get(teamId) ?? [];
      if (!list.some((s) => s.memberId === subject.memberId)) {
        list.push(subject);
        subjectsByTeam.set(teamId, list);
      }
      allRelevantMemberIds.add(subject.memberId);
      memberNameById.set(subject.memberId, {
        name: subject.displayName,
        isChild: subject.isChild,
      });
    };

    for (const m of memberships) {
      const roles = normalizeMemberRoles({
        roles: m.roles,
        role: m.role,
        isClubAdmin: m.isClubAdmin,
      });
      const existing = teamMeta.get(m.teamId) ?? {
        teamName: m.team.name,
        clubName: m.club.name,
        relationParts: [],
      };
      existing.relationParts.push(formatMemberRoles(roles));
      teamMeta.set(m.teamId, existing);

      addSubject(m.teamId, {
        memberId: m.id,
        teamId: m.teamId,
        displayName: `${m.firstName} ${m.lastName}`.trim(),
        isChild: false,
        isRsvpSubject: hasMemberRole({ role: m.role, roles }, "PLAYER"),
      });
    }

    for (const g of guardianLinks) {
      const child = g.childMember;
      const existing = teamMeta.get(child.teamId) ?? {
        teamName: child.team.name,
        clubName: child.club.name,
        relationParts: [],
      };
      const childLabel = `Kind: ${child.firstName}`;
      if (!existing.relationParts.includes(childLabel)) {
        existing.relationParts.push(childLabel);
      }
      teamMeta.set(child.teamId, existing);

      addSubject(child.teamId, {
        memberId: child.id,
        teamId: child.teamId,
        displayName: `${child.firstName} ${child.lastName}`.trim(),
        isChild: true,
        isRsvpSubject: true,
      });
    }

    const availableTeams: CalendarSelectableTeamDTO[] = Array.from(
      teamMeta.entries()
    )
      .map(([teamId, info]) => ({
        teamId,
        teamName: info.teamName,
        clubName: info.clubName,
        relationLabel: info.relationParts.join(" · "),
      }))
      .sort((a, b) => a.teamName.localeCompare(b.teamName, "de"));

    return {
      userName: user?.name ?? "ThrowOff",
      availableTeams,
      teamIds: availableTeams.map((t) => t.teamId),
      allRelevantMemberIds: Array.from(allRelevantMemberIds),
      subjectsByTeam,
      memberNameById,
    };
  }

  async loadPersonalCalendarDataset(
    userId: string,
    window: { from: Date; to: Date }
  ): Promise<PersonalCalendarDataset> {
    const ctx = await this.loadUserTeamContext(userId);

    const [eventsRaw, dutyAssignmentsRaw] = await Promise.all([
      ctx.teamIds.length > 0
        ? prisma.event.findMany({
            where: {
              teamId: { in: ctx.teamIds },
              startAt: { gte: window.from, lte: window.to },
            },
            ...EVENT_WITH_CALENDAR_RELATIONS,
            orderBy: { startAt: "asc" },
          })
        : Promise.resolve([]),
      ctx.allRelevantMemberIds.length > 0
        ? prisma.workDutyAssignment.findMany({
            where: {
              assignedMemberId: { in: ctx.allRelevantMemberIds },
              status: { in: ["ASSIGNED", "SWAP_REQUESTED"] },
            },
            include: {
              duty: {
                include: {
                  club: { select: { name: true } },
                  team: { select: { name: true } },
                  assignedTeam: { select: { name: true } },
                  jerseySet: { select: { careInstructions: true } },
                  matchday: {
                    include: {
                      venue: {
                        select: {
                          name: true,
                          address: true,
                          mapsUrl: true,
                          latitude: true,
                          longitude: true,
                          resinPolicy: true,
                        },
                      },
                    },
                  },
                  event: {
                    include: {
                      venue: {
                        select: {
                          name: true,
                          address: true,
                          mapsUrl: true,
                          latitude: true,
                          longitude: true,
                          resinPolicy: true,
                        },
                      },
                    },
                  },
                },
              },
            },
          })
        : Promise.resolve([]),
    ]);

    const events = eventsRaw.map((ev) =>
      mapEventToPersonalSource(ev, userId, ctx.subjectsByTeam)
    );

    const duties: CalendarPersonalDutySource[] = [];
    for (const assignment of dutyAssignmentsRaw) {
      const duty = assignment.duty;
      const startAt =
        duty.startAt ?? duty.event?.startAt ?? duty.matchday?.date ?? null;
      if (!startAt) continue;
      if (startAt < window.from || startAt > window.to) continue;

      const memberInfo = assignment.assignedMemberId
        ? ctx.memberNameById.get(assignment.assignedMemberId)
        : undefined;
      const venue = duty.event?.venue ?? duty.matchday?.venue ?? null;
      const updatedAt =
        assignment.updatedAt > duty.updatedAt
          ? assignment.updatedAt
          : duty.updatedAt;

      duties.push({
        assignmentId: assignment.id,
        dutyId: duty.id,
        teamName: duty.team?.name ?? duty.assignedTeam?.name ?? null,
        clubName: duty.club.name,
        category: duty.category,
        title: duty.title,
        description: duty.description,
        status:
          assignment.status === "SWAP_REQUESTED"
            ? "SWAP_REQUESTED"
            : "ASSIGNED",
        assigneeDisplayName: memberInfo?.name ?? ctx.userName,
        isChild: memberInfo?.isChild ?? false,
        startAt,
        endAt: duty.endAt ?? duty.event?.endAt ?? null,
        hoursCredit: duty.hoursCredit,
        venue: venue
          ? {
              name: venue.name,
              address: venue.address,
              mapsUrl: venue.mapsUrl,
              latitude: venue.latitude,
              longitude: venue.longitude,
              resinPolicy: venue.resinPolicy,
            }
          : null,
        jerseyCareInstructions: duty.jerseySet?.careInstructions ?? null,
        updatedAt,
      });
    }

    return {
      userId,
      userName: ctx.userName,
      availableTeams: ctx.availableTeams,
      events,
      duties,
    };
  }

  async loadSingleEventForUser(
    userId: string,
    teamId: string,
    eventId: string
  ): Promise<CalendarPersonalEventSource | null> {
    const [ctx, ev] = await Promise.all([
      this.loadUserTeamContext(userId),
      prisma.event.findFirst({
        where: { id: eventId, teamId },
        ...EVENT_WITH_CALENDAR_RELATIONS,
      }),
    ]);
    if (!ev) return null;
    return mapEventToPersonalSource(ev, userId, ctx.subjectsByTeam);
  }

  async findTeamFeedByTeamId(
    teamId: string
  ): Promise<TeamCalendarFeedRecord | null> {
    const row = await prisma.teamCalendarFeed.findUnique({
      where: { teamId },
      include: {
        team: { select: { name: true, usesResin: true } },
        club: { select: { name: true } },
      },
    });
    return row ? mapTeamFeed(row) : null;
  }

  async findTeamFeedByTokenHash(
    tokenHash: string
  ): Promise<TeamCalendarFeedRecord | null> {
    const row = await prisma.teamCalendarFeed.findUnique({
      where: { feedTokenHash: tokenHash },
      include: {
        team: { select: { name: true, usesResin: true } },
        club: { select: { name: true } },
      },
    });
    return row ? mapTeamFeed(row) : null;
  }

  async upsertTeamFeed(input: {
    clubId: string;
    teamId: string;
    createdByUserId: string;
    feedTokenHash: string;
    feedTokenEncrypted: string;
    isEnabled?: boolean;
    includeTraining?: boolean;
    includeMatch?: boolean;
    includeTournament?: boolean;
    includeClubEvent?: boolean;
    blockFromMeetingTime?: boolean;
  }): Promise<TeamCalendarFeedRecord> {
    const row = await prisma.teamCalendarFeed.upsert({
      where: { teamId: input.teamId },
      create: {
        clubId: input.clubId,
        teamId: input.teamId,
        createdByUserId: input.createdByUserId,
        feedTokenHash: input.feedTokenHash,
        feedTokenEncrypted: input.feedTokenEncrypted,
        isEnabled: input.isEnabled ?? false,
        includeTraining: input.includeTraining ?? false,
        includeMatch: input.includeMatch ?? true,
        includeTournament: input.includeTournament ?? true,
        includeClubEvent: input.includeClubEvent ?? true,
        blockFromMeetingTime: input.blockFromMeetingTime ?? false,
      },
      update: {
        ...(input.isEnabled !== undefined ? { isEnabled: input.isEnabled } : {}),
        ...(input.includeTraining !== undefined
          ? { includeTraining: input.includeTraining }
          : {}),
        ...(input.includeMatch !== undefined
          ? { includeMatch: input.includeMatch }
          : {}),
        ...(input.includeTournament !== undefined
          ? { includeTournament: input.includeTournament }
          : {}),
        ...(input.includeClubEvent !== undefined
          ? { includeClubEvent: input.includeClubEvent }
          : {}),
        ...(input.blockFromMeetingTime !== undefined
          ? { blockFromMeetingTime: input.blockFromMeetingTime }
          : {}),
      },
      include: {
        team: { select: { name: true, usesResin: true } },
        club: { select: { name: true } },
      },
    });
    return mapTeamFeed(row);
  }

  async rotateTeamFeedToken(
    teamId: string,
    feedTokenHash: string,
    feedTokenEncrypted: string
  ): Promise<TeamCalendarFeedRecord> {
    const row = await prisma.teamCalendarFeed.update({
      where: { teamId },
      data: {
        feedTokenHash,
        feedTokenEncrypted,
      },
      include: {
        team: { select: { name: true, usesResin: true } },
        club: { select: { name: true } },
      },
    });
    return mapTeamFeed(row);
  }

  async recordTeamFeedAccess(teamId: string, accessedAt: Date): Promise<void> {
    await prisma.teamCalendarFeed.update({
      where: { teamId },
      data: { lastAccessedAt: accessedAt },
    });
  }

  async loadTeamPublicEvents(
    teamId: string,
    window: { from: Date; to: Date }
  ): Promise<TeamPublicEventSource[]> {
    const rows = await prisma.event.findMany({
      where: {
        teamId,
        startAt: { gte: window.from, lte: window.to },
      },
      include: {
        club: { select: { name: true } },
        team: { select: { name: true, usesResin: true } },
        venue: {
          select: {
            name: true,
            address: true,
            mapsUrl: true,
            latitude: true,
            longitude: true,
            resinPolicy: true,
          },
        },
        matchDetails: {
          include: {
            jerseySet: { select: { name: true, colors: true } },
          },
        },
      },
      orderBy: { startAt: "asc" },
    });

    return rows.map((ev) => ({
      id: ev.id,
      teamId: ev.teamId,
      teamName: ev.team.name,
      clubName: ev.club.name,
      teamUsesResin: ev.team.usesResin,
      type: ev.type,
      title: ev.title,
      description: ev.description,
      startAt: ev.startAt,
      endAt: ev.endAt,
      meetingAt: ev.meetingAt,
      isCancelled: ev.isCancelled,
      updatedAt: ev.updatedAt,
      venue: ev.venue
        ? {
            name: ev.venue.name,
            address: ev.venue.address,
            mapsUrl: ev.venue.mapsUrl,
            latitude: ev.venue.latitude,
            longitude: ev.venue.longitude,
            resinPolicy: ev.venue.resinPolicy,
          }
        : null,
      matchDetails: ev.matchDetails
        ? {
            opponentName: ev.matchDetails.opponentName,
            isHome: ev.matchDetails.isHome,
            jerseyColor: ev.matchDetails.jerseyColor,
            jerseySetName: ev.matchDetails.jerseySet?.name ?? null,
            jerseySetColors: ev.matchDetails.jerseySet?.colors ?? null,
            homeScoreFull: ev.matchDetails.homeScoreFull,
            awayScoreFull: ev.matchDetails.awayScoreFull,
            updatedAt: ev.matchDetails.updatedAt,
          }
        : null,
    }));
  }

  async listConnectionsByUserId(
    userId: string
  ): Promise<ExternalCalendarConnectionRecord[]> {
    const rows = await prisma.externalCalendarConnection.findMany({
      where: { userId },
      include: { _count: { select: { mappings: true } } },
      orderBy: { provider: "asc" },
    });
    return rows.map(mapConnection);
  }

  async findConnectionById(
    connectionId: string
  ): Promise<ExternalCalendarConnectionRecord | null> {
    const row = await prisma.externalCalendarConnection.findUnique({
      where: { id: connectionId },
      include: { _count: { select: { mappings: true } } },
    });
    return row ? mapConnection(row) : null;
  }

  async findConnectionByUserAndProvider(
    userId: string,
    provider: ExternalCalendarProvider
  ): Promise<ExternalCalendarConnectionRecord | null> {
    const row = await prisma.externalCalendarConnection.findUnique({
      where: { userId_provider: { userId, provider } },
      include: { _count: { select: { mappings: true } } },
    });
    return row ? mapConnection(row) : null;
  }

  async listActiveConnectionIdsForUsers(userIds: string[]): Promise<string[]> {
    const unique = Array.from(new Set(userIds.filter(Boolean)));
    if (unique.length === 0) return [];
    const rows = await prisma.externalCalendarConnection.findMany({
      where: {
        userId: { in: unique },
        status: { in: ["ACTIVE", "ERROR"] },
      },
      select: { id: true },
    });
    return rows.map((r) => r.id);
  }

  async listActiveConnectionIdsForTeam(teamId: string): Promise<string[]> {
    const [members, guardians] = await Promise.all([
      prisma.teamMember.findMany({
        where: { teamId, userId: { not: null } },
        select: { userId: true },
      }),
      prisma.guardianLink.findMany({
        where: { childMember: { teamId } },
        select: { guardianUserId: true },
      }),
    ]);

    const userIds = Array.from(
      new Set([
        ...members
          .map((m) => m.userId)
          .filter((id): id is string => Boolean(id)),
        ...guardians.map((g) => g.guardianUserId),
      ])
    );
    return this.listActiveConnectionIdsForUsers(userIds);
  }

  async listAllActiveConnectionIds(): Promise<string[]> {
    const rows = await prisma.externalCalendarConnection.findMany({
      where: { status: { in: ["ACTIVE", "ERROR"] } },
      select: { id: true },
    });
    return rows.map((r) => r.id);
  }

  async upsertConnection(input: {
    userId: string;
    provider: ExternalCalendarProvider;
    status: ExternalCalendarConnectionStatus;
    externalAccountEmail: string | null;
    externalCalendarId?: string | null;
    externalCalendarName?: string;
    accessTokenEncrypted: string;
    refreshTokenEncrypted: string | null;
    tokenExpiresAt: Date | null;
    grantedScopes: string | null;
  }): Promise<ExternalCalendarConnectionRecord> {
    const row = await prisma.externalCalendarConnection.upsert({
      where: {
        userId_provider: {
          userId: input.userId,
          provider: input.provider,
        },
      },
      create: {
        userId: input.userId,
        provider: input.provider,
        status: input.status,
        externalAccountEmail: input.externalAccountEmail,
        externalCalendarId: input.externalCalendarId ?? null,
        externalCalendarName: input.externalCalendarName ?? "ThrowOff",
        accessTokenEncrypted: input.accessTokenEncrypted,
        refreshTokenEncrypted: input.refreshTokenEncrypted,
        tokenExpiresAt: input.tokenExpiresAt,
        grantedScopes: input.grantedScopes,
      },
      update: {
        status: input.status,
        externalAccountEmail: input.externalAccountEmail,
        ...(input.externalCalendarId !== undefined
          ? { externalCalendarId: input.externalCalendarId }
          : {}),
        ...(input.externalCalendarName !== undefined
          ? { externalCalendarName: input.externalCalendarName }
          : {}),
        accessTokenEncrypted: input.accessTokenEncrypted,
        refreshTokenEncrypted: input.refreshTokenEncrypted,
        tokenExpiresAt: input.tokenExpiresAt,
        grantedScopes: input.grantedScopes,
        lastSyncError: null,
        consecutiveErrors: 0,
      },
      include: { _count: { select: { mappings: true } } },
    });
    return mapConnection(row);
  }

  async updateConnectionState(
    connectionId: string,
    patch: {
      status?: ExternalCalendarConnectionStatus;
      externalCalendarId?: string | null;
      externalAccountEmail?: string | null;
      accessTokenEncrypted?: string;
      refreshTokenEncrypted?: string | null;
      tokenExpiresAt?: Date | null;
      lastSyncedAt?: Date | null;
      lastSyncError?: string | null;
      consecutiveErrors?: number;
    }
  ): Promise<ExternalCalendarConnectionRecord> {
    const row = await prisma.externalCalendarConnection.update({
      where: { id: connectionId },
      data: patch,
      include: { _count: { select: { mappings: true } } },
    });
    return mapConnection(row);
  }

  async deleteConnection(connectionId: string): Promise<void> {
    await prisma.externalCalendarConnection.delete({
      where: { id: connectionId },
    });
  }

  async listMappingsByConnectionId(
    connectionId: string
  ): Promise<ExternalCalendarEventMappingRecord[]> {
    return prisma.externalCalendarEventMapping.findMany({
      where: { connectionId },
    });
  }

  async upsertMapping(input: {
    connectionId: string;
    sourceKey: string;
    externalEventId: string;
    contentHash: string;
    lastSyncedAt: Date;
  }): Promise<void> {
    await prisma.externalCalendarEventMapping.upsert({
      where: {
        connectionId_sourceKey: {
          connectionId: input.connectionId,
          sourceKey: input.sourceKey,
        },
      },
      create: input,
      update: {
        externalEventId: input.externalEventId,
        contentHash: input.contentHash,
        lastSyncedAt: input.lastSyncedAt,
      },
    });
  }

  async deleteMappingsBySourceKeys(
    connectionId: string,
    sourceKeys: string[]
  ): Promise<void> {
    if (sourceKeys.length === 0) return;
    await prisma.externalCalendarEventMapping.deleteMany({
      where: {
        connectionId,
        sourceKey: { in: sourceKeys },
      },
    });
  }

  async deleteAllMappings(connectionId: string): Promise<void> {
    await prisma.externalCalendarEventMapping.deleteMany({
      where: { connectionId },
    });
  }

  async createOAuthState(input: {
    stateHash: string;
    userId: string;
    provider: ExternalCalendarProvider;
    codeVerifierEncrypted: string;
    returnTarget: "web" | "mobile";
    expiresAt: Date;
  }): Promise<void> {
    await prisma.calendarOAuthState.create({
      data: input,
    });
  }

  async consumeOAuthState(
    stateHash: string
  ): Promise<CalendarOAuthStateRecord | null> {
    const existing = await prisma.calendarOAuthState.findUnique({
      where: { stateHash },
    });
    if (!existing) return null;
    await prisma.calendarOAuthState
      .delete({ where: { id: existing.id } })
      .catch(() => {});
    return {
      id: existing.id,
      stateHash: existing.stateHash,
      userId: existing.userId,
      provider: existing.provider,
      codeVerifierEncrypted: existing.codeVerifierEncrypted,
      returnTarget: existing.returnTarget === "mobile" ? "mobile" : "web",
      expiresAt: existing.expiresAt,
    };
  }

  async deleteExpiredOAuthStates(now: Date): Promise<number> {
    const result = await prisma.calendarOAuthState.deleteMany({
      where: { expiresAt: { lt: now } },
    });
    return result.count;
  }
}
