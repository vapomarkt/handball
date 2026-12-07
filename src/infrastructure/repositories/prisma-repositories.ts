import {
  ClubLogoRecord,
  ClubRepository,
  ClubWithDetails,
  GuardianRepository,
  InviteRepository,
  InviteWithContext,
  MemberRepository,
  TeamRecord,
  TeamRepository,
  UserAvatarRecord,
  UserAvatarRepository,
  UserLookupRepository,
  UserProfileRecord,
} from "@/domain/adapters/repositories";
import { ClubDTO, SeasonDTO } from "@/domain/schemas/club";
import {
  getPrimaryMemberRole,
  InviteType,
  MemberRole,
  normalizeMemberRoles,
  TeamGender,
} from "@/domain/schemas/handball";
import { LeagueAgeGroup } from "@/domain/schemas/league-catalog";
import { GuardianLinkDTO, TeamInviteEntity } from "@/domain/schemas/invite";
import {
  CreateTeamMemberInput,
  TeamMemberEntity,
  UpdateTeamMemberInput,
} from "@/domain/schemas/member";
import { calendarIsoToUtcDate } from "@/domain/services/availability-helpers";
import { prisma } from "../db/prisma";

const CLUB_BASE_SELECT = {
  id: true,
  name: true,
  shortName: true,
  slug: true,
  city: true,
  logoUrl: true,
  createdAt: true,
} as const;

function mapClub(c: {
  id: string;
  name: string;
  shortName: string | null;
  slug: string;
  city: string | null;
  logoUrl: string | null;
  createdAt: Date;
}): ClubDTO {
  return {
    id: c.id,
    name: c.name,
    shortName: c.shortName,
    slug: c.slug,
    city: c.city,
    logoUrl: c.logoUrl,
    createdAt: c.createdAt.toISOString(),
  };
}

function mapSeason(s: {
  id: string;
  clubId: string;
  name: string;
  startDate: Date | null;
  endDate: Date | null;
  isActive: boolean;
}): SeasonDTO {
  return {
    id: s.id,
    clubId: s.clubId,
    name: s.name,
    startDate: s.startDate ? s.startDate.toISOString() : null,
    endDate: s.endDate ? s.endDate.toISOString() : null,
    isActive: s.isActive,
  };
}

export class PrismaClubRepository implements ClubRepository {
  async findClubsForUser(userId: string): Promise<ClubDTO[]> {
    const clubs = await prisma.club.findMany({
      where: {
        members: {
          some: { userId },
        },
      },
      select: CLUB_BASE_SELECT,
      orderBy: { name: "asc" },
    });
    return clubs.map(mapClub);
  }

  async findByIdWithDetails(clubId: string): Promise<ClubWithDetails | null> {
    const club = await prisma.club.findUnique({
      where: { id: clubId },
      select: {
        ...CLUB_BASE_SELECT,
        seasons: { orderBy: [{ isActive: "desc" }, { name: "desc" }] },
        teams: {
          include: {
            season: { select: { name: true } },
            leagueGroupTeam: {
              select: {
                id: true,
                name: true,
                leagueGroup: { select: { name: true } },
              },
            },
            _count: { select: { members: true } },
          },
          orderBy: { name: "asc" },
        },
      },
    });
    if (!club) return null;

    return {
      club: mapClub(club),
      seasons: club.seasons.map(mapSeason),
      teams: club.teams.map((t) => ({
        id: t.id,
        clubId: t.clubId,
        seasonId: t.seasonId,
        name: t.name,
        category: t.category,
        ageGroup: t.ageGroup,
        gender: t.gender,
        usesResin: t.usesResin,
        leagueId: t.leagueId,
        leagueName: t.leagueName,
        leagueGroupTeamId: t.leagueGroupTeamId,
        leagueGroupName: t.leagueGroupTeam?.leagueGroup.name ?? null,
        leagueOfficialTeamName: t.leagueGroupTeam?.name ?? null,
        seasonName: t.season.name,
        clubName: club.name,
        memberCount: t._count.members,
      })),
    };
  }

  async findBySlug(slug: string): Promise<ClubDTO | null> {
    const club = await prisma.club.findUnique({
      where: { slug },
      select: CLUB_BASE_SELECT,
    });
    return club ? mapClub(club) : null;
  }

