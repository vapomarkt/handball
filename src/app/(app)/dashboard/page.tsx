"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Calendar,
  Car,
  ChevronRight,
  Clock,
  Coins,
  Dumbbell,
  ExternalLink,
  MapPin,
  Plus,
  ShieldAlert,
  Trophy,
  UserCheck,
  Users,
} from "lucide-react";
import { ClubAdminOverviewCard } from "@/components/dashboard/club-admin-overview-card";
import { HelperDutiesHubCard } from "@/components/dashboard/helper-duties-hub-card";
import { ManagerOrgaCard } from "@/components/dashboard/manager-orga-card";
import {
  ChildAvailabilityControl,
  PlayerAvailabilitySwitcher,
} from "@/components/dashboard/player-availability-switcher";
import { PlayerDutiesCard } from "@/components/dashboard/player-duties-card";
import { PlayerSeasonFormCard } from "@/components/dashboard/player-season-form-card";
import {
  QuickRsvpList,
  type DashboardRsvpTarget,
} from "@/components/dashboard/quick-rsvp-list";
import { StaffReadinessCard } from "@/components/dashboard/staff-readiness-card";
import { TeamPulseSection } from "@/components/dashboard/team-pulse-section";
import { TreasurerCashboxCard } from "@/components/dashboard/treasurer-cashbox-card";
import {
  EventTypeBadge,
  MatchLocationBadge,
} from "@/components/events/match-badges";
import { ResinBadge } from "@/components/events/resin-badge";
import { RsvpControls } from "@/components/events/rsvp-controls";
import { ProfileCompletionBanner } from "@/components/onboarding/profile-completion-banner";
import { useAppContext } from "@/components/providers/app-context";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  CARD_ACTION_LAYER_CLASS,
  CARD_OVERLAY_TRIGGER_CLASS,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { CardListSkeleton, EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { UserAvatar } from "@/components/ui/user-avatar";
import { formatGermanDateTime, formatGermanTime } from "@/domain/date-time";
import type { CarpoolDTO } from "@/domain/schemas/carpool";
import type {
  CashboxOverviewDTO,
  TeamAnnouncementDTO,
  TeamPollDTO,
} from "@/domain/schemas/community";
import type { PersonalBuffetContributionDTO } from "@/domain/schemas/buffet";
import type {
  MatchdayDTO,
  TeamWorkHoursSummaryDTO,
  WorkDutyDTO,
} from "@/domain/schemas/duty";
import type {
  EventAttendanceResponseDTO,
  EventDTO,
} from "@/domain/schemas/event";
import {
  formatMemberRoles,
  hasMemberRole,
  type RsvpStatus,
} from "@/domain/schemas/handball";
import type { LeagueSyncChangeLogDTO } from "@/domain/schemas/league";
import type { TeamMemberResponseDTO } from "@/domain/schemas/member";
import type {
  ClubStandingsOverviewDTO,
  TeamStandingsOverviewDTO,
} from "@/domain/schemas/standings";
import { formatCentsEur } from "@/domain/services/cashbox-service";
import {
  applyOptimisticRsvpToEvents,
  buildVenueMapsHref,
  getDashboardAnnouncements,
  getDashboardFollowUpEvents,
  getMemberRsvpStatus,
  getNextUpcomingMatch,
  getOpenUnvotedPolls,
  getPersonalUpcomingDuties,
  getPlayerSeasonSummary,
  getRsvpDeadlineState,
  getTeamDutySwapRequestsForViewer,
  getUpcomingEvents,
  isAnyMemberNominated,
} from "@/domain/services/player-dashboard";
import {
  applyOptimisticCashEntryPaid,
  getChildrenMissingEmergencyContact,
  getClubAdminSummary,
  getManagerOrgAlerts,
  getMyWorkHoursSummary,
  getOpenClaimableDuties,
  getRecentLeagueChanges,
  getStaffUpcomingReadiness,
  getUnavailableRosterPlayers,
  resolveDashboardRoleProfile,
  summarizeEventCarpools,
  type EventCarpoolSummary,
} from "@/domain/services/role-dashboard";
import { findStandingRowForOpponent } from "@/domain/services/standings-service";
import { cn } from "@/lib/utils";

function formatEventDateTime(iso: string) {
  return formatGermanDateTime(iso, { includeWeekday: true, includeUhr: true });
}

function renderCarpoolSummaryLine(carpoolSummary: EventCarpoolSummary) {
  return (
    <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
      <Car className="h-3.5 w-3.5 text-primary shrink-0" />
      {carpoolSummary.bookedDriverName ? (
        <span className="inline-flex items-center gap-1.5 font-medium text-emerald-700 dark:text-emerald-400">
          <UserAvatar
            src={carpoolSummary.bookedDriverAvatarUrl}
            name={carpoolSummary.bookedDriverName}
            size="2xs"
            decorative
          />
          <span>Mitfahrt gebucht bei {carpoolSummary.bookedDriverName}</span>
        </span>
      ) : carpoolSummary.isOwnDriver ? (
        <span className="font-medium text-emerald-700 dark:text-emerald-400">
          Du fährst ({carpoolSummary.totalAvailableSeats}{" "}
          {carpoolSummary.totalAvailableSeats === 1
            ? "Platz frei"
            : "Plätze frei"}
          )
        </span>
      ) : carpoolSummary.totalCarpools > 0 ? (
        <span>
          <strong className="font-semibold text-foreground">
            {carpoolSummary.totalAvailableSeats}{" "}
            {carpoolSummary.totalAvailableSeats === 1
              ? "freier Platz"
              : "freie Plätze"}
          </strong>{" "}
          in {carpoolSummary.totalCarpools}{" "}
          {carpoolSummary.totalCarpools === 1
            ? "Fahrgemeinschaft"
            : "Fahrgemeinschaften"}
        </span>
      ) : (
        <span>Noch keine Fahrgemeinschaft eingetragen</span>
      )}
    </div>
  );
}

export default function DashboardPage() {
  const { me, activeTeam, selectableTeams, setActiveTeamId, refreshMe } =
    useAppContext();

  const [members, setMembers] = useState<TeamMemberResponseDTO[]>([]);
  const [events, setEvents] = useState<EventDTO[]>([]);
  const [duties, setDuties] = useState<WorkDutyDTO[]>([]);
  const [myBuffetContributions, setMyBuffetContributions] = useState<
    PersonalBuffetContributionDTO[]
  >([]);
  const [matchdays, setMatchdays] = useState<MatchdayDTO[]>([]);
  const [workHours, setWorkHours] = useState<TeamWorkHoursSummaryDTO | null>(
    null
  );
  const [leagueLogs, setLeagueLogs] = useState<LeagueSyncChangeLogDTO[]>([]);
  const [announcements, setAnnouncements] = useState<TeamAnnouncementDTO[]>([]);
  const [polls, setPolls] = useState<TeamPollDTO[]>([]);
  const [cashbox, setCashbox] = useState<CashboxOverviewDTO | null>(null);
  const [standings, setStandings] = useState<TeamStandingsOverviewDTO | null>(
    null
  );
  const [clubStandings, setClubStandings] =
    useState<ClubStandingsOverviewDTO | null>(null);
  const [nextEventCarpoolsState, setNextEventCarpoolsState] = useState<{
    eventId: string;
    items: CarpoolDTO[];
  } | null>(null);
  const [nextMatchCarpoolsState, setNextMatchCarpoolsState] = useState<{
    eventId: string;
    items: CarpoolDTO[];
  } | null>(null);
  const [loadingData, setLoadingData] = useState(true);

  const cashboxRollbackRef = useRef<CashboxOverviewDTO | null>(null);

  const hasGuardianLinksInTeam = useMemo(() => {
    if (!me || !activeTeam) return false;
    return me.guardianLinks.some((g) => g.teamId === activeTeam.teamId);
  }, [me, activeTeam]);

  const roleProfile = useMemo(
    () => resolveDashboardRoleProfile(activeTeam, hasGuardianLinksInTeam),
    [activeTeam, hasGuardianLinksInTeam]
  );

  const shouldLoadWorkHours = roleProfile.isHelper || roleProfile.isPlayer;

  const reloadDuties = useCallback(async () => {
    if (!activeTeam) return;
    const dutiesUrl = roleProfile.shouldLoadClubWideDuties
      ? `/api/v1/clubs/${encodeURIComponent(activeTeam.clubId)}/duties`
      : `/api/v1/clubs/${encodeURIComponent(activeTeam.clubId)}/duties?teamId=${encodeURIComponent(activeTeam.teamId)}`;
    const [dRes, whRes] = await Promise.all([
      fetch(dutiesUrl, { cache: "no-store" }),
      shouldLoadWorkHours
        ? fetch(
            `/api/v1/teams/${encodeURIComponent(activeTeam.teamId)}/work-hours`,
            { cache: "no-store" }
          )
        : Promise.resolve(null),
    ]);
    if (dRes.ok) setDuties((await dRes.json()).duties ?? []);
    if (whRes?.ok) setWorkHours((await whRes.json()).summary ?? null);
  }, [activeTeam, roleProfile.shouldLoadClubWideDuties, shouldLoadWorkHours]);

  const reloadEventsAndRoster = useCallback(async () => {
    if (!activeTeam) return;
    const base = `/api/v1/teams/${encodeURIComponent(activeTeam.teamId)}`;
    const [eRes, mRes] = await Promise.all([
      fetch(`${base}/events`, { cache: "no-store" }),
      roleProfile.isStaff
        ? fetch(`${base}/members`, { cache: "no-store" })
        : Promise.resolve(null),
    ]);
    if (eRes.ok) setEvents((await eRes.json()).events ?? []);
    if (mRes?.ok) setMembers((await mRes.json()).members ?? []);
  }, [activeTeam, roleProfile.isStaff]);

  const handleAvailabilitySaved = useCallback(async () => {
    await refreshMe();
    if (roleProfile.isStaff) {
      await reloadEventsAndRoster();
    }
  }, [refreshMe, roleProfile.isStaff, reloadEventsAndRoster]);

  useEffect(() => {
    if (!activeTeam) return;
    let active = true;
    const base = `/api/v1/teams/${encodeURIComponent(activeTeam.teamId)}`;
    const dutiesUrl = roleProfile.shouldLoadClubWideDuties
      ? `/api/v1/clubs/${encodeURIComponent(activeTeam.clubId)}/duties`
      : `/api/v1/clubs/${encodeURIComponent(activeTeam.clubId)}/duties?teamId=${encodeURIComponent(activeTeam.teamId)}`;

    const requests: Promise<Response | null>[] = [
      fetch(`${base}/events`, { cache: "no-store" }),
      fetch(dutiesUrl, { cache: "no-store" }),
      fetch(`${base}/announcements`, { cache: "no-store" }),
      fetch(`${base}/polls`, { cache: "no-store" }),
      fetch(`${base}/cashbox`, { cache: "no-store" }),
      fetch(`${base}/buffets`, { cache: "no-store" }),
      fetch(`${base}/standings`, { cache: "no-store" }),
      roleProfile.isStaff
        ? fetch(`${base}/members`, { cache: "no-store" })
        : Promise.resolve(null),
      roleProfile.isStaff
        ? fetch(`${base}/league-changelog`, { cache: "no-store" })
        : Promise.resolve(null),
      roleProfile.isClubAdmin
        ? fetch(
            `/api/v1/clubs/${encodeURIComponent(activeTeam.clubId)}/matchdays`,
            { cache: "no-store" }
          )
        : Promise.resolve(null),
      roleProfile.isClubAdmin
        ? fetch(
            `/api/v1/clubs/${encodeURIComponent(activeTeam.clubId)}/standings`,
            { cache: "no-store" }
          )
        : Promise.resolve(null),
      shouldLoadWorkHours
        ? fetch(`${base}/work-hours`, { cache: "no-store" })
        : Promise.resolve(null),
    ];

    Promise.all(requests)
      .then(
        async ([
          eRes,
          dRes,
          aRes,
          pRes,
          cRes,
          bRes,
          stRes,
          mRes,
          logRes,
          mdRes,
          clubStRes,
          whRes,
        ]) => {
          if (!active) return;
          if (eRes?.ok) setEvents((await eRes.json()).events ?? []);
          if (dRes?.ok) setDuties((await dRes.json()).duties ?? []);
          if (aRes?.ok) setAnnouncements((await aRes.json()).announcements ?? []);
          if (pRes?.ok) setPolls((await pRes.json()).polls ?? []);
          if (cRes?.ok) setCashbox(await cRes.json());
          if (bRes?.ok) {
            setMyBuffetContributions(
              (await bRes.json()).myUpcomingContributions ?? []
            );
          }
          if (stRes?.ok) {
            setStandings((await stRes.json()).standings ?? null);
          } else {
            setStandings(null);
          }
          if (mRes?.ok) {
            setMembers((await mRes.json()).members ?? []);
          } else if (!roleProfile.isStaff) {
            setMembers([]);
          }
          if (logRes?.ok) {
            setLeagueLogs((await logRes.json()).logs ?? []);
          } else if (!roleProfile.isStaff) {
            setLeagueLogs([]);
          }
          if (mdRes?.ok) {
            setMatchdays((await mdRes.json()).matchdays ?? []);
          } else if (!roleProfile.isClubAdmin) {
            setMatchdays([]);
          }
          if (clubStRes?.ok) {
            setClubStandings((await clubStRes.json()).overview ?? null);
          } else if (!roleProfile.isClubAdmin) {
            setClubStandings(null);
          }
          if (whRes?.ok) {
            setWorkHours((await whRes.json()).summary ?? null);
          } else if (!shouldLoadWorkHours) {
            setWorkHours(null);
          }
        }
      )
      .finally(() => {
        if (active) setLoadingData(false);
      });

    return () => {
      active = false;
    };
  }, [
    activeTeam,
    roleProfile.isStaff,
    roleProfile.isClubAdmin,
    shouldLoadWorkHours,
    roleProfile.shouldLoadClubWideDuties,
  ]);

  const [nowMs] = useState(() => Date.now());

  const upcomingEvents = useMemo(
    () => getUpcomingEvents(events, nowMs),
    [events, nowMs]
  );
  const nextEvent = upcomingEvents[0] ?? null;
  const nextMatch = useMemo(
    () => getNextUpcomingMatch(upcomingEvents, nextEvent?.id),
    [upcomingEvents, nextEvent?.id]
  );
  const showSeparateNextMatch = Boolean(nextMatch && nextMatch.matchDetails);
  const followUpEvents = useMemo(
    () =>
      getDashboardFollowUpEvents(upcomingEvents, [
        nextEvent?.id,
        showSeparateNextMatch ? nextMatch?.id : null,
      ]),
    [upcomingEvents, nextEvent?.id, showSeparateNextMatch, nextMatch?.id]
  );

  // Fahrgemeinschaften gezielt für Spieler, Eltern & Betreuer am nächsten Termin laden
  useEffect(() => {
    if (!activeTeam || !nextEvent || !roleProfile.shouldLoadCarpools) {
      return;
    }
    let active = true;
    const targetEventId = nextEvent.id;
    fetch(
      `/api/v1/teams/${encodeURIComponent(activeTeam.teamId)}/events/${encodeURIComponent(targetEventId)}/carpools`,
      { cache: "no-store" }
    )
      .then(async (res) => {
        if (!active) return;
        if (res.ok) {
          setNextEventCarpoolsState({
            eventId: targetEventId,
            items: (await res.json()).carpools ?? [],
          });
        } else {
          setNextEventCarpoolsState({ eventId: targetEventId, items: [] });
        }
      })
      .catch(() => {
        if (active) {
          setNextEventCarpoolsState({ eventId: targetEventId, items: [] });
        }
      });
    return () => {
      active = false;
    };
  }, [activeTeam, nextEvent, roleProfile.shouldLoadCarpools]);

  // Fahrgemeinschaften auch fürs separate nächste Punktspiel laden (z. B. Auswärtsspiel am Wochenende)
  useEffect(() => {
    if (
      !activeTeam ||
      !showSeparateNextMatch ||
      !nextMatch ||
      !roleProfile.shouldLoadCarpools
    ) {
      return;
    }
    let active = true;
    const targetEventId = nextMatch.id;
    fetch(
      `/api/v1/teams/${encodeURIComponent(activeTeam.teamId)}/events/${encodeURIComponent(targetEventId)}/carpools`,
      { cache: "no-store" }
    )
      .then(async (res) => {
        if (!active) return;
        if (res.ok) {
          setNextMatchCarpoolsState({
            eventId: targetEventId,
            items: (await res.json()).carpools ?? [],
          });
        } else {
          setNextMatchCarpoolsState({ eventId: targetEventId, items: [] });
        }
      })
      .catch(() => {
        if (active) {
          setNextMatchCarpoolsState({ eventId: targetEventId, items: [] });
        }
      });
    return () => {
      active = false;
    };
  }, [
    activeTeam,
    showSeparateNextMatch,
    nextMatch,
    roleProfile.shouldLoadCarpools,
  ]);

  const nextEventCarpools = useMemo(
    () =>
      nextEvent && nextEventCarpoolsState?.eventId === nextEvent.id
        ? nextEventCarpoolsState.items
        : [],
    [nextEvent, nextEventCarpoolsState]
  );

  const nextMatchCarpools = useMemo(
    () =>
      nextMatch && nextMatchCarpoolsState?.eventId === nextMatch.id
        ? nextMatchCarpoolsState.items
        : [],
    [nextMatch, nextMatchCarpoolsState]
  );

  const rsvpTargets = useMemo<DashboardRsvpTarget[]>(() => {
    if (!me || !activeTeam) return [];
    const targets: DashboardRsvpTarget[] = [];
    const own = me.memberships.find(
      (m) => m.team.id === activeTeam.teamId && hasMemberRole(m, "PLAYER")
    );
    if (own) {
      targets.push({
        memberId: own.memberId,
        label: "Ich",
        avatarUrl: me.user.image ?? null,
        avatarName: me.user.name,
        isOwn: true,
      });
    }
    for (const g of me.guardianLinks.filter(
      (l) => l.teamId === activeTeam.teamId
    )) {
      targets.push({
        memberId: g.childMemberId,
        label: `${g.childFirstName} ${g.childLastName}`,
        avatarUrl: g.childAvatarUrl ?? null,
        isOwn: false,
      });
    }
    return targets;
  }, [me, activeTeam]);

  const myMembership = useMemo(() => {
    if (!me || !activeTeam) return undefined;
    return me.memberships.find((m) => m.team.id === activeTeam.teamId);
  }, [me, activeTeam]);

  const viewerMemberIds = useMemo(() => {
    const ids = new Set<string>();
    if (myMembership) ids.add(myMembership.memberId);
    if (me) {
      for (const g of me.guardianLinks) ids.add(g.childMemberId);
    }
    return ids;
  }, [me, myMembership]);

  const personalDuties = useMemo(() => {
    if (!me) return [];
    const linkedChildIds = new Set(
      me.guardianLinks.map((g) => g.childMemberId)
    );
    return getPersonalUpcomingDuties(duties, {
      userId: me.user.id,
      memberId: myMembership?.memberId,
      linkedChildIds,
      nowMs,
    });
  }, [duties, me, myMembership, nowMs]);

  const teamSwapRequestsCount = useMemo(() => {
    if (!me || !activeTeam) return 0;
    const linkedChildIds = new Set(
      me.guardianLinks.map((g) => g.childMemberId)
    );
    return getTeamDutySwapRequestsForViewer(duties, {
      teamId: activeTeam.teamId,
      userId: me.user.id,
      memberId: myMembership?.memberId,
      linkedChildIds,
      nowMs,
    });
  }, [duties, me, activeTeam, myMembership, nowMs]);

  const openClaimableDuties = useMemo(() => {
    if (!me || !roleProfile.isHelper) return [];
    return getOpenClaimableDuties(duties, {
      userId: me.user.id,
      memberId: myMembership?.memberId,
      nowMs,
      limit: 4,
    });
  }, [duties, me, myMembership, roleProfile.isHelper, nowMs]);

  const myWorkHours = useMemo(
    () => getMyWorkHoursSummary(workHours, myMembership?.memberId),
    [workHours, myMembership]
  );

  const openUnvotedPolls = useMemo(() => getOpenUnvotedPolls(polls), [polls]);
  const highlightedAnnouncements = useMemo(
    () => getDashboardAnnouncements(announcements, 3),
    [announcements]
  );
  const seasonSummary = useMemo(() => getPlayerSeasonSummary(events), [events]);

  const handleOptimisticRsvp = useCallback(
    (eventId: string, memberId: string, nextStatus: RsvpStatus) => {
      setEvents((prev) =>
        applyOptimisticRsvpToEvents(prev, {
          eventId,
          memberId,
          status: nextStatus,
        })
      );
    },
    []
  );

  const handleConfirmedRsvp = useCallback(
    (
      eventId: string,
      memberId: string,
      attendance?: EventAttendanceResponseDTO
    ) => {
      if (!attendance) return;
      setEvents((prev) =>
        applyOptimisticRsvpToEvents(prev, {
          eventId,
          memberId,
          status: attendance.status,
          attendance,
        })
      );
    },
    []
  );

  const handlePollUpdated = useCallback((updatedPoll: TeamPollDTO) => {
    setPolls((prev) =>
      prev.map((p) => (p.id === updatedPoll.id ? updatedPoll : p))
    );
  }, []);

  const handleOptimisticCashPaid = useCallback(
    (entryId: string) => {
      setCashbox((prev) => {
        if (!prev) return prev;
        cashboxRollbackRef.current = prev;
        return applyOptimisticCashEntryPaid(prev, entryId, viewerMemberIds);
      });
    },
    [viewerMemberIds]
  );

  const handleRollbackCashPaid = useCallback(() => {
    if (cashboxRollbackRef.current) {
      setCashbox(cashboxRollbackRef.current);
      cashboxRollbackRef.current = null;
    }
  }, []);

  if (!me || !activeTeam) {
    return null;
  }

  const players = members.filter((m) => hasMemberRole(m, "PLAYER"));
  const fitCount = players.filter((m) => m.availabilityStatus === "FIT").length;
  const injuredCount = players.filter(
    (m) => m.availabilityStatus === "INJURED"
  ).length;
  const unavailableCount = players.filter(
    (m) => m.availabilityStatus === "UNAVAILABLE"
  ).length;
  const unclaimedCount = players.filter((m) => !m.isClaimed).length;

  const staffReadiness = roleProfile.isStaff
    ? getStaffUpcomingReadiness(followUpEvents, players.length, 4)
    : [];
  const unavailablePlayers = roleProfile.isStaff
    ? getUnavailableRosterPlayers(members)
    : [];
  const recentLeagueChanges = roleProfile.isStaff
    ? getRecentLeagueChanges(leagueLogs, nowMs, 7, 3)
    : [];
  const managerOrgAlerts = roleProfile.isStaff
    ? getManagerOrgAlerts({
        members,
        duties,
        teamId: activeTeam.teamId,
        nowMs,
      })
    : null;

  const clubTeamsCount = selectableTeams.filter(
    (t) => t.clubId === activeTeam.clubId
  ).length;
  const clubAdminSummary = roleProfile.isClubAdmin
    ? getClubAdminSummary({
        clubTeamsCount: Math.max(1, clubTeamsCount),
        clubLogoUrl: activeTeam.clubLogoUrl,
        matchdays,
        duties,
        nowMs,
      })
    : null;

  const nextEventResponded = nextEvent
    ? nextEvent.summary.accepted +
      nextEvent.summary.declined +
      nextEvent.summary.maybe
    : 0;
  const nextEventResponseRate =
    nextEvent && players.length > 0
      ? Math.min(100, Math.round((nextEventResponded / players.length) * 100))
      : 0;
  const nextEventNominatedCount =
    nextEvent?.matchDetails?.nominatedMemberIds.length ?? 0;

  const nextMatchResponded = nextMatch
    ? nextMatch.summary.accepted +
      nextMatch.summary.declined +
      nextMatch.summary.maybe
    : 0;
  const nextMatchResponseRate =
    nextMatch && players.length > 0
      ? Math.min(100, Math.round((nextMatchResponded / players.length) * 100))
      : 0;
  const nextMatchNominatedCount =
    nextMatch?.matchDetails?.nominatedMemberIds.length ?? 0;

  const nextEventMapsHref = nextEvent
    ? buildVenueMapsHref(nextEvent.venue)
    : null;
  const nextMatchMapsHref = nextMatch
    ? buildVenueMapsHref(nextMatch.venue)
    : null;
  const rsvpTargetMemberIds = rsvpTargets.map((t) => t.memberId);
  const nextEventNominated = nextEvent
    ? isAnyMemberNominated(nextEvent, rsvpTargetMemberIds)
    : false;
  const nextMatchNominated = nextMatch
    ? isAnyMemberNominated(nextMatch, rsvpTargetMemberIds)
    : false;

  const nextEventHasPendingRsvp = Boolean(
    nextEvent &&
      rsvpTargets.some(
        (t) => getMemberRsvpStatus(nextEvent, t.memberId) === "PENDING"
      )
  );
  const nextEventDeadlineState =
    nextEvent && nextEventHasPendingRsvp
      ? getRsvpDeadlineState(nextEvent, "PENDING", nowMs)
      : null;

  const nextMatchHasPendingRsvp = Boolean(
    nextMatch &&
      rsvpTargets.some(
        (t) => getMemberRsvpStatus(nextMatch, t.memberId) === "PENDING"
      )
  );
  const nextMatchDeadlineState =
    nextMatch && nextMatchHasPendingRsvp
      ? getRsvpDeadlineState(nextMatch, "PENDING", nowMs)
      : null;

  const nextEventTrainingSummary =
    nextEvent?.type === "TRAINING" &&
    nextEvent.trainingSummary &&
    (roleProfile.isStaff || nextEvent.trainingSummary.isSharedWithTeam)
      ? nextEvent.trainingSummary
      : null;

  const showCarpoolLine = Boolean(
    roleProfile.shouldLoadCarpools &&
      nextEvent &&
      (nextEvent.type === "TOURNAMENT" ||
        (nextEvent.type === "MATCH" && nextEvent.matchDetails?.isHome === false) ||
        nextEventCarpools.length > 0)
  );
  const carpoolSummary = showCarpoolLine
    ? summarizeEventCarpools(nextEventCarpools, rsvpTargetMemberIds, me.user.id)
    : null;

  const showNextMatchCarpoolLine = Boolean(
    roleProfile.shouldLoadCarpools &&
      showSeparateNextMatch &&
      nextMatch &&
      (nextMatch.matchDetails?.isHome === false || nextMatchCarpools.length > 0)
  );
  const nextMatchCarpoolSummary = showNextMatchCarpoolLine
    ? summarizeEventCarpools(nextMatchCarpools, rsvpTargetMemberIds, me.user.id)
    : null;

  const childrenMissingEmergency = roleProfile.isParent
    ? getChildrenMissingEmergencyContact(me.guardianLinks, activeTeam.teamId)
    : [];

  const myOpenFinesCents = cashbox?.summary.myOpenFinesCents ?? 0;
  const myOpenFinesCount = cashbox?.summary.myOpenFinesCount ?? 0;

  const showTreasurerTop =
    roleProfile.primaryFocus === "TREASURER" && Boolean(cashbox);
  const showHelperTop = roleProfile.primaryFocus === "HELPER";
  const showClubAdminTop =
    roleProfile.primaryFocus === "CLUB_ADMIN" && Boolean(clubAdminSummary);

  const staffKpiGrid =
    roleProfile.isStaff && !loadingData ? (
      <div className="grid grid-cols-3 gap-3">
        <Card interactive>
          <CardContent className="p-3.5 sm:p-4">
            <Link
              href="/team"
              className={cn(
                CARD_OVERLAY_TRIGGER_CLASS,
                "block text-xs font-medium text-muted-foreground transition-colors group-hover:text-primary"
              )}
            >
              Kader fit
            </Link>
            <p className="mt-1 text-xl sm:text-2xl font-extrabold text-emerald-600 dark:text-emerald-400">
              {fitCount}
              <span className="text-sm font-semibold text-muted-foreground">
                /{players.length}
              </span>
            </p>
            <p className="text-[11px] sm:text-xs text-muted-foreground truncate">
              {injuredCount > 0 || unavailableCount > 0
                ? `${injuredCount} verl. · ${unavailableCount} abw.`
                : "Alle einsatzbereit"}
            </p>
          </CardContent>
        </Card>

        <Card interactive>
          <CardContent className="p-3.5 sm:p-4">
            <Link
              href={
                nextEvent
                  ? `/termine?eventId=${encodeURIComponent(nextEvent.id)}`
                  : "/termine"
              }
              className={cn(
                CARD_OVERLAY_TRIGGER_CLASS,
                "block text-xs font-medium text-muted-foreground transition-colors group-hover:text-primary"
              )}
            >
              Zusagen
            </Link>
            <p className="mt-1 text-xl sm:text-2xl font-extrabold text-primary">
              {nextEvent
                ? `${nextEvent.summary.accepted}/${players.length}`
                : "–"}
            </p>
            <p className="text-[11px] sm:text-xs text-muted-foreground truncate">
              {nextEvent ? `${nextEventResponseRate}% Antwort` : "Kein Termin"}
            </p>
          </CardContent>
        </Card>

        <Card interactive>
          <CardContent className="p-3.5 sm:p-4">
            <Link
              href="/team"
              className={cn(
                CARD_OVERLAY_TRIGGER_CLASS,
                "block text-xs font-medium text-muted-foreground transition-colors group-hover:text-primary"
              )}
            >
              Ohne Login
            </Link>
            <p
              className={cn(
                "mt-1 text-xl sm:text-2xl font-extrabold",
                unclaimedCount > 0
                  ? "text-amber-600 dark:text-amber-400"
                  : "text-foreground"
              )}
            >
              {unclaimedCount}
            </p>
            <p className="text-[11px] sm:text-xs text-muted-foreground truncate">
              {unclaimedCount > 0 ? "Noch offen" : "Alle verknüpft"}
            </p>
          </CardContent>
        </Card>
      </div>
    ) : null;

  return (
    <div className="space-y-5">
      {/* Kompakter 2-zeiliger Header (max. 1 Primär-CTA '+ Termin' für Staff) */}
      <PageHeader
        leading={
          activeTeam.clubLogoUrl ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              src={activeTeam.clubLogoUrl}
              alt={`Vereinslogo ${activeTeam.clubName}`}
              className="hidden sm:block h-12 w-12 shrink-0 rounded-full object-contain bg-white p-1 border border-border shadow-xs"
            />
          ) : undefined
        }
        title={activeTeam.teamName}
        subtitle={
          <span className="inline-flex flex-wrap items-center gap-x-1 gap-y-0.5">
            <span>{activeTeam.clubName} ·</span>
            <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
              <UserAvatar
                src={me.user.image}
                name={me.user.name}
                email={me.user.email}
                size="2xs"
                decorative
              />
              <span>{me.user.name}</span>
            </span>
            <span>
              ({formatMemberRoles(activeTeam.roles)})
              {activeTeam.leagueName ? ` · ${activeTeam.leagueName}` : ""}
            </span>
          </span>
        }
        actions={
          roleProfile.isStaff ? (
            <Button size="sm" asChild>
              <Link href="/termine?action=new">
                <Plus className="h-4 w-4" />
                <span>Termin</span>
              </Link>
            </Button>
          ) : undefined
        }
      />

      {/* Spieler-Status ganz oben (Fit / Verletzt / Abwesend inkl. Details) */}
      {myMembership && roleProfile.isPlayer && (
        <PlayerAvailabilitySwitcher
          teamId={activeTeam.teamId}
          membership={myMembership}
          avatarUrl={me.user.image}
          upcomingEvents={events}
          isStaff={roleProfile.isStaff}
          onStatusSaved={handleAvailabilitySaved}
          onEventsDeclined={reloadEventsAndRoster}
        />
      )}

      {/* Schnelle Profil-Vervollständigung (nur wenn unvollständig & nicht ausgeblendet) */}
      <ProfileCompletionBanner />

      {/* Eltern-Hinweis bei fehlendem Notfallkontakt verknüpfter Kinder */}
      {childrenMissingEmergency.length > 0 && (
        <Link
          href="/profil"
          className="group flex items-center justify-between gap-3 rounded-xl border border-amber-300/80 bg-amber-50/75 px-4 py-3 transition-colors hover:border-amber-400 dark:border-amber-800/80 dark:bg-amber-950/35"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <ShieldAlert className="h-4 w-4 text-amber-700 dark:text-amber-300 shrink-0" />
            <p className="text-xs sm:text-sm font-semibold text-amber-950 dark:text-amber-100 truncate">
              Notfallkontakt fehlt für{" "}
              {childrenMissingEmergency.map((c) => c.childName).join(", ")}
            </p>
          </div>
          <span className="inline-flex items-center gap-0.5 text-xs font-semibold text-amber-900 dark:text-amber-200 group-hover:text-primary shrink-0">
            Ergänzen
            <ChevronRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
          </span>
        </Link>
      )}

      {/* Akuter Kassen-Hinweis für Nicht-Kassenwarte (nur sichtbar bei offenen eigenen Strafen > 0 €) */}
      {myOpenFinesCents > 0 && !roleProfile.isTreasurer && (
        <Link
          href="/kasse?tab=cashbox"
          className="group flex items-center justify-between gap-3 rounded-xl border border-amber-300/80 bg-amber-50/75 px-4 py-3 transition-colors hover:border-amber-400 dark:border-amber-800/80 dark:bg-amber-950/35"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <Coins className="h-4 w-4 text-amber-700 dark:text-amber-300 shrink-0" />
            <p className="text-xs sm:text-sm font-semibold text-amber-950 dark:text-amber-100 truncate">
              Mannschaftskasse: {myOpenFinesCount}{" "}
              {myOpenFinesCount === 1 ? "offene Strafe" : "offene Strafen"} ·{" "}
              <span className="font-mono">
                {formatCentsEur(myOpenFinesCents)}
              </span>
            </p>
          </div>
          <span className="inline-flex items-center gap-0.5 text-xs font-semibold text-amber-900 dark:text-amber-200 group-hover:text-primary shrink-0">
            Zur Kasse
            <ChevronRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
          </span>
        </Link>
      )}

      {/* Primärer Fokus für reine Kassenwarte, Vereinshelfer oder Vereins-Admins (Above the Fold) */}
      {!loadingData && showTreasurerTop && cashbox && (
        <TreasurerCashboxCard
          teamId={activeTeam.teamId}
          cashbox={cashbox}
          onOptimisticPaid={handleOptimisticCashPaid}
          onRollbackPaid={handleRollbackCashPaid}
        />
      )}

      {!loadingData && showHelperTop && (
        <>
          <PlayerDutiesCard
            duties={personalDuties}
            buffetContributions={myBuffetContributions}
            teamSwapRequestsCount={teamSwapRequestsCount}
            nowMs={nowMs}
          />
          <HelperDutiesHubCard
            clubId={activeTeam.clubId}
            memberId={myMembership?.memberId ?? null}
            openDuties={openClaimableDuties}
            myWorkHours={myWorkHours}
            onClaimed={reloadDuties}
          />
        </>
      )}

      {!loadingData && showClubAdminTop && clubAdminSummary && (
        <ClubAdminOverviewCard
          clubName={activeTeam.clubName}
          summary={clubAdminSummary}
          clubStandings={clubStandings}
        />
      )}

      {/* Hero-Fokus: Nächster Termin (+ Nächstes Punktspiel, wenn dazwischen Training liegt) */}
      {loadingData ? (
        <CardListSkeleton count={2} />
      ) : !nextEvent ? (
        <EmptyState
          icon={<Calendar className="h-5 w-5" />}
          title="Kein anstehender Termin"
          description={
            roleProfile.isStaff
              ? "Lege ein Training oder Punktspiel an oder verknüpfe euren Spielplan."
              : "Sobald Trainer neue Trainings oder Spiele anlegen, erscheinen sie hier."
          }
          action={
            <Button size="sm" asChild>
              <Link href={roleProfile.isStaff ? "/termine?action=new" : "/termine"}>
                {roleProfile.isStaff ? "Termin anlegen" : "Zu den Terminen"}
              </Link>
            </Button>
          }
        />
      ) : (
        <div
          className={cn(
            "grid grid-cols-1 gap-4",
            showSeparateNextMatch && "md:grid-cols-2"
          )}
        >
          <Card interactive className="border-primary/25">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="flex items-center gap-2 text-base min-w-0">
                  <Calendar className="h-4 w-4 text-primary shrink-0" />
                  <Link
                    href={`/termine?eventId=${encodeURIComponent(nextEvent.id)}`}
                    className={cn(
                      CARD_OVERLAY_TRIGGER_CLASS,
                      "truncate transition-colors group-hover:text-primary"
                    )}
                  >
                    Nächster Termin
                  </Link>
                </CardTitle>
                <div className="flex items-center gap-1.5 shrink-0">
                  {nextEvent.matchDetails ? (
                    <MatchLocationBadge
                      isHome={nextEvent.matchDetails.isHome}
                      labelMode="long"
                    />
                  ) : (
                    <EventTypeBadge type={nextEvent.type} />
                  )}
                  {nextEventNominated && (
                    <Badge
                      variant="outline"
                      className="border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
                    >
                      Nominiert
                    </Badge>
                  )}
                  {roleProfile.isStaff &&
                    !nextEventNominated &&
                    nextEvent.type === "MATCH" &&
                    nextEvent.matchDetails && (
                      <Badge
                        variant="outline"
                        className={
                          nextEventNominatedCount > 0
                            ? "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
                            : "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300"
                        }
                      >
                        {nextEventNominatedCount > 0
                          ? `${nextEventNominatedCount} nominiert`
                          : "Kader offen"}
                      </Badge>
                    )}
                  <ChevronRight
                    className="h-4 w-4 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary"
                    aria-hidden="true"
                  />
                </div>
              </div>
              <CardDescription className="font-semibold text-foreground">
                {nextEvent.title}
                {nextEvent.matchDetails &&
                  standings?.availability === "AVAILABLE" && (() => {
                    const opp = findStandingRowForOpponent(
                      standings.rows,
                      nextEvent.matchDetails.opponentName
                    );
                    if (!opp || opp.rank === null) return null;
                    return (
                      <span className="font-normal text-muted-foreground">
                        {" "}
                        · Gegner Platz {opp.rank} ({opp.plusPoints}:
                        {opp.minusPoints})
                      </span>
                    );
                  })()}
              </CardDescription>
            </CardHeader>

            <CardContent className="space-y-3">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                  <Clock className="h-3.5 w-3.5 text-primary shrink-0" />
                  {formatEventDateTime(nextEvent.startAt)}
                </span>
                {nextEvent.meetingAt && (
                  <span className="font-medium text-foreground/90">
                    Treffpunkt:{" "}
                    {formatGermanTime(nextEvent.meetingAt, { includeUhr: true })}
                  </span>
                )}
                {nextEvent.venue && (
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5 text-primary shrink-0" />
                    <span>{nextEvent.venue.name}</span>
                    {nextEventMapsHref && (
                      <a
                        href={nextEventMapsHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className={cn(
                          CARD_ACTION_LAYER_CLASS,
                          "ml-1 inline-flex items-center gap-0.5 font-semibold text-primary hover:underline"
                        )}
                      >
                        Route
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </span>
                )}
                {activeTeam.usesResin &&
                  nextEvent.venue &&
                  nextEvent.venue.resinPolicy !== "UNKNOWN" && (
                    <ResinBadge policy={nextEvent.venue.resinPolicy} />
                  )}
              </div>

              {nextEventTrainingSummary && (
                <div className="space-y-0.5 text-xs text-muted-foreground">
                  <p className="inline-flex items-center gap-1.5 font-medium text-foreground">
                    <Dumbbell className="h-3.5 w-3.5 text-primary shrink-0" />
                    <span>
                      Training:{" "}
                      {nextEventTrainingSummary.focus ||
                        nextEventTrainingSummary.title}
                    </span>
                  </p>
                  {nextEventTrainingSummary.teamNotice && (
                    <p className="pl-5 text-muted-foreground line-clamp-2">
                      Hinweis: {nextEventTrainingSummary.teamNotice}
                    </p>
                  )}
                </div>
              )}

              {nextEvent.matchDetails?.jerseyColor && (
                <p className="text-xs text-muted-foreground">
                  Trikot:{" "}
                  <span className="font-semibold text-foreground">
                    {nextEvent.matchDetails.jerseySet
                      ? `${nextEvent.matchDetails.jerseySet.name} (${nextEvent.matchDetails.jerseyColor})`
                      : nextEvent.matchDetails.jerseyColor}
                  </span>
                </p>
              )}

              {/* Fahrgemeinschafts-Status für Spieler, Eltern & Betreuer */}
              {carpoolSummary && renderCarpoolSummaryLine(carpoolSummary)}

              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                {roleProfile.isStaff ? (
                  <span>
                    <strong className="font-semibold text-foreground">
                      {nextEvent.summary.accepted} zugesagt
                    </strong>{" "}
                    · {nextEvent.summary.maybe} vielleicht ·{" "}
                    {nextEvent.summary.declined} abgesagt ·{" "}
                    {nextEvent.summary.pending} offen ({nextEventResponseRate}%)
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5">
                    <Users className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                    <strong className="font-semibold text-foreground">
                      {nextEvent.summary.accepted}
                    </strong>{" "}
                    zugesagt
                  </span>
                )}
                {nextEventDeadlineState && !nextEventDeadlineState.isExpired && (
                  <span
                    className={cn(
                      "font-medium",
                      nextEventDeadlineState.isUrgent
                        ? "text-amber-700 dark:text-amber-400"
                        : "text-muted-foreground"
                    )}
                  >
                    Rückmeldefrist:{" "}
                    {formatEventDateTime(nextEventDeadlineState.deadlineAt)}
                  </span>
                )}
              </div>

              {rsvpTargets.length > 0 && (
                <div className={cn(CARD_ACTION_LAYER_CLASS, "pt-1 space-y-2")}>
                  {rsvpTargets.map((t) => {
                    const status = getMemberRsvpStatus(nextEvent, t.memberId);
                    return (
                      <RsvpControls
                        key={t.memberId}
                        teamId={activeTeam.teamId}
                        eventId={nextEvent.id}
                        memberId={t.memberId}
                        memberLabel={t.isOwn ? undefined : t.label}
                        memberAvatarUrl={t.avatarUrl}
                        currentStatus={status}
                        requireDeclineReason={nextEvent.requireDeclineReason}
                        rsvpDeadlineAt={nextEvent.rsvpDeadlineAt}
                        isCancelled={nextEvent.isCancelled}
                        isStaff={roleProfile.isStaff}
                        onOptimisticStatus={(nextStatus) =>
                          handleOptimisticRsvp(
                            nextEvent.id,
                            t.memberId,
                            nextStatus
                          )
                        }
                        onRollbackStatus={() =>
                          handleOptimisticRsvp(nextEvent.id, t.memberId, status)
                        }
                        onUpdated={(att) =>
                          handleConfirmedRsvp(nextEvent.id, t.memberId, att)
                        }
                      />
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Separates nächstes Punktspiel für alle Rollen, sobald der nächste Termin kein Spiel ist */}
          {showSeparateNextMatch && nextMatch && nextMatch.matchDetails && (
            <Card interactive>
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between gap-2">
                  <CardTitle className="flex items-center gap-2 text-base min-w-0">
                    <Trophy className="h-4 w-4 text-primary shrink-0" />
                    <Link
                      href={`/termine?eventId=${encodeURIComponent(nextMatch.id)}`}
                      className={cn(
                        CARD_OVERLAY_TRIGGER_CLASS,
                        "truncate transition-colors group-hover:text-primary"
                      )}
                    >
                      Nächstes Punktspiel
                    </Link>
                  </CardTitle>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <MatchLocationBadge
                      isHome={nextMatch.matchDetails.isHome}
                      labelMode="long"
                    />
                    {nextMatchNominated && (
                      <Badge
                        variant="outline"
                        className="border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
                      >
                        Nominiert
                      </Badge>
                    )}
                    {roleProfile.isStaff && !nextMatchNominated && (
                      <Badge
                        variant="outline"
                        className={
                          nextMatchNominatedCount > 0
                            ? "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
                            : "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300"
                        }
                      >
                        {nextMatchNominatedCount > 0
                          ? `${nextMatchNominatedCount} nominiert`
                          : "Kader offen"}
                      </Badge>
                    )}
                    <ChevronRight
                      className="h-4 w-4 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary"
                      aria-hidden="true"
                    />
                  </div>
                </div>
                <CardDescription className="font-semibold text-foreground">
                  {nextMatch.matchDetails.opponentName}
                  {standings?.availability === "AVAILABLE" && (() => {
                    const opp = findStandingRowForOpponent(
                      standings.rows,
                      nextMatch.matchDetails.opponentName
                    );
                    if (!opp || opp.rank === null) return null;
                    return (
                      <span className="font-normal text-muted-foreground">
                        {" "}
                        · Platz {opp.rank} ({opp.plusPoints}:{opp.minusPoints})
                      </span>
                    );
                  })()}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                    <Clock className="h-3.5 w-3.5 text-primary shrink-0" />
                    Anwurf: {formatEventDateTime(nextMatch.startAt)}
                  </span>
                  {nextMatch.meetingAt && (
                    <span className="font-medium text-foreground/90">
                      Treffpunkt:{" "}
                      {formatGermanTime(nextMatch.meetingAt, {
                        includeUhr: true,
                      })}
                    </span>
                  )}
                  {nextMatch.venue && (
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5 text-primary shrink-0" />
                      <span>{nextMatch.venue.name}</span>
                      {nextMatchMapsHref && (
                        <a
                          href={nextMatchMapsHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className={cn(
                            CARD_ACTION_LAYER_CLASS,
                            "ml-1 inline-flex items-center gap-0.5 font-semibold text-primary hover:underline"
                          )}
                        >
                          Route
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </span>
                  )}
                  {activeTeam.usesResin &&
                    nextMatch.venue &&
                    nextMatch.venue.resinPolicy !== "UNKNOWN" && (
                      <ResinBadge policy={nextMatch.venue.resinPolicy} />
                    )}
                </div>

                {nextMatch.matchDetails.jerseyColor && (
                  <p className="text-xs text-muted-foreground">
                    Trikot:{" "}
                    <span className="font-semibold text-foreground">
                      {nextMatch.matchDetails.jerseySet
                        ? `${nextMatch.matchDetails.jerseySet.name} (${nextMatch.matchDetails.jerseyColor})`
                        : nextMatch.matchDetails.jerseyColor}
                    </span>
                  </p>
                )}

                {nextMatchCarpoolSummary &&
                  renderCarpoolSummaryLine(nextMatchCarpoolSummary)}

                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                  {roleProfile.isStaff ? (
                    <span>
                      <strong className="font-semibold text-foreground">
                        {nextMatch.summary.accepted} zugesagt
                      </strong>{" "}
                      · {nextMatch.summary.maybe} vielleicht ·{" "}
                      {nextMatch.summary.declined} abgesagt ·{" "}
                      {nextMatch.summary.pending} offen ({nextMatchResponseRate}
                      %)
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5">
                      <Users className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                      <strong className="font-semibold text-foreground">
                        {nextMatch.summary.accepted}
                      </strong>{" "}
                      zugesagt
                    </span>
                  )}
                  {nextMatchDeadlineState &&
                    !nextMatchDeadlineState.isExpired && (
                      <span
                        className={cn(
                          "font-medium",
                          nextMatchDeadlineState.isUrgent
                            ? "text-amber-700 dark:text-amber-400"
                            : "text-muted-foreground"
                        )}
                      >
                        Rückmeldefrist:{" "}
                        {formatEventDateTime(nextMatchDeadlineState.deadlineAt)}
                      </span>
                    )}
                </div>

                {rsvpTargets.length > 0 && (
                  <div className={cn(CARD_ACTION_LAYER_CLASS, "pt-1 space-y-2")}>
                    {rsvpTargets.map((t) => {
                      const status = getMemberRsvpStatus(nextMatch, t.memberId);
                      return (
                        <RsvpControls
                          key={t.memberId}
                          teamId={activeTeam.teamId}
                          eventId={nextMatch.id}
                          memberId={t.memberId}
                          memberLabel={t.isOwn ? undefined : t.label}
                          memberAvatarUrl={t.avatarUrl}
                          currentStatus={status}
                          requireDeclineReason={nextMatch.requireDeclineReason}
                          rsvpDeadlineAt={nextMatch.rsvpDeadlineAt}
                          isCancelled={nextMatch.isCancelled}
                          isStaff={roleProfile.isStaff}
                          onOptimisticStatus={(nextStatus) =>
                            handleOptimisticRsvp(
                              nextMatch.id,
                              t.memberId,
                              nextStatus
                            )
                          }
                          onRollbackStatus={() =>
                            handleOptimisticRsvp(
                              nextMatch.id,
                              t.memberId,
                              status
                            )
                          }
                          onUpdated={(att) =>
                            handleConfirmedRsvp(nextMatch.id, t.memberId, att)
                          }
                        />
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {/* Betreuer-Fokus: Orga-Checkliste direkt nach Hero, danach 3er-KPIs & Kader-Vorschau */}
      {!loadingData &&
        roleProfile.primaryFocus === "TEAM_MANAGER" &&
        managerOrgAlerts && <ManagerOrgaCard alerts={managerOrgAlerts} />}

      {/* Staff-Kennzahlen (kompakt, exklusiv für Trainer/Betreuer/Admins) */}
      {staffKpiGrid}

      {/* Trainer & Betreuer: Kader-Vorschau der nächsten Termine, Ausfall-Radar & Liga-Änderungen */}
      {!loadingData && roleProfile.isStaff && (
        <StaffReadinessCard
          items={staffReadiness}
          totalPlayers={players.length}
          unavailablePlayers={unavailablePlayers}
          recentLeagueChanges={recentLeagueChanges}
        />
      )}

      {/* Orga-Hinweise für Trainer (unterhalb der sportlichen Kader-Vorschau, nur wenn offen) */}
      {!loadingData &&
        roleProfile.isStaff &&
        roleProfile.primaryFocus !== "TEAM_MANAGER" &&
        managerOrgAlerts && <ManagerOrgaCard alerts={managerOrgAlerts} />}

      {/* Team-News & offene Umfragen (direkt nach Hero im Fokus statt ganz unten) */}
      {!loadingData && (
        <TeamPulseSection
          teamId={activeTeam.teamId}
          announcements={highlightedAnnouncements}
          openPolls={openUnvotedPolls}
          nowMs={nowMs}
          onPollUpdated={handlePollUpdated}
        />
      )}

      {/* Persönliche Dienste, Trikotwäsche, Buffet-Mitbring-Zusagen & Team-Tauschgesuche (vor der Terminliste) */}
      {!loadingData && !showHelperTop && (
        <PlayerDutiesCard
          duties={personalDuties}
          buffetContributions={myBuffetContributions}
          myWorkHours={roleProfile.isHelper ? null : myWorkHours}
          teamSwapRequestsCount={teamSwapRequestsCount}
          nowMs={nowMs}
        />
      )}

      {/* Kommende Termine & Schnell-RSVP für Spieler & Eltern (kompakt, 1-Klick pro Zeile) */}
      {!loadingData && rsvpTargets.length > 0 && followUpEvents.length > 0 && (
        <QuickRsvpList
          teamId={activeTeam.teamId}
          events={followUpEvents}
          rsvpTargets={rsvpTargets}
          isStaff={roleProfile.isStaff}
          nowMs={nowMs}
          onOptimisticRsvp={handleOptimisticRsvp}
          onRollbackRsvp={handleOptimisticRsvp}
          onConfirmedRsvp={handleConfirmedRsvp}
        />
      )}

      {/* Zusatzrollen in Personalunion (sauber unter dem Primär-Fokus gestapelt) */}
      {!loadingData &&
        roleProfile.isTreasurer &&
        !showTreasurerTop &&
        cashbox && (
          <TreasurerCashboxCard
            teamId={activeTeam.teamId}
            cashbox={cashbox}
            onOptimisticPaid={handleOptimisticCashPaid}
            onRollbackPaid={handleRollbackCashPaid}
          />
        )}

      {!loadingData && roleProfile.isHelper && !showHelperTop && (
        <HelperDutiesHubCard
          clubId={activeTeam.clubId}
          memberId={myMembership?.memberId ?? null}
          openDuties={openClaimableDuties}
          myWorkHours={myWorkHours}
          onClaimed={reloadDuties}
        />
      )}

      {!loadingData &&
        roleProfile.isClubAdmin &&
        !showClubAdminTop &&
        clubAdminSummary && (
          <ClubAdminOverviewCard
            clubName={activeTeam.clubName}
            summary={clubAdminSummary}
            clubStandings={clubStandings}
          />
        )}

      {/* Handball-Saisonform, letztes Ergebnis & Tabellenplatz */}
      {!loadingData &&
        (seasonSummary ||
          (standings?.availability === "AVAILABLE" &&
            Boolean(standings.ownStanding))) && (
          <PlayerSeasonFormCard summary={seasonSummary} standings={standings} />
        )}

      {/* Eltern-Übersicht verknüpfter Kinder (inkl. Verletzungs-/Statusmeldung & Team-Wechsel) */}
      {me.guardianLinks.length > 0 && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <UserCheck className="h-4 w-4 text-primary" />
              Verknüpfte Kinder-Profile
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {me.guardianLinks.map((link) => {
              const isOtherTeam = link.teamId !== activeTeam.teamId;
              const childTeamRank =
                !isOtherTeam &&
                standings?.availability === "AVAILABLE" &&
                standings.ownStanding?.rank != null
                  ? standings.ownStanding.rank
                  : null;
              return (
                <div
                  key={link.id}
                  className="rounded-xl border border-border bg-muted/30 p-3 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <Link
                      href={`/team?memberId=${encodeURIComponent(link.childMemberId)}`}
                      className="group flex items-center gap-2.5 min-w-0 flex-1"
                    >
                      <UserAvatar
                        src={link.childAvatarUrl}
                        firstName={link.childFirstName}
                        lastName={link.childLastName}
                        size="sm"
                        decorative
                      />
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold text-sm truncate transition-colors group-hover:text-primary">
                          {link.childFirstName} {link.childLastName}
                        </p>
                        <p className="text-xs text-muted-foreground truncate">
                          {link.teamName} · {link.relationship}
                          {childTeamRank !== null
                            ? ` · Platz ${childTeamRank}`
                            : ""}
                        </p>
                      </div>
                    </Link>
                    {isOtherTeam ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => setActiveTeamId(link.teamId)}
                        className="shrink-0 text-xs"
                      >
                        Wechseln
                      </Button>
                    ) : (
                      <Link
                        href={`/team?memberId=${encodeURIComponent(link.childMemberId)}`}
                        aria-label={`Profil von ${link.childFirstName} ${link.childLastName} öffnen`}
                        className="text-muted-foreground hover:text-primary p-1"
                      >
                        <ChevronRight className="h-4 w-4" aria-hidden="true" />
                      </Link>
                    )}
                  </div>

                  <ChildAvailabilityControl
                    child={link}
                    upcomingEvents={isOtherTeam ? [] : events}
                    onStatusSaved={handleAvailabilitySaved}
                    onEventsDeclined={reloadEventsAndRoster}
                  />
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
