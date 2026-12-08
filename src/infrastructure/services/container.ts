import { LeagueProviderRegistry } from "@/domain/adapters/league-data-provider";
import { BuffetService } from "@/domain/services/buffet-service";
import { CalendarService } from "@/domain/services/calendar-service";
import { CalendarSyncService } from "@/domain/services/calendar-sync-service";
import { CarpoolService } from "@/domain/services/carpool-service";
import { CashboxService } from "@/domain/services/cashbox-service";
import { ClubService } from "@/domain/services/club-service";
import { CommunityService } from "@/domain/services/community-service";
import { CompetitionTransitionService } from "@/domain/services/competition-transition-service";
import { DutyService } from "@/domain/services/duty-service";
import { EventService } from "@/domain/services/event-service";
import { GuardianService } from "@/domain/services/guardian-service";
import { InviteService } from "@/domain/services/invite-service";
import { Handball360ProviderAdapter } from "@/domain/services/handball360-provider-adapter";
import { JerseySetService } from "@/domain/services/jersey-set-service";
import { LeagueCatalogService } from "@/domain/services/league-catalog-service";
import { LeagueDirectoryService } from "@/domain/services/league-directory-service";
import { LeagueSyncService } from "@/domain/services/league-sync-service";
import {
  createDefaultNuligaSessionFetch,
  NuligaClubLogoTarget,
  resolveNuligaClubLogo,
} from "@/domain/services/nuliga-club-logo";
import { NuligaProviderAdapter } from "@/domain/services/nuliga-provider-adapter";
import { OnboardingService } from "@/domain/services/onboarding-service";
import { RosterService } from "@/domain/services/roster-service";
import { ScoutingService } from "@/domain/services/scouting-service";
import { SeasonCatalogService } from "@/domain/services/season-catalog-service";
import { StandingsService } from "@/domain/services/standings-service";
import { TacticService } from "@/domain/services/tactic-service";
import { TrainingService } from "@/domain/services/training-service";
import { UserAvatarService } from "@/domain/services/user-avatar-service";
import { VenueService } from "@/domain/services/venue-service";
import { createDefaultCalendarProviderRegistry } from "../calendar/calendar-provider-registry";
import { PgBossCalendarSyncTrigger } from "../calendar/calendar-sync-trigger";
import { Handball360HttpClient } from "../leagues/handball360-http-client";
import { ExpoCompetitionNotificationAdapter } from "../push/competition-push-notifier";
import { PrismaBuffetRepository } from "../repositories/prisma-buffet-repository";
import { PrismaCalendarRepository } from "../repositories/prisma-calendar-repository";
import { PrismaTeamCompetitionRepository } from "../repositories/prisma-competition-repository";
import {
  PrismaEventRepository,
  PrismaVenueRepository,
} from "../repositories/prisma-event-repositories";
import { PrismaJerseySetRepository } from "../repositories/prisma-jersey-set-repository";
import { PrismaLeagueCatalogRepository } from "../repositories/prisma-league-catalog-repository";
import { PrismaLeagueDirectoryRepository } from "../repositories/prisma-league-directory-repository";
import {
  PrismaCarpoolRepository,
  PrismaLeagueSyncRepository,
} from "../repositories/prisma-league-repositories";
import {
  PrismaDutyRepository,
  PrismaTrainingRepository,
} from "../repositories/prisma-m3-repositories";
import {
  PrismaScoutingRepository,
  PrismaTacticRepository,
} from "../repositories/prisma-m4-repositories";
import {
  PrismaCashboxRepository,
  PrismaCommunityRepository,
} from "../repositories/prisma-m5-repositories";
import {
  PrismaClubRepository,
  PrismaGuardianRepository,
  PrismaInviteRepository,
  PrismaMemberRepository,
  PrismaTeamRepository,
  PrismaUserAvatarRepository,
  PrismaUserLookupRepository,
} from "../repositories/prisma-repositories";
import { PrismaSeasonCatalogRepository } from "../repositories/prisma-season-catalog-repository";
import { PrismaStandingsRepository } from "../repositories/prisma-standings-repository";
import {
  decryptSecret,
  encryptSecret,
  generateOpaqueToken,
  generatePkcePair,
  hashToken,
} from "../security/secret-box";

const clubRepo = new PrismaClubRepository();
const teamRepo = new PrismaTeamRepository();
const memberRepo = new PrismaMemberRepository();
const inviteRepo = new PrismaInviteRepository();
const guardianRepo = new PrismaGuardianRepository();
const userLookupRepo = new PrismaUserLookupRepository();
const userAvatarRepo = new PrismaUserAvatarRepository();
const venueRepo = new PrismaVenueRepository();
const jerseySetRepo = new PrismaJerseySetRepository();
const eventRepo = new PrismaEventRepository();
const leagueCatalogRepo = new PrismaLeagueCatalogRepository();
const seasonCatalogRepo = new PrismaSeasonCatalogRepository();
const leagueDirectoryRepo = new PrismaLeagueDirectoryRepository();
const leagueSyncRepo = new PrismaLeagueSyncRepository();
const standingsRepo = new PrismaStandingsRepository();
const competitionRepo = new PrismaTeamCompetitionRepository();
const carpoolRepo = new PrismaCarpoolRepository();
const dutyRepo = new PrismaDutyRepository();
const trainingRepo = new PrismaTrainingRepository();
const tacticRepo = new PrismaTacticRepository();
const scoutingRepo = new PrismaScoutingRepository();
const communityRepo = new PrismaCommunityRepository();
const cashboxRepo = new PrismaCashboxRepository();
const buffetRepo = new PrismaBuffetRepository();
const calendarRepo = new PrismaCalendarRepository();