  async findLogoById(clubId: string): Promise<ClubLogoRecord | null> {
    const club = await prisma.club.findUnique({
      where: { id: clubId },
      select: {
        logoData: true,
        logoMimeType: true,
        updatedAt: true,
      },
    });
    if (!club?.logoData || !club.logoMimeType) return null;
    return {
      data: new Uint8Array(club.logoData),
      mimeType: club.logoMimeType,
      updatedAt: club.updatedAt,
    };
  }

  async updateLogo(
    clubId: string,
    logo: { data: Uint8Array; mimeType: string; logoUrl: string } | null
  ): Promise<ClubDTO> {
    const club = await prisma.club.update({
      where: { id: clubId },
      data: logo
        ? {
            logoData: Uint8Array.from(logo.data),
            logoMimeType: logo.mimeType,
            logoUrl: logo.logoUrl,
          }
        : {
            logoData: null,
            logoMimeType: null,
            logoUrl: null,
          },
      select: CLUB_BASE_SELECT,
    });
    return mapClub(club);
  }

  async createClubWithSeason(input: {
    name: string;
    shortName?: string | null;
    slug: string;
    city?: string | null;
    seasonName: string;
    seasonStartDate?: Date | null;
    seasonEndDate?: Date | null;
  }): Promise<{ club: ClubDTO; season: SeasonDTO }> {
    const result = await prisma.$transaction(async (tx) => {
      const club = await tx.club.create({
        data: {
          name: input.name,
          shortName: input.shortName ?? null,
          slug: input.slug,
          city: input.city ?? null,
        },
        select: CLUB_BASE_SELECT,
      });
      const season = await tx.season.create({
        data: {
          clubId: club.id,
          name: input.seasonName,
          startDate: input.seasonStartDate ?? null,
          endDate: input.seasonEndDate ?? null,
          isActive: true,
        },
      });
      return { club, season };
    });

    return {
      club: mapClub(result.club),
      season: mapSeason(result.season),
    };
  }

  async createSeason(input: {
    clubId: string;
    name: string;
    startDate?: Date | null;
    endDate?: Date | null;
    isActive: boolean;
  }): Promise<SeasonDTO> {
    const season = await prisma.season.create({
      data: {
        clubId: input.clubId,
        name: input.name,
        startDate: input.startDate ?? null,
        endDate: input.endDate ?? null,
        isActive: input.isActive,
      },
    });
    return mapSeason(season);
  }
}

const TEAM_INCLUDE = {
  season: { select: { name: true } },
  club: { select: { name: true } },
  leagueGroupTeam: {
    select: {
      id: true,
      name: true,
      leagueGroup: { select: { name: true } },
    },
  },
  _count: { select: { members: true } },
} as const;

export class PrismaTeamRepository implements TeamRepository {
  async findById(teamId: string): Promise<TeamRecord | null> {
    const t = await prisma.team.findUnique({
      where: { id: teamId },
      include: TEAM_INCLUDE,
    });
    if (!t) return null;
    return {
      id: t.id,
      clubId: t.clubId,
      seasonId: t.seasonId,
      name: t.name,
      category: t.category,
      ageGroup: t.ageGroup,
      gender: t.gender,
      usesResin: t.usesResin,
      leagueId: t.leagueId,
      leagueName: t.leagueName,
      leagueGroupTeamId: t.leagueGroupTeamId,
      leagueGroupName: t.leagueGroupTeam?.leagueGroup.name ?? null,
      leagueOfficialTeamName: t.leagueGroupTeam?.name ?? null,
      seasonName: t.season.name,
      clubName: t.club.name,
      memberCount: t._count.members,
    };
  }

  async findByClubId(clubId: string): Promise<TeamRecord[]> {
    const teams = await prisma.team.findMany({
      where: { clubId },
      include: TEAM_INCLUDE,
      orderBy: { name: "asc" },
    });
    return teams.map((t) => ({
      id: t.id,
      clubId: t.clubId,
      seasonId: t.seasonId,
      name: t.name,
      category: t.category,
      ageGroup: t.ageGroup,
      gender: t.gender,
      usesResin: t.usesResin,
      leagueId: t.leagueId,
      leagueName: t.leagueName,
      leagueGroupTeamId: t.leagueGroupTeamId,
      leagueGroupName: t.leagueGroupTeam?.leagueGroup.name ?? null,
      leagueOfficialTeamName: t.leagueGroupTeam?.name ?? null,
      seasonName: t.season.name,
      clubName: t.club.name,
      memberCount: t._count.members,
    }));
  }

  async create(input: {
    clubId: string;
    seasonId: string;
    name: string;
    category: string;
    ageGroup?: LeagueAgeGroup | null;
    gender: TeamGender;
    usesResin?: boolean;
    leagueId?: string | null;
    leagueName?: string | null;
    leagueGroupTeamId?: string | null;
    autoCompetitionSync?: boolean;
    directoryFederationCode?: string | null;
    directoryRegionCode?: string | null;
    directoryExternalClubId?: string | null;
    directoryClubName?: string | null;
    directoryTeamOrdinal?: number;
    directoryOutOfCompetition?: boolean;
  }): Promise<TeamRecord> {
    const t = await prisma.team.create({
      data: {
        clubId: input.clubId,
        seasonId: input.seasonId,
        name: input.name,
        category: input.category,
        ageGroup: input.ageGroup ?? null,
        gender: input.gender,
        usesResin: input.usesResin ?? true,
        leagueId: input.leagueId ?? null,
        leagueName: input.leagueName ?? null,
        leagueGroupTeamId: input.leagueGroupTeamId ?? null,
        ...(input.autoCompetitionSync !== undefined
          ? { autoCompetitionSync: input.autoCompetitionSync }
          : {}),
        ...(input.directoryFederationCode !== undefined
          ? { directoryFederationCode: input.directoryFederationCode }
          : {}),
        ...(input.directoryRegionCode !== undefined
          ? { directoryRegionCode: input.directoryRegionCode }
          : {}),
        ...(input.directoryExternalClubId !== undefined
          ? { directoryExternalClubId: input.directoryExternalClubId }
          : {}),
        ...(input.directoryClubName !== undefined
          ? { directoryClubName: input.directoryClubName }
          : {}),
        ...(input.directoryTeamOrdinal !== undefined
          ? { directoryTeamOrdinal: input.directoryTeamOrdinal }
          : {}),
        ...(input.directoryOutOfCompetition !== undefined
          ? { directoryOutOfCompetition: input.directoryOutOfCompetition }
          : {}),
      },
      include: TEAM_INCLUDE,
    });
    return {
      id: t.id,
      clubId: t.clubId,
      seasonId: t.seasonId,
      name: t.name,
      category: t.category,
      ageGroup: t.ageGroup,
      gender: t.gender,
      usesResin: t.usesResin,
      leagueId: t.leagueId,
      leagueName: t.leagueName,
      leagueGroupTeamId: t.leagueGroupTeamId,
      leagueGroupName: t.leagueGroupTeam?.leagueGroup.name ?? null,
      leagueOfficialTeamName: t.leagueGroupTeam?.name ?? null,
      seasonName: t.season.name,
      clubName: t.club.name,
      memberCount: t._count.members,
    };
  }

  async update(
    teamId: string,
    input: {
      name?: string;
      category?: string;
      ageGroup?: LeagueAgeGroup | null;
      gender?: TeamGender;
      usesResin?: boolean;
      leagueId?: string | null;
      leagueName?: string | null;
      leagueGroupTeamId?: string | null;
      autoCompetitionSync?: boolean;
      directoryFederationCode?: string | null;
      directoryRegionCode?: string | null;
      directoryExternalClubId?: string | null;
      directoryClubName?: string | null;
      directoryTeamOrdinal?: number;
      directoryOutOfCompetition?: boolean;
    }
  ): Promise<TeamRecord> {
    const t = await prisma.team.update({
      where: { id: teamId },
      data: input,
      include: TEAM_INCLUDE,
    });
    return {
      id: t.id,
      clubId: t.clubId,
      seasonId: t.seasonId,
      name: t.name,
      category: t.category,
      ageGroup: t.ageGroup,
      gender: t.gender,
      usesResin: t.usesResin,
      leagueId: t.leagueId,
      leagueName: t.leagueName,
      leagueGroupTeamId: t.leagueGroupTeamId,
      leagueGroupName: t.leagueGroupTeam?.leagueGroup.name ?? null,
      leagueOfficialTeamName: t.leagueGroupTeam?.name ?? null,
      seasonName: t.season.name,
      clubName: t.club.name,
      memberCount: t._count.members,
    };
  }
}

const MEMBER_USER_INCLUDE = {
  user: { select: { image: true } },
} as const;

function mapMember(
  row: Omit<TeamMemberEntity, "avatarUrl"> & {
    user?: { image: string | null } | null;
  }
): TeamMemberEntity {
  const { user, ...rest } = row;
  return {
    ...rest,
    avatarUrl: user?.image ?? null,
  };
}