const calendarCrypto = {
  encryptSecret,
  decryptSecret,
  generateOpaqueToken,
  hashToken,
  generatePkcePair,
};
const calendarProviderRegistry = createDefaultCalendarProviderRegistry();
const calendarSyncTrigger = new PgBossCalendarSyncTrigger(calendarRepo);
const competitionNotifier = new ExpoCompetitionNotificationAdapter();

async function fetchUrlText(url: string): Promise<string> {
  const res = await fetch(url, {
    headers: {
      Accept: "text/html, text/calendar, text/plain, */*",
      "User-Agent": "ThrowOff-Handball-Sync/1.0 (+https://throwoff.app)",
    },
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) {
    throw new Error(`Abruf der Liga-Quelle fehlgeschlagen (HTTP ${res.status}).`);
  }
  return res.text();
}

const nuligaSessionFetch = createDefaultNuligaSessionFetch();
const fetchNuligaClubLogo = (target: NuligaClubLogoTarget) =>
  resolveNuligaClubLogo(nuligaSessionFetch, target);

const leagueProviderRegistry = new LeagueProviderRegistry();
leagueProviderRegistry.register(new NuligaProviderAdapter(fetchUrlText));
leagueProviderRegistry.register(
  new Handball360ProviderAdapter(new Handball360HttpClient())
);

const standingsService = new StandingsService(
  standingsRepo,
  leagueProviderRegistry
);

const competitionTransitionService = new CompetitionTransitionService(
  competitionRepo,
  teamRepo,
  leagueSyncRepo,
  competitionNotifier
);

standingsService.setPrimaryReevaluator(async (teamId) => {
  await competitionTransitionService.reevaluateTeamPrimaryCompetition(teamId, {
    notifyOnAutoPromotion: false,
  });
});

const leagueSyncService = new LeagueSyncService(
  teamRepo,
  leagueSyncRepo,
  fetchUrlText,
  leagueDirectoryRepo,
  leagueProviderRegistry,
  calendarSyncTrigger,
  standingsService,
  async (teamId) => {
    await competitionTransitionService.reevaluateTeamPrimaryCompetition(teamId, {
      notifyOnAutoPromotion: true,
    });
  }
);

let clubServiceRef: ClubService | null = null;

const leagueDirectoryService = new LeagueDirectoryService(
  leagueDirectoryRepo,
  teamRepo,
  leagueSyncRepo,
  leagueSyncService,
  scoutingRepo,
  fetchUrlText,
  (clubId, hints) =>
    clubServiceRef
      ? clubServiceRef.tryAutoImportClubLogoInternal(clubId, hints)
      : Promise.resolve(null),
  leagueProviderRegistry,
  standingsService,
  competitionRepo,
  competitionTransitionService
);

competitionTransitionService.setDirectoryLinker(leagueDirectoryService);

const clubService = new ClubService(
  clubRepo,
  teamRepo,
  leagueCatalogRepo,
  leagueDirectoryService,
  memberRepo,
  seasonCatalogRepo,
  fetchNuligaClubLogo
);
clubServiceRef = clubService;

export const services = {
  onboarding: new OnboardingService(
    clubRepo,
    teamRepo,
    memberRepo,
    leagueCatalogRepo,
    seasonCatalogRepo,
    leagueDirectoryService,
    fetchNuligaClubLogo
  ),
  club: clubService,
  userAvatar: new UserAvatarService(userAvatarRepo),
  leagueCatalog: new LeagueCatalogService(leagueCatalogRepo),
  seasonCatalog: new SeasonCatalogService(seasonCatalogRepo),
  leagueDirectory: leagueDirectoryService,
  competitionTransition: competitionTransitionService,
  standings: standingsService,
  roster: new RosterService(
    teamRepo,
    memberRepo,
    leagueDirectoryRepo,
    leagueSyncRepo,
    fetchUrlText,
    calendarSyncTrigger
  ),
  invite: new InviteService(teamRepo, memberRepo, inviteRepo, guardianRepo),
  guardian: new GuardianService(
    teamRepo,
    memberRepo,
    guardianRepo,
    userLookupRepo,
    calendarSyncTrigger
  ),
  venue: new VenueService(venueRepo),
  jerseySet: new JerseySetService(jerseySetRepo, teamRepo),
  event: new EventService(
    teamRepo,
    memberRepo,
    venueRepo,
    eventRepo,
    jerseySetRepo,
    calendarSyncTrigger
  ),
  leagueSync: leagueSyncService,
  carpool: new CarpoolService(eventRepo, memberRepo, carpoolRepo),
  duty: new DutyService(
    teamRepo,
    memberRepo,
    dutyRepo,
    jerseySetRepo,
    calendarSyncTrigger
  ),
  training: new TrainingService(teamRepo, trainingRepo, eventRepo),
  tactics: new TacticService(teamRepo, tacticRepo),
  scouting: new ScoutingService(
    teamRepo,
    scoutingRepo,
    leagueDirectoryRepo,
    fetchUrlText
  ),
  community: new CommunityService(teamRepo, communityRepo),
  cashbox: new CashboxService(teamRepo, cashboxRepo),
  buffet: new BuffetService(
    teamRepo,
    eventRepo,
    memberRepo,
    buffetRepo,
    cashboxRepo,
    calendarSyncTrigger
  ),
  calendar: new CalendarService(
    calendarRepo,
    teamRepo,
    calendarCrypto,
    calendarProviderRegistry,
    calendarSyncTrigger
  ),
  calendarSync: new CalendarSyncService(
    calendarRepo,
    calendarCrypto,
    calendarProviderRegistry
  ),
};