export class PrismaMemberRepository implements MemberRepository {
  async findByTeamId(teamId: string): Promise<TeamMemberEntity[]> {
    const rows = await prisma.teamMember.findMany({
      where: { teamId },
      include: MEMBER_USER_INCLUDE,
      orderBy: [
        { role: "asc" },
        { jerseyNumber: "asc" },
        { lastName: "asc" },
        { firstName: "asc" },
      ],
    });
    return rows.map(mapMember);
  }

  async findById(memberId: string): Promise<TeamMemberEntity | null> {
    const row = await prisma.teamMember.findUnique({
      where: { id: memberId },
      include: MEMBER_USER_INCLUDE,
    });
    return row ? mapMember(row) : null;
  }

  async findByTeamAndUser(
    teamId: string,
    userId: string
  ): Promise<TeamMemberEntity | null> {
    const row = await prisma.teamMember.findFirst({
      where: { teamId, userId },
      include: MEMBER_USER_INCLUDE,
    });
    return row ? mapMember(row) : null;
  }

  async create(
    clubId: string,
    teamId: string,
    input: CreateTeamMemberInput & { userId?: string | null }
  ): Promise<TeamMemberEntity> {
    const roles = normalizeMemberRoles({
      roles: input.roles,
      role: input.role,
      isClubAdmin: input.isClubAdmin,
    });
    const primaryRole = getPrimaryMemberRole(
      roles,
      input.roles ? null : input.role
    );
    const row = await prisma.teamMember.create({
      data: {
        clubId,
        teamId,
        userId: input.userId ?? null,
        firstName: input.firstName,
        lastName: input.lastName,
        role: primaryRole,
        roles,
        isClubAdmin: roles.includes("CLUB_ADMIN"),
        jerseyNumber: input.jerseyNumber ?? null,
        primaryPosition: input.primaryPosition ?? null,
        secondaryPosition: input.secondaryPosition ?? null,
        throwingHand: input.throwingHand ?? null,
        availabilityStatus: input.availabilityStatus,
        teamRoles: input.teamRoles ?? [],
        isMinor: input.isMinor ?? false,
        passNumber: input.passNumber ?? null,
        injuryNote: input.injuryNote ?? null,
        injuryBodyArea: input.injuryBodyArea ?? null,
        injuryCapability: input.injuryCapability ?? null,
        medicalSportsBan: input.medicalSportsBan ?? false,
        unavailableUntil: calendarIsoToUtcDate(input.unavailableUntil),
        emergencyContact: input.emergencyContact ?? null,
        email: input.email ?? null,
        phone: input.phone ?? null,
      },
      include: MEMBER_USER_INCLUDE,
    });
    return mapMember(row);
  }

  async update(
    memberId: string,
    input: UpdateTeamMemberInput
  ): Promise<TeamMemberEntity> {
    const { unavailableUntil, ...rest } = input;
    const row = await prisma.teamMember.update({
      where: { id: memberId },
      data: {
        ...rest,
        ...(unavailableUntil !== undefined
          ? { unavailableUntil: calendarIsoToUtcDate(unavailableUntil) }
          : {}),
      },
      include: MEMBER_USER_INCLUDE,
    });
    return mapMember(row);
  }

  async assignUser(memberId: string, userId: string): Promise<TeamMemberEntity> {
    const row = await prisma.teamMember.update({
      where: { id: memberId },
      data: { userId },
      include: MEMBER_USER_INCLUDE,
    });
    return mapMember(row);
  }

  async delete(memberId: string): Promise<void> {
    await prisma.teamMember.delete({ where: { id: memberId } });
  }
}

export class PrismaInviteRepository implements InviteRepository {
  async findByTeamId(teamId: string): Promise<
    Array<{
      invite: TeamInviteEntity;
      targetMemberName: string | null;
    }>
  > {
    const rows = await prisma.teamInvite.findMany({
      where: { teamId },
      include: {
        targetMember: {
          select: { firstName: true, lastName: true },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    return rows.map((r) => ({
      invite: r,
      targetMemberName: r.targetMember
        ? `${r.targetMember.firstName} ${r.targetMember.lastName}`
        : null,
    }));
  }

  async findById(inviteId: string): Promise<TeamInviteEntity | null> {
    return prisma.teamInvite.findUnique({ where: { id: inviteId } });
  }

  async findByTokenWithContext(
    tokenOrShortCode: string
  ): Promise<InviteWithContext | null> {
    const isShort = /^[A-Z0-9]{6}$/.test(tokenOrShortCode);
    const row = await prisma.teamInvite.findFirst({
      where: isShort
        ? { OR: [{ token: tokenOrShortCode }, { shortCode: tokenOrShortCode }] }
        : { token: tokenOrShortCode },
      include: {
        club: { select: { name: true, logoUrl: true } },
        team: {
          select: {
            name: true,
            season: { select: { name: true } },
          },
        },
        targetMember: {
          include: MEMBER_USER_INCLUDE,
        },
      },
    });
    if (!row) return null;

    return {
      invite: row,
      clubName: row.club.name,
      clubLogoUrl: row.club.logoUrl,
      teamName: row.team.name,
      seasonName: row.team.season.name,
      targetMember: row.targetMember ? mapMember(row.targetMember) : null,
    };
  }

  async findByShortCode(shortCode: string): Promise<TeamInviteEntity | null> {
    return prisma.teamInvite.findUnique({ where: { shortCode } });
  }

  async create(input: {
    clubId: string;
    teamId: string;
    token: string;
    shortCode?: string | null;
    type: InviteType;
    role: MemberRole;
    roles?: MemberRole[];
    targetMemberId: string | null;
    createdByUserId: string;
    maxUses: number | null;
    expiresAt: Date;
  }): Promise<TeamInviteEntity> {
    const roles = normalizeMemberRoles({ roles: input.roles, role: input.role });
    return prisma.teamInvite.create({
      data: {
        ...input,
        roles,
        shortCode: input.shortCode ?? null,
      },
    });
  }

  async incrementUsedCount(inviteId: string): Promise<void> {
    await prisma.teamInvite.update({
      where: { id: inviteId },
      data: { usedCount: { increment: 1 } },
    });
  }

  async revoke(inviteId: string): Promise<void> {
    await prisma.teamInvite.update({
      where: { id: inviteId },
      data: { revokedAt: new Date() },
    });
  }
}

export class PrismaGuardianRepository implements GuardianRepository {
  async findByGuardianUserId(userId: string): Promise<GuardianLinkDTO[]> {
    const rows = await prisma.guardianLink.findMany({
      where: { guardianUserId: userId },
      include: {
        guardianUser: { select: { name: true, email: true, image: true } },
        childMember: {
          select: {
            firstName: true,
            lastName: true,
            teamId: true,
            team: { select: { name: true } },
            user: { select: { image: true } },
          },
        },
      },
      orderBy: { createdAt: "asc" },
    });

    return rows.map((r) => ({
      id: r.id,
      guardianUserId: r.guardianUserId,
      guardianName: r.guardianUser.name,
      guardianEmail: r.guardianUser.email,
      guardianAvatarUrl: r.guardianUser.image ?? null,
      childMemberId: r.childMemberId,
      childFirstName: r.childMember.firstName,
      childLastName: r.childMember.lastName,
      childAvatarUrl: r.childMember.user?.image ?? null,
      teamId: r.childMember.teamId,
      teamName: r.childMember.team.name,
      relationship: r.relationship,
      createdAt: r.createdAt.toISOString(),
    }));
  }

  async findByTeamId(teamId: string): Promise<GuardianLinkDTO[]> {
    const rows = await prisma.guardianLink.findMany({
      where: { childMember: { teamId } },
      include: {
        guardianUser: { select: { name: true, email: true, image: true } },
        childMember: {
          select: {
            firstName: true,
            lastName: true,
            teamId: true,
            team: { select: { name: true } },
            user: { select: { image: true } },
          },
        },
      },
      orderBy: { createdAt: "asc" },
    });

    return rows.map((r) => ({
      id: r.id,
      guardianUserId: r.guardianUserId,
      guardianName: r.guardianUser.name,
      guardianEmail: r.guardianUser.email,
      guardianAvatarUrl: r.guardianUser.image ?? null,
      childMemberId: r.childMemberId,
      childFirstName: r.childMember.firstName,
      childLastName: r.childMember.lastName,
      childAvatarUrl: r.childMember.user?.image ?? null,
      teamId: r.childMember.teamId,
      teamName: r.childMember.team.name,
      relationship: r.relationship,
      createdAt: r.createdAt.toISOString(),
    }));
  }

  async findById(linkId: string) {
    const row = await prisma.guardianLink.findUnique({
      where: { id: linkId },
      include: {
        childMember: { select: { teamId: true, clubId: true } },
      },
    });
    if (!row) return null;
    return {
      id: row.id,
      guardianUserId: row.guardianUserId,
      childMemberId: row.childMemberId,
      teamId: row.childMember.teamId,
      clubId: row.childMember.clubId,
    };
  }

  async exists(guardianUserId: string, childMemberId: string): Promise<boolean> {
    const count = await prisma.guardianLink.count({
      where: { guardianUserId, childMemberId },
    });
    return count > 0;
  }

  async create(input: {
    guardianUserId: string;
    childMemberId: string;
    relationship: string;
  }): Promise<GuardianLinkDTO> {
    const r = await prisma.guardianLink.create({
      data: input,
      include: {
        guardianUser: { select: { name: true, email: true, image: true } },
        childMember: {
          select: {
            firstName: true,
            lastName: true,
            teamId: true,
            team: { select: { name: true } },
            user: { select: { image: true } },
          },
        },
      },
    });
    return {
      id: r.id,
      guardianUserId: r.guardianUserId,
      guardianName: r.guardianUser.name,
      guardianEmail: r.guardianUser.email,
      guardianAvatarUrl: r.guardianUser.image ?? null,
      childMemberId: r.childMemberId,
      childFirstName: r.childMember.firstName,
      childLastName: r.childMember.lastName,
      childAvatarUrl: r.childMember.user?.image ?? null,
      teamId: r.childMember.teamId,
      teamName: r.childMember.team.name,
      relationship: r.relationship,
      createdAt: r.createdAt.toISOString(),
    };
  }

  async delete(linkId: string): Promise<void> {
    await prisma.guardianLink.delete({ where: { id: linkId } });
  }
}

export class PrismaUserLookupRepository implements UserLookupRepository {
  async findByEmail(email: string) {
    return prisma.user.findUnique({
      where: { email: email.toLowerCase() },
      select: { id: true, email: true, name: true },
    });
  }
}

export class PrismaUserAvatarRepository implements UserAvatarRepository {
  async findAvatarByUserId(userId: string): Promise<UserAvatarRecord | null> {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        avatarData: true,
        avatarMimeType: true,
        updatedAt: true,
      },
    });
    if (!user?.avatarData || !user.avatarMimeType) return null;
    return {
      data: new Uint8Array(user.avatarData),
      mimeType: user.avatarMimeType,
      updatedAt: user.updatedAt,
    };
  }

  async updateAvatar(
    userId: string,
    avatar: { data: Uint8Array; mimeType: string; imageUrl: string } | null
  ): Promise<UserProfileRecord | null> {
    const exists = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true },
    });
    if (!exists) return null;

    const updated = await prisma.user.update({
      where: { id: userId },
      data: avatar
        ? {
            avatarData: Uint8Array.from(avatar.data),
            avatarMimeType: avatar.mimeType,
            image: avatar.imageUrl,
          }
        : {
            avatarData: null,
            avatarMimeType: null,
            image: null,
          },
      select: {
        id: true,
        email: true,
        name: true,
        image: true,
      },
    });
    return {
      id: updated.id,
      email: updated.email,
      name: updated.name,
      image: updated.image,
    };
  }

  async sharesClubWithUser(
    viewerUserId: string,
    targetUserId: string
  ): Promise<boolean> {
    if (viewerUserId === targetUserId) return true;

    const [viewerMemberships, viewerGuardians] = await Promise.all([
      prisma.teamMember.findMany({
        where: { userId: viewerUserId },
        select: { clubId: true },
      }),
      prisma.guardianLink.findMany({
        where: { guardianUserId: viewerUserId },
        select: { childMember: { select: { clubId: true } } },
      }),
    ]);

    const viewerClubIds = Array.from(
      new Set([
        ...viewerMemberships.map((m) => m.clubId),
        ...viewerGuardians.map((g) => g.childMember.clubId),
      ])
    );

    if (viewerClubIds.length === 0) return false;

    const [sharedMember, sharedGuardian] = await Promise.all([
      prisma.teamMember.findFirst({
        where: {
          userId: targetUserId,
          clubId: { in: viewerClubIds },
        },
        select: { id: true },
      }),
      prisma.guardianLink.findFirst({
        where: {
          guardianUserId: targetUserId,
          childMember: { clubId: { in: viewerClubIds } },
        },
        select: { id: true },
      }),
    ]);

    return Boolean(sharedMember || sharedGuardian);
  }
}
