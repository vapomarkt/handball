import { useMutation, useQuery } from "@tanstack/react-query";
import {
  applyOptimisticCashEntryPaid,
  applyOptimisticRsvpToEvents,
  buildVenueMapsHref,
  DUTY_CATEGORY_LABELS,
  EVENT_TYPE_LABELS,
  findStandingRowForOpponent,
  formatBuffetQuantity,
  formatCentsEur,
  formatGermanCalendarDate,
  formatGermanDate,
  formatGermanTime,
  formatMemberAvailabilityDetails,
  formatMemberRoles,
  getChildrenMissingEmergencyContact,
  getClubAdminSummary,
  getDashboardAnnouncements,
  getDashboardFollowUpEvents,
  getDutyUrgencyLabel,
  getManagerOrgAlerts,
  getMemberRsvpStatus,
  getMyWorkHoursSummary,
  getNextUpcomingMatch,
  getOpenClaimableDuties,
  getOpenUnvotedPolls,
  getPersonalUpcomingDuties,
  getPlayerSeasonSummary,
  getRecentLeagueChanges,
  getRsvpDeadlineState,
  getStaffUpcomingReadiness,
  getTeamDutySwapRequestsForViewer,
  getTreasurerOpenFines,
  getUnavailableRosterPlayers,
  getUpcomingEvents,
  HANDBALL_POSITION_LABELS,
  hasMemberRole,
  isAnnouncementFresh,
  isAnyMemberNominated,
  isEventRsvpLocked,
  MATCH_OUTCOME_LABELS,
  resolveDashboardRoleProfile,
  RSVP_STATUS_LABELS,
  summarizeEventCarpools,
  type AvailabilityStatus,
  type CashboxOverviewDTO,
  type EventDTO,
  type MatchOutcome,
  type MeGuardianLinkDTO,
  type MePayloadDTO,
  type QuickProfileUpdateInput,
  type RsvpStatus,
  type TeamPollDTO,
} from "@throwoff/shared";
import { router } from "expo-router";
import React, { useMemo, useState } from "react";
import {
  Linking,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import {
  AvailabilityDetailsModal,
  type MobileAvailabilityDetailsSubmit,
  type MobileAvailabilityDetailsValues,
} from "../../src/components/availability-details-modal";
import {
  Body,
  Button,
  Card,
  EmptyState,
  Loading,
  Muted,
  Screen,
  Title,
  UserAvatar,
  formatDateTime,
} from "../../src/components/ui";
import { useActiveTeam } from "../../src/lib/active-team";
import { api } from "../../src/lib/api";
import { authClient } from "../../src/lib/auth-client";
import { unregisterPushNotifications } from "../../src/lib/notifications";
import { queryClient, queryKeys } from "../../src/lib/query-client";
import { colors, radius, spacing } from "../../src/theme";

const STATUS_OPTIONS: ReadonlyArray<{
  value: AvailabilityStatus;
  label: string;
  activeBg: string;
}> = [
  { value: "FIT", label: "Fit", activeBg: colors.success },
  { value: "INJURED", label: "Verletzt", activeBg: colors.danger },
  { value: "UNAVAILABLE", label: "Abwesend", activeBg: colors.warning },
];

const OUTCOME_SHORT: Record<MatchOutcome, string> = {
  WIN: "S",
  DRAW: "U",
  LOSS: "N",
};

const OUTCOME_BG: Record<MatchOutcome, string> = {
  WIN: colors.success,
  DRAW: colors.warning,
  LOSS: colors.danger,
};

type RsvpFilter = "ALL" | "OPEN";

function formatTimeOnly(iso: string) {
  return formatGermanTime(iso, { includeUhr: true });
}

export default function DashboardScreen() {
  const {
    me,
    loading,
    teams,
    activeTeam,
    activeMembership,
    rsvpTargets,
    setActiveTeamId,
  } = useActiveTeam();
  const teamId = activeTeam?.teamId;
  const clubId = activeTeam?.clubId;

  const hasGuardianLinksInTeam = useMemo(() => {
    if (!me || !teamId) return false;
    return me.guardianLinks.some((g) => g.teamId === teamId);
  }, [me, teamId]);

  const roleProfile = useMemo(
    () => resolveDashboardRoleProfile(activeTeam, hasGuardianLinksInTeam),
    [activeTeam, hasGuardianLinksInTeam]
  );

  const shouldLoadWorkHours = roleProfile.isHelper || roleProfile.isPlayer;

  const [filter, setFilter] = useState<RsvpFilter>("ALL");
  const [selectedTargetId, setSelectedTargetId] = useState<string>("");
  const [sessionRespondedKeys, setSessionRespondedKeys] = useState<string[]>(
    []
  );
  const [declineTargetKey, setDeclineTargetKey] = useState<string | null>(null);
  const [declineNote, setDeclineNote] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);
  const [availabilityNotice, setAvailabilityNotice] = useState<string | null>(
    null
  );
  const [availabilityModal, setAvailabilityModal] = useState<{
    mode: "self" | "child";
    memberId: string;
    subjectName: string | null;
    targetStatus: "INJURED" | "UNAVAILABLE";
    isNewTransition: boolean;
    initialValues: MobileAvailabilityDetailsValues;
    includeTeamEvents: boolean;
  } | null>(null);
  const [recentlyVotedPolls, setRecentlyVotedPolls] = useState<
    Record<string, TeamPollDTO>
  >({});

  const eventsQuery = useQuery({
    queryKey: queryKeys.events(teamId ?? "-"),
    queryFn: () => api.listTeamEvents(teamId!),
    enabled: Boolean(teamId),
  });
  const announcementsQuery = useQuery({
    queryKey: queryKeys.announcements(teamId ?? "-"),
    queryFn: () => api.listAnnouncements(teamId!),
    enabled: Boolean(teamId),
  });
  const pollsQuery = useQuery({
    queryKey: queryKeys.polls(teamId ?? "-"),
    queryFn: () => api.listPolls(teamId!),
    enabled: Boolean(teamId),
  });
  const dutiesQuery = useQuery({
    queryKey: roleProfile.shouldLoadClubWideDuties
      ? queryKeys.duties(clubId ?? "-")
      : queryKeys.teamDuties(clubId ?? "-", teamId ?? "-"),
    queryFn: () =>
      roleProfile.shouldLoadClubWideDuties
        ? api.listClubDuties(clubId!)
        : api.listClubDuties(clubId!, { teamId: teamId! }),
    enabled: Boolean(clubId && teamId),
  });
  const cashboxQuery = useQuery({
    queryKey: queryKeys.cashbox(teamId ?? "-"),
    queryFn: () => api.getCashboxOverview(teamId!),
    enabled: Boolean(teamId),
  });
  const buffetsQuery = useQuery({
    queryKey: queryKeys.buffets(teamId ?? "-"),
    queryFn: () => api.listTeamBuffets(teamId!),
    enabled: Boolean(teamId),
  });
  const standingsQuery = useQuery({
    queryKey: queryKeys.standings(teamId ?? "-"),
    queryFn: () => api.getTeamStandings(teamId!),
    enabled: Boolean(teamId),
  });
  const standings = standingsQuery.data?.standings ?? null;
  const membersQuery = useQuery({
    queryKey: queryKeys.members(teamId ?? "-"),
    queryFn: () => api.listTeamMembers(teamId!),
    enabled: Boolean(teamId && roleProfile.isStaff),
  });
  const changelogQuery = useQuery({
    queryKey: queryKeys.leagueChangelog(teamId ?? "-"),
    queryFn: () => api.listLeagueChangeLogs(teamId!),
    enabled: Boolean(teamId && roleProfile.isStaff),
  });
  const matchdaysQuery = useQuery({
    queryKey: queryKeys.matchdays(clubId ?? "-"),
    queryFn: () => api.listClubMatchdays(clubId!),
    enabled: Boolean(clubId && roleProfile.isClubAdmin),
  });
  const workHoursQuery = useQuery({
    queryKey: queryKeys.workHours(teamId ?? "-"),
    queryFn: () => api.getTeamWorkHours(teamId!),
    enabled: Boolean(teamId && shouldLoadWorkHours),
  });

  const [nowMs] = useState(() => Date.now());

  const allEvents = useMemo(
    () => eventsQuery.data?.events ?? [],
    [eventsQuery.data?.events]
  );

  const upcomingEvents = useMemo(
    () => getUpcomingEvents(allEvents, nowMs),
    [allEvents, nowMs]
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

  const carpoolsQuery = useQuery({
    queryKey: queryKeys.carpools(teamId ?? "-", nextEvent?.id ?? "-"),
    queryFn: () => api.listCarpools(teamId!, nextEvent!.id),
    enabled: Boolean(
      teamId && nextEvent?.id && roleProfile.shouldLoadCarpools
    ),
  });

  const nextMatchCarpoolsQuery = useQuery({
    queryKey: queryKeys.carpools(teamId ?? "-", nextMatch?.id ?? "-"),
    queryFn: () => api.listCarpools(teamId!, nextMatch!.id),
    enabled: Boolean(
      teamId &&
        showSeparateNextMatch &&
        nextMatch?.id &&
        roleProfile.shouldLoadCarpools
    ),
  });

  const viewerMemberIds = useMemo(() => {
    const ids = new Set<string>();
    if (activeMembership) ids.add(activeMembership.memberId);
    if (me) {
      for (const g of me.guardianLinks) ids.add(g.childMemberId);
    }
    return ids;
  }, [me, activeMembership]);

  const availabilityMutation = useMutation({
    mutationFn: (payload: Partial<QuickProfileUpdateInput>) =>
      api.updateMyProfile(payload),
    onMutate: async (payload) => {
      setActionError(null);
      await queryClient.cancelQueries({ queryKey: queryKeys.me });
      const previous = queryClient.getQueryData<MePayloadDTO>(queryKeys.me);
      if (previous) {
        queryClient.setQueryData<MePayloadDTO>(queryKeys.me, {
          ...previous,
          memberships:
            payload.availabilityStatus && teamId
              ? previous.memberships.map((m) =>
                  m.team.id === teamId
                    ? {
                        ...m,
                        availabilityStatus: payload.availabilityStatus!,
                        ...(payload.availabilityStatus === "FIT"
                          ? {
                              injuryBodyArea: null,
                              injuryCapability: null,
                              medicalSportsBan: false,
                              unavailableUntil: null,
                              injuryNote: null,
                            }
                          : {}),
                      }
                    : m
                )
              : previous.memberships,
          guardianLinks:
            payload.childMemberId && payload.childAvailabilityStatus
              ? previous.guardianLinks.map((g) =>
                  g.childMemberId === payload.childMemberId
                    ? {
                        ...g,
                        childAvailabilityStatus:
                          payload.childAvailabilityStatus!,
                        ...(payload.childAvailabilityStatus === "FIT"
                          ? {
                              childInjuryBodyArea: null,
                              childInjuryCapability: null,
                              childMedicalSportsBan: false,
                              childUnavailableUntil: null,
                              childInjuryNote: null,
                            }
                          : {}),
                      }
                    : g
                )
              : previous.guardianLinks,
        });
      }
      return { previous };
    },
    onSuccess: (res) => {
      const declined =
        (res.declinedEventCount ?? 0) + (res.childDeclinedEventCount ?? 0);
      if (declined > 0) {
        setAvailabilityNotice(
          `Status gespeichert · ${declined} ${
            declined === 1 ? "Termin" : "Termine"
          } abgesagt.`
        );
      }
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.previous) {
        queryClient.setQueryData(queryKeys.me, ctx.previous);
      }
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.me });
      if (teamId) {
        void queryClient.invalidateQueries({
          queryKey: queryKeys.events(teamId),
        });
        void queryClient.invalidateQueries({
          queryKey: queryKeys.members(teamId),
        });
      }
    },
  });

  const rsvpMutation = useMutation({
    mutationFn: (vars: {
      eventId: string;
      memberId: string;
      status: Exclude<RsvpStatus, "PENDING">;
      declineReason?: string;
    }) =>
      api.upsertRsvp(teamId!, vars.eventId, {
        memberId: vars.memberId,
        status: vars.status,
        declineReasonCategory: vars.status === "DECLINED" ? "OTHER" : null,
        declineReason:
          vars.status === "DECLINED" && vars.declineReason?.trim()
            ? vars.declineReason.trim()
            : null,
      }),
    onMutate: async (vars) => {
      setActionError(null);
      if (!teamId) return { previous: undefined };
      const key = queryKeys.events(teamId);
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<{ events: EventDTO[] }>(key);
      if (previous) {
        queryClient.setQueryData<{ events: EventDTO[] }>(key, {
          events: applyOptimisticRsvpToEvents(previous.events, {
            eventId: vars.eventId,
            memberId: vars.memberId,
            status: vars.status,
          }),
        });
      }
      return { previous };
    },
    onSuccess: (data, vars) => {
      if (!teamId) return;
      setDeclineTargetKey(null);
      setDeclineNote("");
      const key = queryKeys.events(teamId);
      const current = queryClient.getQueryData<{ events: EventDTO[] }>(key);
      if (current && data?.attendance) {
        queryClient.setQueryData<{ events: EventDTO[] }>(key, {
          events: applyOptimisticRsvpToEvents(current.events, {
            eventId: vars.eventId,
            memberId: vars.memberId,
            status: data.attendance.status,
            attendance: data.attendance,
          }),
        });
      }
      void queryClient.invalidateQueries({
        queryKey: queryKeys.event(teamId, vars.eventId),
      });
    },
    onError: (err, _vars, ctx) => {
      if (teamId && ctx?.previous) {
        queryClient.setQueryData(queryKeys.events(teamId), ctx.previous);
      }
      setActionError(
        err instanceof Error
          ? err.message
          : "Rückmeldung konnte nicht gespeichert werden."
      );
    },
  });

  const markPaidMutation = useMutation({
    mutationFn: (entryId: string) =>
      api.updateCashboxEntryStatus(teamId!, entryId, "PAID"),
    onMutate: async (entryId) => {
      setActionError(null);
      if (!teamId) return { previous: undefined };
      const key = queryKeys.cashbox(teamId);
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<CashboxOverviewDTO>(key);
      if (previous) {
        queryClient.setQueryData<CashboxOverviewDTO>(
          key,
          applyOptimisticCashEntryPaid(previous, entryId, viewerMemberIds)
        );
      }
      return { previous };
    },
    onError: (err, _vars, ctx) => {
      if (teamId && ctx?.previous) {
        queryClient.setQueryData(queryKeys.cashbox(teamId), ctx.previous);
      }
      setActionError(
        err instanceof Error
          ? err.message
          : "Zahlungsstatus konnte nicht aktualisiert werden."
      );
    },
    onSettled: () => {
      if (teamId) {
        void queryClient.invalidateQueries({
          queryKey: queryKeys.cashbox(teamId),
        });
      }
    },
  });

  const claimDutyMutation = useMutation({
    mutationFn: (dutyId: string) =>
      api.claimDuty(clubId!, dutyId, activeMembership!.memberId),
    onSuccess: () => {
      setActionError(null);
      if (clubId) {
        void queryClient.invalidateQueries({
          queryKey: queryKeys.duties(clubId),
        });
      }
      if (teamId) {
        void queryClient.invalidateQueries({
          queryKey: queryKeys.workHours(teamId),
        });
      }
    },
    onError: (err) => {
      setActionError(
        err instanceof Error
          ? err.message
          : "Dienst konnte nicht übernommen werden."
      );
    },
  });

  const voteMutation = useMutation({
    mutationFn: (vars: { pollId: string; optionId: string }) =>
      api.votePoll(teamId!, vars.pollId, vars.optionId),
    onSuccess: (data) => {
      if (data?.poll) {
        setRecentlyVotedPolls((prev) => ({
          ...prev,
          [data.poll.id]: data.poll,
        }));
      }
      if (teamId) {
        void queryClient.invalidateQueries({
          queryKey: queryKeys.polls(teamId),
        });
      }
    },
  });

  const activeTarget = useMemo(
    () =>
      rsvpTargets.find((t) => t.memberId === selectedTargetId) ??
      rsvpTargets[0] ??
      null,
    [rsvpTargets, selectedTargetId]
  );

  const openFollowUpEvents = useMemo(() => {
    if (!activeTarget) return [];
    return followUpEvents.filter(
      (ev) => getMemberRsvpStatus(ev, activeTarget.memberId) === "PENDING"
    );
  }, [followUpEvents, activeTarget]);

  const filteredFollowUpEvents = useMemo(() => {
    if (filter !== "OPEN" || !activeTarget) return followUpEvents;
    const interacted = new Set(sessionRespondedKeys);
    return followUpEvents.filter(
      (ev) =>
        getMemberRsvpStatus(ev, activeTarget.memberId) === "PENDING" ||
        interacted.has(`${ev.id}:${activeTarget.memberId}`)
    );
  }, [filter, followUpEvents, activeTarget, sessionRespondedKeys]);

  const allDuties = useMemo(
    () => dutiesQuery.data?.duties ?? [],
    [dutiesQuery.data?.duties]
  );

  const myBuffetContributions = useMemo(
    () => buffetsQuery.data?.myUpcomingContributions ?? [],
    [buffetsQuery.data?.myUpcomingContributions]
  );

  const personalDuties = useMemo(() => {
    if (!me) return [];
    const linkedChildIds = new Set(
      me.guardianLinks.map((g) => g.childMemberId)
    );
    return getPersonalUpcomingDuties(allDuties, {
      userId: me.user.id,
      memberId: activeMembership?.memberId,
      linkedChildIds,
      nowMs,
    });
  }, [allDuties, me, activeMembership, nowMs]);

  const teamSwapRequestsCount = useMemo(() => {
    if (!me || !teamId) return 0;
    const linkedChildIds = new Set(
      me.guardianLinks.map((g) => g.childMemberId)
    );
    return getTeamDutySwapRequestsForViewer(allDuties, {
      teamId,
      userId: me.user.id,
      memberId: activeMembership?.memberId,
      linkedChildIds,
      nowMs,
    });
  }, [allDuties, me, teamId, activeMembership, nowMs]);

  const openClaimableDuties = useMemo(() => {
    if (!me || !roleProfile.isHelper) return [];
    return getOpenClaimableDuties(allDuties, {
      userId: me.user.id,
      memberId: activeMembership?.memberId,
      nowMs,
      limit: 4,
    });
  }, [allDuties, me, activeMembership, roleProfile.isHelper, nowMs]);

  const myWorkHours = useMemo(
    () =>
      getMyWorkHoursSummary(
        workHoursQuery.data?.summary,
        activeMembership?.memberId
      ),
    [workHoursQuery.data?.summary, activeMembership]
  );

  const openPolls = useMemo(
    () => getOpenUnvotedPolls(pollsQuery.data?.polls ?? []),
    [pollsQuery.data?.polls]
  );

  const displayedPolls = useMemo(() => {
    const list: TeamPollDTO[] = [];
    const seen = new Set<string>();
    for (const p of openPolls.slice(0, 2)) {
      seen.add(p.id);
      list.push(recentlyVotedPolls[p.id] ?? p);
    }
    for (const [id, voted] of Object.entries(recentlyVotedPolls)) {
      if (!seen.has(id) && list.length < 2) {
        seen.add(id);
        list.push(voted);
      }
    }
    return list;
  }, [openPolls, recentlyVotedPolls]);

  const highlightedAnnouncements = useMemo(
    () =>
      getDashboardAnnouncements(announcementsQuery.data?.announcements ?? [], 3),
    [announcementsQuery.data?.announcements]
  );

  const seasonSummary = useMemo(
    () => getPlayerSeasonSummary(allEvents),
    [allEvents]
  );

  if (loading) return <Loading />;
  if (!activeTeam) {
    return (
      <Screen>
        <EmptyState text="Du bist noch keinem Team zugeordnet. Nutze einen Einladungslink deines Trainers." />
      </Screen>
    );
  }

  const members = membersQuery.data?.members ?? [];
  const players = members.filter((m) => hasMemberRole(m, "PLAYER"));
  const fitCount = players.filter((m) => m.availabilityStatus === "FIT").length;
  const unclaimedCount = players.filter((m) => !m.isClaimed).length;

  const staffReadiness = roleProfile.isStaff
    ? getStaffUpcomingReadiness(followUpEvents, players.length, 4)
    : [];
  const unavailablePlayers = roleProfile.isStaff
    ? getUnavailableRosterPlayers(members)
    : [];
  const recentLeagueChanges = roleProfile.isStaff
    ? getRecentLeagueChanges(changelogQuery.data?.logs ?? [], nowMs, 7, 3)
    : [];
  const managerOrgAlerts = roleProfile.isStaff
    ? getManagerOrgAlerts({
        members,
        duties: allDuties,
        teamId: activeTeam.teamId,
        nowMs,
      })
    : null;

  const clubTeamsCount = teams.filter(
    (t) => t.clubId === activeTeam.clubId
  ).length;
  const clubAdminSummary = roleProfile.isClubAdmin
    ? getClubAdminSummary({
        clubTeamsCount: Math.max(1, clubTeamsCount),
        clubLogoUrl: activeTeam.clubLogoUrl,
        matchdays: matchdaysQuery.data?.matchdays ?? [],
        duties: allDuties,
        nowMs,
      })
    : null;

  const cashbox = cashboxQuery.data ?? null;
  const treasurerOpenFines = cashbox
    ? getTreasurerOpenFines(cashbox.entries, 4)
    : [];
  const myOpenFinesCents = cashbox?.summary.myOpenFinesCents ?? 0;
  const myOpenFinesCount = cashbox?.summary.myOpenFinesCount ?? 0;

  const visibleFollowUpEvents = filteredFollowUpEvents.slice(0, 4);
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
  const nextEventNominatedCount =
    nextEvent?.matchDetails?.nominatedMemberIds.length ?? 0;
  const nextEventResponded = nextEvent
    ? nextEvent.summary.accepted +
      nextEvent.summary.declined +
      nextEvent.summary.maybe
    : 0;
  const nextEventResponseRate =
    nextEvent && players.length > 0
      ? Math.min(100, Math.round((nextEventResponded / players.length) * 100))
      : 0;

  const nextMatchNominated = nextMatch
    ? isAnyMemberNominated(nextMatch, rsvpTargetMemberIds)
    : false;
  const nextMatchNominatedCount =
    nextMatch?.matchDetails?.nominatedMemberIds.length ?? 0;
  const nextMatchResponded = nextMatch
    ? nextMatch.summary.accepted +
      nextMatch.summary.declined +
      nextMatch.summary.maybe
    : 0;
  const nextMatchResponseRate =
    nextMatch && players.length > 0
      ? Math.min(100, Math.round((nextMatchResponded / players.length) * 100))
      : 0;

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

  const carpools = carpoolsQuery.data?.carpools ?? [];
  const showCarpoolLine = Boolean(
    roleProfile.shouldLoadCarpools &&
      nextEvent &&
      (nextEvent.type === "TOURNAMENT" ||
        (nextEvent.type === "MATCH" && nextEvent.matchDetails?.isHome === false) ||
        carpools.length > 0)
  );
  const carpoolSummary = showCarpoolLine
    ? summarizeEventCarpools(carpools, rsvpTargetMemberIds, me?.user.id)
    : null;

  const nextMatchCarpools = nextMatchCarpoolsQuery.data?.carpools ?? [];
  const showNextMatchCarpoolLine = Boolean(
    roleProfile.shouldLoadCarpools &&
      showSeparateNextMatch &&
      nextMatch &&
      (nextMatch.matchDetails?.isHome === false || nextMatchCarpools.length > 0)
  );
  const nextMatchCarpoolSummary = showNextMatchCarpoolLine
    ? summarizeEventCarpools(nextMatchCarpools, rsvpTargetMemberIds, me?.user.id)
    : null;

  const childrenMissingEmergency =
    roleProfile.isParent && me
      ? getChildrenMissingEmergencyContact(me.guardianLinks, activeTeam.teamId)
      : [];

  const showTreasurerTop =
    roleProfile.primaryFocus === "TREASURER" && Boolean(cashbox);
  const showHelperTop = roleProfile.primaryFocus === "HELPER";
  const showClubAdminTop =
    roleProfile.primaryFocus === "CLUB_ADMIN" && Boolean(clubAdminSummary);

  async function logout() {
    await unregisterPushNotifications().catch(() => undefined);
    await authClient.signOut();
    queryClient.clear();
  }

  function handleQuickRsvp(
    event: EventDTO,
    memberId: string,
    status: Exclude<RsvpStatus, "PENDING">
  ) {
    const key = `${event.id}:${memberId}`;
    if (status === "DECLINED" && event.requireDeclineReason) {
      if (declineTargetKey === key) {
        setDeclineTargetKey(null);
      } else {
        setDeclineTargetKey(key);
        setDeclineNote("");
      }
      return;
    }
    if (filter === "OPEN") {
      setSessionRespondedKeys((prev) =>
        prev.includes(key) ? prev : [...prev, key]
      );
    }
    rsvpMutation.mutate({ eventId: event.id, memberId, status });
  }

  function renderRsvpButtons(
    event: EventDTO,
    memberId: string,
    memberLabel?: string,
    memberAvatarUrl?: string | null
  ) {
    const currentStatus = getMemberRsvpStatus(event, memberId);
    const locked = isEventRsvpLocked(event, roleProfile.isStaff, nowMs);
    const key = `${event.id}:${memberId}`;
    const showDeclineInput = declineTargetKey === key;

    return (
      <View key={key} style={styles.rsvpBlock}>
        {memberLabel ? (
          <View style={styles.inlineAvatarRow}>
            <UserAvatar
              src={memberAvatarUrl}
              name={memberLabel}
              size="2xs"
            />
            <Text style={styles.rsvpTargetLabel}>
              Rückmeldung für {memberLabel}
            </Text>
          </View>
        ) : null}

        {locked ? (
          <Muted>
            Frist abgelaufen · {RSVP_STATUS_LABELS[currentStatus]}
          </Muted>
        ) : (
          <View style={styles.rsvpButtonRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: currentStatus === "ACCEPTED" }}
              onPress={() => handleQuickRsvp(event, memberId, "ACCEPTED")}
              style={[
                styles.rsvpPill,
                currentStatus === "ACCEPTED" && styles.rsvpAccepted,
              ]}
            >
              <Text
                style={[
                  styles.rsvpPillText,
                  currentStatus === "ACCEPTED" && styles.rsvpPillTextActive,
                ]}
              >
                ✓ Ja
              </Text>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: currentStatus === "MAYBE" }}
              onPress={() => handleQuickRsvp(event, memberId, "MAYBE")}
              style={[
                styles.rsvpPill,
                currentStatus === "MAYBE" && styles.rsvpMaybe,
              ]}
            >
              <Text
                style={[
                  styles.rsvpPillText,
                  currentStatus === "MAYBE" && styles.rsvpPillTextActive,
                ]}
              >
                ? Evtl.
              </Text>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: currentStatus === "DECLINED" }}
              onPress={() => handleQuickRsvp(event, memberId, "DECLINED")}
              style={[
                styles.rsvpPill,
                currentStatus === "DECLINED" && styles.rsvpDeclined,
              ]}
            >
              <Text
                style={[
                  styles.rsvpPillText,
                  currentStatus === "DECLINED" && styles.rsvpPillTextActive,
                ]}
              >
                ✕ Nein
              </Text>
            </Pressable>
          </View>
        )}

        {showDeclineInput ? (
          <View style={styles.declineBox}>
            <TextInput
              style={styles.declineInput}
              placeholder="Kurzer Absagegrund (Pflichtfeld)"
              placeholderTextColor={colors.textMuted}
              value={declineNote}
              onChangeText={setDeclineNote}
            />
            <View style={styles.declineActions}>
              <Pressable
                onPress={() => setDeclineTargetKey(null)}
                style={styles.declineCancel}
              >
                <Text style={styles.rsvpPillText}>Abbrechen</Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  if (filter === "OPEN") {
                    setSessionRespondedKeys((prev) =>
                      prev.includes(key) ? prev : [...prev, key]
                    );
                  }
                  rsvpMutation.mutate({
                    eventId: event.id,
                    memberId,
                    status: "DECLINED",
                    declineReason: declineNote || "Absage",
                  });
                }}
                style={styles.declineConfirm}
              >
                <Text style={styles.rsvpPillTextActive}>Absagen</Text>
              </Pressable>
            </View>
          </View>
        ) : null}
      </View>
    );
  }

  function renderTreasurerCard() {
    if (!cashbox) return null;
    return (
      <Card>
        <Title>Mannschaftskasse</Title>
        <View style={styles.kpiRow}>
          <View style={styles.kpiBox}>
            <Muted>Kassenstand</Muted>
            <Text
              style={[
                styles.kpiValue,
                {
                  color:
                    cashbox.summary.balanceCents >= 0
                      ? colors.success
                      : colors.danger,
                },
              ]}
            >
              {formatCentsEur(cashbox.summary.balanceCents)}
            </Text>
          </View>
          <View style={styles.kpiBox}>
            <Muted>Offen ({cashbox.summary.openFinesCount})</Muted>
            <Text style={[styles.kpiValue, { color: colors.warning }]}>
              {formatCentsEur(cashbox.summary.openFinesTotalCents)}
            </Text>
          </View>
        </View>

        {treasurerOpenFines.length === 0 ? (
          <Muted>Alle Strafen sind bezahlt ✓</Muted>
        ) : (
          treasurerOpenFines.map((entry) => (
            <View key={entry.id} style={styles.actionRow}>
              {entry.memberName ? (
                <UserAvatar
                  src={entry.memberAvatarUrl}
                  name={entry.memberName}
                  size="sm"
                />
              ) : null}
              <View style={styles.flex}>
                <Text style={styles.newsTitle}>
                  {entry.memberName ?? "Ohne Zuordnung"} ·{" "}
                  {formatCentsEur(entry.amountCents)}
                </Text>
                <Muted>
                  {entry.title} · {formatGermanDate(entry.createdAt)}
                </Muted>
              </View>
              <Pressable
                disabled={markPaidMutation.isPending}
                onPress={() => markPaidMutation.mutate(entry.id)}
                style={styles.inlineActionBtn}
              >
                <Text style={styles.inlineActionText}>✓ Bezahlt</Text>
              </Pressable>
            </View>
          ))
        )}
      </Card>
    );
  }

  function renderHelperHubCard() {
    if (openClaimableDuties.length === 0 && !myWorkHours) return null;
    return (
      <Card>
        <View style={styles.rowBetween}>
          <Title>Offene Vereinsdienste</Title>
          <Pressable onPress={() => router.push("/dienste")}>
            <Text style={styles.linkText}>Alle ›</Text>
          </Pressable>
        </View>

        {myWorkHours ? (
          <View style={styles.hoursBox}>
            <Text style={styles.newsTitle}>
              Stundenkonto: {myWorkHours.completedHours} h /{" "}
              {myWorkHours.targetHours} h
            </Text>
            <Muted>
              {myWorkHours.plannedHours > 0
                ? `+${myWorkHours.plannedHours} h geplant · `
                : ""}
              {myWorkHours.remainingHours > 0
                ? `Noch ${myWorkHours.remainingHours} h offen`
                : "Saisonziel erreicht 👍"}
            </Muted>
          </View>
        ) : null}

        {openClaimableDuties.length === 0 ? (
          <Muted>Alle anstehenden Vereinsdienste sind besetzt.</Muted>
        ) : (
          openClaimableDuties.map((duty) => (
            <View key={duty.id} style={styles.actionRow}>
              <View style={styles.flex}>
                <Text style={styles.newsTitle}>{duty.title}</Text>
                <Muted>
                  {duty.startAt ? `${formatDateTime(duty.startAt)} · ` : ""}
                  {DUTY_CATEGORY_LABELS[duty.category]} · {duty.openSlots} frei
                </Muted>
              </View>
              {activeMembership ? (
                <Pressable
                  disabled={claimDutyMutation.isPending}
                  onPress={() => claimDutyMutation.mutate(duty.id)}
                  style={styles.inlineActionBtn}
                >
                  <Text style={styles.inlineActionText}>+ Übernehmen</Text>
                </Pressable>
              ) : null}
            </View>
          ))
        )}
      </Card>
    );
  }

  function renderClubAdminCard() {
    if (!clubAdminSummary) return null;
    return (
      <Card>
        <Title>Vereins-Überblick · {activeTeam?.clubName}</Title>
        <View style={styles.kpiRow}>
          <View style={styles.kpiBox}>
            <Muted>Teams</Muted>
            <Text style={styles.kpiValue}>
              {clubAdminSummary.clubTeamsCount}
            </Text>
          </View>
          <View style={styles.kpiBox}>
            <Muted>Offene Dienste</Muted>
            <Text
              style={[
                styles.kpiValue,
                {
                  color:
                    clubAdminSummary.openClubDutySlots > 0
                      ? colors.warning
                      : colors.success,
                },
              ]}
            >
              {clubAdminSummary.openClubDutySlots}
            </Text>
          </View>
          <View style={styles.kpiBox}>
            <Muted>Heimspieltag</Muted>
            <Text style={styles.kpiValueSmall}>
              {clubAdminSummary.nextMatchday
                ? formatGermanDate(clubAdminSummary.nextMatchday.matchday.date)
                : "–"}
            </Text>
          </View>
        </View>
        {clubAdminSummary.nextMatchday ? (
          <Muted>
            {clubAdminSummary.nextMatchday.matchday.title} ·{" "}
            {clubAdminSummary.nextMatchday.totalSlots > 0
              ? `${clubAdminSummary.nextMatchday.assignedSlots}/${clubAdminSummary.nextMatchday.totalSlots} Dienste besetzt`
              : "Keine Dienste angelegt"}
          </Muted>
        ) : null}
      </Card>
    );
  }

  function renderCarpoolSummary(
    summary: ReturnType<typeof summarizeEventCarpools>
  ) {
    if (summary.bookedDriverName) {
      return (
        <View style={styles.inlineAvatarRow}>
          <UserAvatar
            src={summary.bookedDriverAvatarUrl}
            name={summary.bookedDriverName}
            size="2xs"
          />
          <Text style={styles.carpoolText}>
            Mitfahrt gebucht bei {summary.bookedDriverName}
          </Text>
        </View>
      );
    }
    return (
      <Text style={styles.carpoolText}>
        🚗{" "}
        {summary.isOwnDriver
          ? `Du fährst (${summary.totalAvailableSeats} frei)`
          : summary.totalCarpools > 0
            ? `${summary.totalAvailableSeats} freie Plätze (${summary.totalCarpools} Fahrten)`
            : "Noch keine Fahrgemeinschaft"}
      </Text>
    );
  }

  function renderPersonalDutiesCard(showCompactWorkHours: boolean) {
    const hasPersonalItems =
      personalDuties.length > 0 || myBuffetContributions.length > 0;
    const hasSwapRequests = teamSwapRequestsCount > 0;
    if (!hasPersonalItems && !hasSwapRequests) return null;

    const visibleDuties = personalDuties.slice(0, 4);
    const visibleBuffet = myBuffetContributions.slice(0, 4);

    const cardTitle =
      visibleDuties.length > 0 && visibleBuffet.length > 0
        ? "Deine Dienste & Mitbring-Zusagen"
        : visibleBuffet.length > 0
          ? "Deine Buffet-Zusagen"
          : visibleDuties.length > 0
            ? "Deine anstehenden Dienste"
            : "Dienste im Team";

    const showHours =
      showCompactWorkHours &&
      myWorkHours &&
      (myWorkHours.completedHours > 0 ||
        myWorkHours.plannedHours > 0 ||
        personalDuties.length > 0);

    return (
      <Card>
        <View style={styles.rowBetween}>
          <Title>{cardTitle}</Title>
          <Pressable onPress={() => router.push("/dienste")}>
            <Text style={styles.linkText}>Alle ›</Text>
          </Pressable>
        </View>

        {visibleDuties.map(
          ({ duty, assignment, isLaundry, isSwapRequested }) => {
            const urgency = getDutyUrgencyLabel(duty.startAt, nowMs);
            return (
              <Pressable
                key={assignment.id}
                onPress={() => router.push("/dienste")}
                style={styles.dutyItem}
              >
                <View style={styles.rowBetween}>
                  <Text style={styles.newsTitle}>
                    {duty.title}
                    {isLaundry && duty.jerseySet
                      ? ` · ${duty.jerseySet.name}`
                      : ""}
                  </Text>
                  {isSwapRequested ? (
                    <Text style={styles.warningText}>Tausch gesucht</Text>
                  ) : null}
                </View>
                <Muted>
                  {urgency ? `${urgency} · ` : ""}
                  {duty.startAt ? `${formatDateTime(duty.startAt)} · ` : ""}
                  {DUTY_CATEGORY_LABELS[duty.category]}
                  {duty.hoursCredit > 0 ? ` · ${duty.hoursCredit} h` : ""}
                </Muted>
                {isLaundry && duty.jerseySet?.careInstructions ? (
                  <Text style={styles.careText}>
                    ✨ {duty.jerseySet.careInstructions}
                  </Text>
                ) : null}
              </Pressable>
            );
          }
        )}

        {visibleBuffet.map((c) => {
          const urgency = getDutyUrgencyLabel(c.eventStartAt, nowMs);
          return (
            <Pressable
              key={c.contributionId}
              onPress={() => router.push(`/termine/${c.eventId}`)}
              style={styles.dutyItem}
            >
              <Text style={styles.newsTitle}>
                🍰 Du bringst mit: {formatBuffetQuantity(c.quantity, c.unit)}{" "}
                {c.itemTitle}
                {c.note ? ` (${c.note})` : ""}
              </Text>
              <Muted>
                {urgency ? `${urgency} · ` : ""}
                {formatDateTime(c.eventStartAt)} · {c.eventTitle}
              </Muted>
            </Pressable>
          );
        })}

        {hasSwapRequests ? (
          <Pressable
            onPress={() => router.push("/dienste")}
            style={styles.swapHintRow}
          >
            <Text style={styles.warningText}>
              ⇄{" "}
              {teamSwapRequestsCount === 1
                ? "1 Tauschgesuch im Team · Kannst du einspringen?"
                : `${teamSwapRequestsCount} Tauschgesuche im Team · Kannst du einspringen?`}
            </Text>
          </Pressable>
        ) : null}

        {showHours && myWorkHours ? (
          <Pressable
            onPress={() => router.push("/dienste")}
            style={styles.workHoursFooter}
          >
            <Muted>
              Arbeitsstunden: {myWorkHours.completedHours} h /{" "}
              {myWorkHours.targetHours} h
              {myWorkHours.plannedHours > 0
                ? ` (+${myWorkHours.plannedHours} h geplant)`
                : ""}
            </Muted>
            <Text style={styles.linkText}>Konto ›</Text>
          </Pressable>
        ) : null}
      </Card>
    );
  }

  function renderSeasonFormCard() {
    const hasOfficialStandings = Boolean(
      standings &&
        standings.availability === "AVAILABLE" &&
        standings.ownStanding
    );
    const ownStanding = hasOfficialStandings ? standings!.ownStanding! : null;
    if (!seasonSummary && !ownStanding) return null;

    const lastMatch = seasonSummary?.lastMatch ?? null;
    const plusPoints = ownStanding?.plusPoints ?? seasonSummary?.plusPoints ?? 0;
    const minusPoints =
      ownStanding?.minusPoints ?? seasonSummary?.minusPoints ?? 0;
    const wins = ownStanding?.wins ?? seasonSummary?.wins ?? 0;
    const draws = ownStanding?.draws ?? seasonSummary?.draws ?? 0;
    const losses = ownStanding?.losses ?? seasonSummary?.losses ?? 0;
    const goalsFor = ownStanding?.goalsFor ?? seasonSummary?.goalsFor ?? 0;
    const goalsAgainst =
      ownStanding?.goalsAgainst ?? seasonSummary?.goalsAgainst ?? 0;
    const goalDiff = ownStanding?.goalDiff ?? seasonSummary?.goalDiff ?? 0;
    const goalDiffLabel = goalDiff > 0 ? `+${goalDiff}` : String(goalDiff);

    return (
      <Card>
        <Pressable
          onPress={() =>
            router.push(
              lastMatch
                ? `/termine/${lastMatch.eventId}`
                : "/termine?tab=table"
            )
          }
          style={styles.seasonHeader}
        >
          <View style={styles.rowBetween}>
            <Title>
              {lastMatch && ownStanding
                ? "Letztes Spiel & Tabelle"
                : lastMatch
                  ? "Letztes Spiel & Saisonform"
                  : "Aktuelle Liga-Tabelle"}
            </Title>
            <Text style={styles.pointsBadge}>
              {ownStanding && ownStanding.rank !== null
                ? `Pl. ${ownStanding.rank} · ${plusPoints}:${minusPoints}`
                : `${plusPoints}:${minusPoints} Pkt.`}
            </Text>
          </View>
          {lastMatch ? (
            <View style={styles.rowBetween}>
              <View style={styles.flex}>
                <Text style={styles.newsTitle}>
                  {lastMatch.isHome ? "Heim" : "Auswärts"} vs.{" "}
                  {lastMatch.opponentName}
                </Text>
                <Muted>
                  {formatGermanDate(lastMatch.startAt, {
                    includeWeekday: true,
                  })}{" "}
                  · {MATCH_OUTCOME_LABELS[lastMatch.outcome]}
                </Muted>
              </View>
              <Text
                style={[
                  styles.seasonScore,
                  { color: OUTCOME_BG[lastMatch.outcome] },
                ]}
              >
                {lastMatch.scoreWithHalfText}
              </Text>
            </View>
          ) : null}
        </Pressable>

        <View style={styles.seasonFooter}>
          <Muted>
            {wins}S · {draws}U · {losses}N · Tore {goalsFor}:{goalsAgainst} (
            {goalDiffLabel})
          </Muted>
          {seasonSummary && seasonSummary.recentForm.length > 0 ? (
            <View style={styles.formRow}>
              {seasonSummary.recentForm.map((m) => (
                <View
                  key={m.eventId}
                  style={[
                    styles.formChip,
                    { backgroundColor: OUTCOME_BG[m.outcome] },
                  ]}
                >
                  <Text style={styles.formChipText}>
                    {OUTCOME_SHORT[m.outcome]}
                  </Text>
                </View>
              ))}
            </View>
          ) : null}
        </View>

        {hasOfficialStandings && standings && ownStanding ? (
          <Pressable
            onPress={() => router.push("/termine?tab=table")}
            style={[styles.rowBetween, { marginTop: spacing(2) }]}
          >
            <View style={styles.flex}>
              <Muted>
                {standings.group?.name ?? "Liga"}
                {ownStanding.rank !== null
                  ? ` · ${ownStanding.rank}. von ${standings.activeTeamCount}`
                  : ""}
              </Muted>
            </View>
            <Text style={styles.linkText}>Tabelle →</Text>
          </Pressable>
        ) : null}
      </Card>
    );
  }

  function renderManagerOrgaCard() {
    if (!managerOrgAlerts || managerOrgAlerts.totalAlerts === 0) return null;
    return (
      <Card style={styles.warningCard}>
        <Title>Orga-Handlungsbedarf</Title>
        {managerOrgAlerts.openTeamDutySlots > 0 ||
        managerOrgAlerts.swapRequestCount > 0 ? (
          <Pressable
            onPress={() => router.push("/dienste")}
            style={styles.orgaRow}
          >
            <Body>
              📋 {managerOrgAlerts.openTeamDutySlots} offene Dienstplätze
              {managerOrgAlerts.swapRequestCount > 0
                ? ` · ${managerOrgAlerts.swapRequestCount} Tauschgesuche`
                : ""}
            </Body>
          </Pressable>
        ) : null}
        {managerOrgAlerts.minorsMissingEmergencyContact > 0 ? (
          <Pressable
            onPress={() => router.push("/team")}
            style={styles.orgaRow}
          >
            <Body>
              🛡 {managerOrgAlerts.minorsMissingEmergencyContact} Jugendspieler
              ohne Notfallkontakt
            </Body>
          </Pressable>
        ) : null}
        {managerOrgAlerts.unclaimedPlayersCount > 0 ? (
          <Pressable
            onPress={() => router.push("/team")}
            style={styles.orgaRow}
          >
            <Body>
              👤 {managerOrgAlerts.unclaimedPlayersCount} Spieler noch ohne
              Login
            </Body>
          </Pressable>
        ) : null}
      </Card>
    );
  }

  function openSelfAvailabilityModal(
    targetStatus: "INJURED" | "UNAVAILABLE",
    isNewTransition: boolean
  ) {
    if (!activeMembership) return;
    setAvailabilityNotice(null);
    setAvailabilityModal({
      mode: "self",
      memberId: activeMembership.memberId,
      subjectName: null,
      targetStatus,
      isNewTransition,
      includeTeamEvents: true,
      initialValues: {
        injuryBodyArea: activeMembership.injuryBodyArea ?? null,
        injuryCapability: activeMembership.injuryCapability ?? null,
        medicalSportsBan: activeMembership.medicalSportsBan ?? false,
        unavailableUntil: activeMembership.unavailableUntil ?? null,
        injuryNote: activeMembership.injuryNote ?? null,
      },
    });
  }

  function openChildAvailabilityModal(
    link: MeGuardianLinkDTO,
    targetStatus: "INJURED" | "UNAVAILABLE",
    isNewTransition: boolean
  ) {
    setAvailabilityNotice(null);
    setAvailabilityModal({
      mode: "child",
      memberId: link.childMemberId,
      subjectName: link.childFirstName,
      targetStatus,
      isNewTransition,
      includeTeamEvents: link.teamId === teamId,
      initialValues: {
        injuryBodyArea: link.childInjuryBodyArea ?? null,
        injuryCapability: link.childInjuryCapability ?? null,
        medicalSportsBan: link.childMedicalSportsBan ?? false,
        unavailableUntil: link.childUnavailableUntil ?? null,
        injuryNote: link.childInjuryNote ?? null,
      },
    });
  }

  async function handleAvailabilityModalSubmit(
    payload: MobileAvailabilityDetailsSubmit
  ) {
    if (!availabilityModal || !teamId) return;
    if (availabilityModal.mode === "self") {
      await availabilityMutation.mutateAsync({
        teamId,
        availabilityStatus: payload.availabilityStatus,
        injuryBodyArea: payload.injuryBodyArea,
        injuryCapability: payload.injuryCapability,
        medicalSportsBan: payload.medicalSportsBan,
        unavailableUntil: payload.unavailableUntil,
        injuryNote: payload.injuryNote,
        declineUpcomingEvents: payload.declineUpcomingEvents,
      });
    } else {
      await availabilityMutation.mutateAsync({
        childMemberId: availabilityModal.memberId,
        childAvailabilityStatus: payload.availabilityStatus,
        childInjuryBodyArea: payload.injuryBodyArea,
        childInjuryCapability: payload.injuryCapability,
        childMedicalSportsBan: payload.medicalSportsBan,
        childUnavailableUntil: payload.unavailableUntil,
        childInjuryNote: payload.injuryNote,
        childDeclineUpcomingEvents: payload.declineUpcomingEvents,
      });
    }
  }

  function renderAvailabilityCard() {
    if (!activeMembership || !roleProfile.isPlayer) return null;
    const formatted = formatMemberAvailabilityDetails({
      availabilityStatus: activeMembership.availabilityStatus,
      injuryBodyArea: activeMembership.injuryBodyArea ?? null,
      injuryCapability: activeMembership.injuryCapability ?? null,
      medicalSportsBan: activeMembership.medicalSportsBan ?? false,
      unavailableUntil: activeMembership.unavailableUntil ?? null,
      injuryNote: activeMembership.injuryNote ?? null,
    });
    const detailLine =
      formatted.summaryParts.length > 0
        ? formatted.summaryParts.join(" · ")
        : activeMembership.injuryNote || "Keine Details hinterlegt (optional)";

    return (
      <Card style={styles.statusCard}>
        <View style={styles.statusHeader}>
          <Text style={styles.statusLabel}>
            Mein Status
            {activeMembership.jerseyNumber
              ? ` · #${activeMembership.jerseyNumber}`
              : ""}
            {activeMembership.primaryPosition
              ? ` · ${HANDBALL_POSITION_LABELS[activeMembership.primaryPosition].short}`
              : ""}
          </Text>
        </View>
        <View style={styles.rsvpButtonRow}>
          {STATUS_OPTIONS.map((opt) => {
            const active = activeMembership.availabilityStatus === opt.value;
            return (
              <Pressable
                key={opt.value}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                onPress={() => {
                  setAvailabilityNotice(null);
                  if (opt.value === "FIT") {
                    if (active) return;
                    availabilityMutation.mutate({
                      teamId: teamId!,
                      availabilityStatus: "FIT",
                    });
                  } else {
                    openSelfAvailabilityModal(opt.value, !active);
                  }
                }}
                style={[
                  styles.rsvpPill,
                  active && {
                    backgroundColor: opt.activeBg,
                    borderColor: opt.activeBg,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.rsvpPillText,
                    active && styles.rsvpPillTextActive,
                  ]}
                >
                  {opt.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {activeMembership.availabilityStatus !== "FIT" ? (
          <View style={styles.availabilityMetaRow}>
            <Text style={styles.availabilityMetaText} numberOfLines={2}>
              {detailLine}
            </Text>
            <Pressable
              onPress={() =>
                openSelfAvailabilityModal(
                  activeMembership.availabilityStatus as
                    | "INJURED"
                    | "UNAVAILABLE",
                  false
                )
              }
            >
              <Text style={styles.availabilityEditLink}>
                {formatted.hasDetails ? "Bearbeiten" : "Details"}
              </Text>
            </Pressable>
          </View>
        ) : null}

        {activeMembership.availabilityStatus !== "FIT" &&
        formatted.isExpired &&
        activeMembership.unavailableUntil ? (
          <View style={styles.expiryBanner}>
            <Text style={styles.expiryText}>
              Zeitraum endete am{" "}
              {formatGermanCalendarDate(activeMembership.unavailableUntil)} –
              wieder fit?
            </Text>
            <View style={styles.expiryActions}>
              <Pressable
                onPress={() =>
                  availabilityMutation.mutate({
                    teamId: teamId!,
                    availabilityStatus: "FIT",
                  })
                }
                style={styles.expiryBtnPrimary}
              >
                <Text style={styles.expiryBtnPrimaryText}>Wieder Fit</Text>
              </Pressable>
              <Pressable
                onPress={() =>
                  openSelfAvailabilityModal(
                    activeMembership.availabilityStatus as
                      | "INJURED"
                      | "UNAVAILABLE",
                    false
                  )
                }
                style={styles.expiryBtnGhost}
              >
                <Text style={styles.expiryBtnGhostText}>Verlängern</Text>
              </Pressable>
            </View>
          </View>
        ) : null}

        {availabilityNotice ? (
          <Text style={styles.availabilityNotice}>{availabilityNotice}</Text>
        ) : null}
      </Card>
    );
  }

  return (
    <Screen>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={eventsQuery.isRefetching}
            onRefresh={() => void queryClient.invalidateQueries()}
            tintColor={colors.primary}
          />
        }
      >
        {/* Header & Team-Switcher */}
        <View style={styles.greetingRow}>
          <UserAvatar
            src={me?.user.image}
            name={me?.user.name}
            email={me?.user.email}
            size="sm"
          />
          <View style={styles.flex}>
            <Muted>
              Hallo {me?.user.name} · {formatMemberRoles(activeTeam.roles)}
            </Muted>
          </View>
        </View>

        {teams.length > 1 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <View style={styles.chipRow}>
              {teams.map((t) => (
                <Pressable
                  key={t.teamId}
                  onPress={() => setActiveTeamId(t.teamId)}
                  style={[
                    styles.chip,
                    t.teamId === teamId && styles.chipActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.chipText,
                      t.teamId === teamId && { color: colors.primaryText },
                    ]}
                  >
                    {t.teamName}
                  </Text>
                </Pressable>
              ))}
            </View>
          </ScrollView>
        ) : (
          <Title>
            {activeTeam.clubName} · {activeTeam.teamName}
          </Title>
        )}

        {/* Spieler-Status ganz oben (Fit / Verletzt / Abwesend inkl. Details) */}
        {roleProfile.isPlayer ? renderAvailabilityCard() : null}

        {/* Eltern-Hinweis fehlender Notfallkontakt */}
        {childrenMissingEmergency.length > 0 ? (
          <View style={styles.finesBanner}>
            <Text style={styles.finesText}>
              🛡 Notfallkontakt fehlt für{" "}
              {childrenMissingEmergency.map((c) => c.childName).join(", ")}
            </Text>
          </View>
        ) : null}

        {/* Offene Kassenstrafen für Nicht-Kassenwarte */}
        {myOpenFinesCents > 0 && !roleProfile.isTreasurer ? (
          <View style={styles.finesBanner}>
            <Text style={styles.finesText}>
              💰 Mannschaftskasse: {myOpenFinesCount}{" "}
              {myOpenFinesCount === 1 ? "offene Strafe" : "offene Strafen"} ·{" "}
              {formatCentsEur(myOpenFinesCents)}
            </Text>
          </View>
        ) : null}

        {/* Primärer Fokus für reine Kassenwarte, Helfer oder Vereins-Admins */}
        {showTreasurerTop ? renderTreasurerCard() : null}
        {showHelperTop ? (
          <>
            {renderPersonalDutiesCard(false)}
            {renderHelperHubCard()}
          </>
        ) : null}
        {showClubAdminTop ? renderClubAdminCard() : null}

        {/* Hero: Nächster Termin */}
        {nextEvent ? (
          <Card style={styles.heroCard}>
            <Pressable
              onPress={() => router.push(`/termine/${nextEvent.id}`)}
              style={styles.heroHeader}
            >
              <View style={styles.rowBetween}>
                <Text style={styles.heroEyebrow}>NÄCHSTER TERMIN</Text>
                <View style={styles.badgeRow}>
                  <Text style={styles.metaBadge}>
                    {nextEvent.matchDetails
                      ? nextEvent.matchDetails.isHome
                        ? "Heimspiel"
                        : "Auswärtsspiel"
                      : EVENT_TYPE_LABELS[nextEvent.type]}
                  </Text>
                  {nextEventNominated ? (
                    <Text style={styles.nominatedBadge}>Nominiert</Text>
                  ) : roleProfile.isStaff &&
                    nextEvent.type === "MATCH" &&
                    nextEvent.matchDetails ? (
                    <Text style={styles.metaBadge}>
                      {nextEventNominatedCount > 0
                        ? `${nextEventNominatedCount} nom.`
                        : "Kader offen"}
                    </Text>
                  ) : null}
                </View>
              </View>
              <Title>{nextEvent.title}</Title>
              {nextEvent.matchDetails &&
              standings?.availability === "AVAILABLE"
                ? (() => {
                    const opp = findStandingRowForOpponent(
                      standings.rows,
                      nextEvent.matchDetails.opponentName
                    );
                    if (!opp || opp.rank === null) return null;
                    return (
                      <Muted>
                        Gegner: Platz {opp.rank} ({opp.plusPoints}:
                        {opp.minusPoints} Pkt.)
                      </Muted>
                    );
                  })()
                : null}
              <Body>{formatDateTime(nextEvent.startAt)}</Body>
              {nextEvent.meetingAt ? (
                <Muted>Treffpunkt: {formatTimeOnly(nextEvent.meetingAt)}</Muted>
              ) : null}
              {nextEvent.venue ? (
                <View style={styles.venueRow}>
                  <Muted>{nextEvent.venue.name}</Muted>
                  {nextEventMapsHref ? (
                    <Pressable
                      onPress={() => void Linking.openURL(nextEventMapsHref)}
                    >
                      <Text style={styles.linkText}>Route ↗</Text>
                    </Pressable>
                  ) : null}
                </View>
              ) : null}
              {activeTeam.usesResin &&
              nextEvent.venue?.resinPolicy === "RESIN_FORBIDDEN" ? (
                <Text style={styles.warningText}>Harzverbot in dieser Halle</Text>
              ) : null}
              {nextEventTrainingSummary ? (
                <View style={styles.trainingHintBlock}>
                  <Text style={styles.trainingHintTitle}>
                    🏋️ Training:{" "}
                    {nextEventTrainingSummary.focus ||
                      nextEventTrainingSummary.title}
                  </Text>
                  {nextEventTrainingSummary.teamNotice ? (
                    <Muted>
                      Hinweis: {nextEventTrainingSummary.teamNotice}
                    </Muted>
                  ) : null}
                </View>
              ) : null}
              {nextEvent.matchDetails?.jerseyColor ? (
                <Muted>
                  Trikot:{" "}
                  {nextEvent.matchDetails.jerseySet
                    ? `${nextEvent.matchDetails.jerseySet.name} (${nextEvent.matchDetails.jerseyColor})`
                    : nextEvent.matchDetails.jerseyColor}
                </Muted>
              ) : null}
              {carpoolSummary ? renderCarpoolSummary(carpoolSummary) : null}
              {roleProfile.isStaff ? (
                <Muted>
                  {nextEvent.summary.accepted} zugesagt ·{" "}
                  {nextEvent.summary.maybe} evtl. · {nextEvent.summary.declined}{" "}
                  abgesagt · {nextEvent.summary.pending} offen (
                  {nextEventResponseRate}%)
                </Muted>
              ) : (
                <Muted>👥 {nextEvent.summary.accepted} zugesagt</Muted>
              )}
              {nextEventDeadlineState && !nextEventDeadlineState.isExpired ? (
                <Text
                  style={
                    nextEventDeadlineState.isUrgent
                      ? styles.warningText
                      : styles.deadlineMuted
                  }
                >
                  Rückmeldefrist:{" "}
                  {formatDateTime(nextEventDeadlineState.deadlineAt)}
                </Text>
              ) : null}
            </Pressable>

            {rsvpTargets.length > 0 ? (
              <View style={styles.heroRsvpWrap}>
                {rsvpTargets.map((t) =>
                  renderRsvpButtons(
                    nextEvent,
                    t.memberId,
                    t.isOwn ? undefined : t.label,
                    t.avatarUrl
                  )
                )}
              </View>
            ) : null}
          </Card>
        ) : (
          <Card>
            <Title>Kein anstehender Termin</Title>
            <Muted>
              Sobald neue Trainings oder Spiele angelegt sind, erscheinen sie
              hier.
            </Muted>
          </Card>
        )}

        {/* Separates nächstes Punktspiel für alle Rollen, sobald der nächste Termin kein Spiel ist */}
        {showSeparateNextMatch && nextMatch && nextMatch.matchDetails ? (
          <Card>
            <Pressable
              onPress={() => router.push(`/termine/${nextMatch.id}`)}
              style={styles.heroHeader}
            >
              <View style={styles.rowBetween}>
                <Text style={styles.heroEyebrow}>NÄCHSTES PUNKTSPIEL</Text>
                <View style={styles.badgeRow}>
                  <Text style={styles.metaBadge}>
                    {nextMatch.matchDetails.isHome
                      ? "Heimspiel"
                      : "Auswärtsspiel"}
                  </Text>
                  {nextMatchNominated ? (
                    <Text style={styles.nominatedBadge}>Nominiert</Text>
                  ) : roleProfile.isStaff ? (
                    <Text style={styles.metaBadge}>
                      {nextMatchNominatedCount > 0
                        ? `${nextMatchNominatedCount} nom.`
                        : "Kader offen"}
                    </Text>
                  ) : null}
                </View>
              </View>
              <Title>{nextMatch.matchDetails.opponentName}</Title>
              {standings?.availability === "AVAILABLE"
                ? (() => {
                    const opp = findStandingRowForOpponent(
                      standings.rows,
                      nextMatch.matchDetails.opponentName
                    );
                    if (!opp || opp.rank === null) return null;
                    return (
                      <Muted>
                        Platz {opp.rank} ({opp.plusPoints}:{opp.minusPoints}{" "}
                        Pkt.)
                      </Muted>
                    );
                  })()
                : null}
              <Body>Anwurf: {formatDateTime(nextMatch.startAt)}</Body>
              {nextMatch.meetingAt ? (
                <Muted>Treffpunkt: {formatTimeOnly(nextMatch.meetingAt)}</Muted>
              ) : null}
              {nextMatch.venue ? (
                <View style={styles.venueRow}>
                  <Muted>{nextMatch.venue.name}</Muted>
                  {nextMatchMapsHref ? (
                    <Pressable
                      onPress={() => void Linking.openURL(nextMatchMapsHref)}
                    >
                      <Text style={styles.linkText}>Route ↗</Text>
                    </Pressable>
                  ) : null}
                </View>
              ) : null}
              {activeTeam.usesResin &&
              nextMatch.venue?.resinPolicy === "RESIN_FORBIDDEN" ? (
                <Text style={styles.warningText}>Harzverbot in dieser Halle</Text>
              ) : null}
              {nextMatch.matchDetails.jerseyColor ? (
                <Muted>
                  Trikot:{" "}
                  {nextMatch.matchDetails.jerseySet
                    ? `${nextMatch.matchDetails.jerseySet.name} (${nextMatch.matchDetails.jerseyColor})`
                    : nextMatch.matchDetails.jerseyColor}
                </Muted>
              ) : null}
              {nextMatchCarpoolSummary
                ? renderCarpoolSummary(nextMatchCarpoolSummary)
                : null}
              {roleProfile.isStaff ? (
                <Muted>
                  {nextMatch.summary.accepted} zugesagt ·{" "}
                  {nextMatch.summary.maybe} evtl. · {nextMatch.summary.declined}{" "}
                  abgesagt · {nextMatch.summary.pending} offen (
                  {nextMatchResponseRate}%)
                </Muted>
              ) : (
                <Muted>👥 {nextMatch.summary.accepted} zugesagt</Muted>
              )}
              {nextMatchDeadlineState && !nextMatchDeadlineState.isExpired ? (
                <Text
                  style={
                    nextMatchDeadlineState.isUrgent
                      ? styles.warningText
                      : styles.deadlineMuted
                  }
                >
                  Rückmeldefrist:{" "}
                  {formatDateTime(nextMatchDeadlineState.deadlineAt)}
                </Text>
              ) : null}
            </Pressable>

            {rsvpTargets.length > 0 ? (
              <View style={styles.heroRsvpWrap}>
                {rsvpTargets.map((t) =>
                  renderRsvpButtons(
                    nextMatch,
                    t.memberId,
                    t.isOwn ? undefined : t.label,
                    t.avatarUrl
                  )
                )}
              </View>
            ) : null}
          </Card>
        ) : null}

        {actionError ? <Text style={styles.errorText}>{actionError}</Text> : null}

        {/* Betreuer: Orga-Checkliste direkt nach Hero */}
        {roleProfile.primaryFocus === "TEAM_MANAGER"
          ? renderManagerOrgaCard()
          : null}

        {/* Staff 3er-KPIs */}
        {roleProfile.isStaff ? (
          <View style={styles.kpiRow}>
            <Pressable
              onPress={() => router.push("/team")}
              style={styles.kpiCard}
            >
              <Muted>Kader fit</Muted>
              <Text style={[styles.kpiValue, { color: colors.success }]}>
                {fitCount}/{players.length}
              </Text>
            </Pressable>
            <Pressable
              onPress={() =>
                nextEvent
                  ? router.push(`/termine/${nextEvent.id}`)
                  : router.push("/termine")
              }
              style={styles.kpiCard}
            >
              <Muted>Zusagen</Muted>
              <Text style={[styles.kpiValue, { color: colors.primary }]}>
                {nextEvent
                  ? `${nextEvent.summary.accepted}/${players.length}`
                  : "–"}
              </Text>
            </Pressable>
            <Pressable
              onPress={() => router.push("/team")}
              style={styles.kpiCard}
            >
              <Muted>Ohne Login</Muted>
              <Text
                style={[
                  styles.kpiValue,
                  {
                    color:
                      unclaimedCount > 0 ? colors.warning : colors.text,
                  },
                ]}
              >
                {unclaimedCount}
              </Text>
            </Pressable>
          </View>
        ) : null}

        {/* Trainer & Betreuer: Kader-Vorschau, Ausfall-Radar & Liga-Änderungen */}
        {roleProfile.isStaff && staffReadiness.length > 0 ? (
          <Card>
            <View style={styles.rowBetween}>
              <Title>Kader-Vorschau</Title>
              <Pressable onPress={() => router.push("/termine")}>
                <Text style={styles.linkText}>Alle ›</Text>
              </Pressable>
            </View>
            {staffReadiness.map((item) => (
              <Pressable
                key={item.event.id}
                onPress={() => router.push(`/termine/${item.event.id}`)}
                style={styles.dutyItem}
              >
                <View style={styles.rowBetween}>
                  <Text style={styles.newsTitle}>
                    {item.event.type === "MATCH" && item.event.matchDetails
                      ? item.event.matchDetails.opponentName
                      : item.event.title}
                  </Text>
                  <Text
                    style={{
                      color: item.isLowAttendance
                        ? colors.warning
                        : colors.success,
                      fontSize: 12,
                      fontWeight: "700",
                    }}
                  >
                    {item.accepted}/{players.length} ✓
                  </Text>
                </View>
                <Muted>
                  {formatDateTime(item.event.startAt)} · {item.pending} offen
                  {item.needsNomination
                    ? " · Kader offen"
                    : item.nominatedCount > 0
                      ? ` · ${item.nominatedCount} nominiert`
                      : ""}
                </Muted>
              </Pressable>
            ))}
          </Card>
        ) : null}

        {roleProfile.isStaff && unavailablePlayers.length > 0 ? (
          <Card>
            <Title>Aktuelle Ausfälle ({unavailablePlayers.length})</Title>
            <View style={styles.unavailableList}>
              {unavailablePlayers.slice(0, 8).map((p) => {
                const summary = formatMemberAvailabilityDetails({
                  availabilityStatus: p.status,
                  injuryBodyArea: p.injuryBodyArea,
                  injuryCapability: p.injuryCapability,
                  medicalSportsBan: p.medicalSportsBan,
                  unavailableUntil: p.unavailableUntil,
                  injuryNote: p.injuryNote,
                });
                const metaLine =
                  summary.summaryParts.length > 0
                    ? summary.summaryParts.join(" · ")
                    : p.injuryNote?.trim() || null;
                return (
                  <Pressable
                    key={p.memberId}
                    onPress={() => router.push("/team")}
                    style={styles.unavailableRow}
                  >
                    <UserAvatar
                      src={p.avatarUrl}
                      name={p.name}
                      size="xs"
                    />
                    <View style={styles.flex}>
                      <View style={styles.rowBetween}>
                        <Text style={styles.unavailableText} numberOfLines={1}>
                          {p.jerseyNumber ? `#${p.jerseyNumber} ` : ""}
                          {p.name}
                        </Text>
                        <Text
                          style={[
                            styles.unavailableBadge,
                            p.status === "INJURED"
                              ? styles.unavailableBadgeDanger
                              : styles.unavailableBadgeWarn,
                          ]}
                        >
                          {p.medicalSportsBan
                            ? "Sportverbot"
                            : p.status === "INJURED"
                              ? "Verletzt"
                              : "Abwesend"}
                        </Text>
                      </View>
                      {metaLine ? (
                        <Text
                          style={[
                            styles.unavailableMeta,
                            p.isExpired && styles.unavailableMetaExpired,
                          ]}
                          numberOfLines={1}
                        >
                          {metaLine}
                        </Text>
                      ) : null}
                    </View>
                  </Pressable>
                );
              })}
            </View>
          </Card>
        ) : null}

        {roleProfile.isStaff && recentLeagueChanges.length > 0 ? (
          <Card>
            <Title>Spielplan-Änderungen (7 Tage)</Title>
            {recentLeagueChanges.map((log) => (
              <View key={log.id} style={styles.dutyItem}>
                <Body>{log.summary}</Body>
                <Muted>Erkannt am {formatGermanDate(log.detectedAt)}</Muted>
              </View>
            ))}
          </Card>
        ) : null}

        {/* Orga-Hinweise für Trainer (unterhalb der Kader-Vorschau) */}
        {roleProfile.isStaff && roleProfile.primaryFocus !== "TEAM_MANAGER"
          ? renderManagerOrgaCard()
          : null}

        {/* Offene Umfragen mit 1-Klick-Abstimmen (direkt nach Hero statt ganz unten) */}
        {displayedPolls.length > 0 ? (
          <Card>
            <Title>Offene Umfragen</Title>
            {displayedPolls.map((poll) => {
              const hasVoted = poll.options.some((o) => o.votedByMe);
              return (
                <View key={poll.id} style={styles.pollBlock}>
                  <Text style={styles.newsTitle}>{poll.question}</Text>
                  <Muted>
                    {poll.allowMultiple ? "Mehrfachauswahl" : "Einfachauswahl"}{" "}
                    · {poll.totalVotes}{" "}
                    {poll.totalVotes === 1 ? "Stimme" : "Stimmen"}
                  </Muted>
                  {poll.options.map((opt) => {
                    const pct =
                      poll.totalVotes > 0
                        ? Math.round((opt.voteCount / poll.totalVotes) * 100)
                        : 0;
                    return (
                      <Pressable
                        key={opt.id}
                        disabled={voteMutation.isPending}
                        onPress={() =>
                          voteMutation.mutate({
                            pollId: poll.id,
                            optionId: opt.id,
                          })
                        }
                        style={[
                          styles.pollOption,
                          opt.votedByMe && styles.pollOptionVoted,
                        ]}
                      >
                        <Text style={styles.pollOptionText}>
                          {opt.votedByMe ? "✓ " : ""}
                          {opt.label}
                        </Text>
                        {hasVoted ? (
                          <Muted>
                            {pct}% ({opt.voteCount})
                          </Muted>
                        ) : null}
                      </Pressable>
                    );
                  })}
                </View>
              );
            })}
          </Card>
        ) : null}

        {/* Team-News (direkt nach Hero im Fokus statt ganz unten) */}
        {highlightedAnnouncements.length > 0 ? (
          <Card>
            <Title>Team-News</Title>
            {highlightedAnnouncements.map((a) => {
              const isFresh = isAnnouncementFresh(a, nowMs);
              return (
                <View key={a.id} style={styles.news}>
                  <View style={styles.rowBetween}>
                    <Text style={[styles.newsTitle, styles.flex]}>
                      {a.isPinned ? "📌 " : ""}
                      {a.title}
                    </Text>
                    {isFresh ? (
                      <Text style={styles.freshBadge}>Neu</Text>
                    ) : null}
                  </View>
                  <View style={styles.inlineAvatarRow}>
                    <UserAvatar
                      src={a.authorAvatarUrl}
                      name={a.authorName}
                      size="2xs"
                    />
                    <Muted>
                      {a.authorName} · {formatDateTime(a.createdAt)}
                    </Muted>
                  </View>
                  <Body>{a.body}</Body>
                </View>
              );
            })}
          </Card>
        ) : null}

        {/* Persönliche Dienste, Trikotwäsche & Buffet-Mitbring-Zusagen (vor der Terminliste) */}
        {!showHelperTop ? renderPersonalDutiesCard(!roleProfile.isHelper) : null}

        {/* Kommende Termine & Schnell-RSVP (kompakt, 1-Klick pro Zeile) */}
        {rsvpTargets.length > 0 && followUpEvents.length > 0 && activeTarget ? (
          <Card>
            <View style={styles.rowBetween}>
              <Title>Kommende Termine</Title>
              <Text style={styles.openCountText}>
                {openFollowUpEvents.length > 0
                  ? `${openFollowUpEvents.length} offen`
                  : "Alles beantwortet"}
              </Text>
            </View>

            <View style={styles.filterRow}>
              <Pressable
                onPress={() => {
                  setFilter("ALL");
                  setSessionRespondedKeys([]);
                }}
                style={[
                  styles.filterTab,
                  filter === "ALL" && styles.filterTabActive,
                ]}
              >
                <Text
                  style={[
                    styles.filterTabText,
                    filter === "ALL" && styles.filterTabTextActive,
                  ]}
                >
                  Alle ({followUpEvents.length})
                </Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  setFilter("OPEN");
                  setSessionRespondedKeys([]);
                }}
                style={[
                  styles.filterTab,
                  filter === "OPEN" && styles.filterTabActive,
                ]}
              >
                <Text
                  style={[
                    styles.filterTabText,
                    filter === "OPEN" && styles.filterTabTextActive,
                  ]}
                >
                  Offen ({openFollowUpEvents.length})
                </Text>
              </Pressable>
            </View>

            {rsvpTargets.length > 1 ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                <View style={styles.chipRow}>
                  {rsvpTargets.map((t) => (
                    <Pressable
                      key={t.memberId}
                      onPress={() => {
                        setSelectedTargetId(t.memberId);
                        setSessionRespondedKeys([]);
                      }}
                      style={[
                        styles.chip,
                        styles.chipWithAvatar,
                        t.memberId === activeTarget.memberId &&
                          styles.chipActive,
                      ]}
                    >
                      <UserAvatar
                        src={t.avatarUrl}
                        name={t.avatarName ?? t.label}
                        size="2xs"
                      />
                      <Text
                        style={[
                          styles.chipText,
                          t.memberId === activeTarget.memberId && {
                            color: colors.primaryText,
                          },
                        ]}
                      >
                        {t.label}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </ScrollView>
            ) : null}

            {visibleFollowUpEvents.length === 0 ? (
              <Muted>Alle kommenden Termine sind beantwortet 👍</Muted>
            ) : (
              visibleFollowUpEvents.map((ev) => {
                const status = getMemberRsvpStatus(ev, activeTarget.memberId);
                const deadlineState = getRsvpDeadlineState(ev, status, nowMs);
                return (
                  <View key={ev.id} style={styles.eventRow}>
                    <Pressable
                      onPress={() => router.push(`/termine/${ev.id}`)}
                      style={styles.eventRowHeader}
                    >
                      <Text style={styles.eventRowTitle}>
                        {ev.type === "MATCH" && ev.matchDetails
                          ? `${ev.matchDetails.isHome ? "Heim" : "Ausw."} · ${ev.matchDetails.opponentName}`
                          : ev.title}
                      </Text>
                      <Muted>
                        {formatDateTime(ev.startAt)}
                        {ev.venue ? ` · ${ev.venue.name}` : ""}
                      </Muted>
                      {deadlineState && !deadlineState.isExpired ? (
                        <Text
                          style={
                            deadlineState.isUrgent
                              ? styles.warningText
                              : styles.deadlineMuted
                          }
                        >
                          Frist: {formatDateTime(deadlineState.deadlineAt)}
                        </Text>
                      ) : null}
                    </Pressable>
                    {renderRsvpButtons(ev, activeTarget.memberId)}
                  </View>
                );
              })
            )}

            <Pressable
              onPress={() => router.push("/termine")}
              style={styles.footerLink}
            >
              <Text style={styles.linkText}>Alle Termine öffnen ›</Text>
            </Pressable>
          </Card>
        ) : null}

        {/* Zusatzrollen in Personalunion */}
        {roleProfile.isTreasurer && !showTreasurerTop
          ? renderTreasurerCard()
          : null}
        {roleProfile.isHelper && !showHelperTop ? renderHelperHubCard() : null}
        {roleProfile.isClubAdmin && !showClubAdminTop
          ? renderClubAdminCard()
          : null}

        {/* Handball-Saisonform & letztes Ergebnis */}
        {renderSeasonFormCard()}

        {/* Verknüpfte Kinder-Profile (inkl. Statusmeldung & schnellem Team-Wechsel) */}
        {me && me.guardianLinks.length > 0 ? (
          <Card>
            <Title>Verknüpfte Kinder-Profile</Title>
            {me.guardianLinks.map((link) => {
              const isOtherTeam = link.teamId !== activeTeam.teamId;
              const childStatus = link.childAvailabilityStatus ?? "FIT";
              const childFormatted = formatMemberAvailabilityDetails({
                availabilityStatus: childStatus,
                injuryBodyArea: link.childInjuryBodyArea ?? null,
                injuryCapability: link.childInjuryCapability ?? null,
                medicalSportsBan: link.childMedicalSportsBan ?? false,
                unavailableUntil: link.childUnavailableUntil ?? null,
                injuryNote: link.childInjuryNote ?? null,
              });
              return (
                <View key={link.id} style={styles.childCard}>
                  <View style={styles.actionRow}>
                    <UserAvatar
                      src={link.childAvatarUrl}
                      firstName={link.childFirstName}
                      lastName={link.childLastName}
                      size="sm"
                    />
                    <View style={styles.flex}>
                      <Text style={styles.newsTitle}>
                        {link.childFirstName} {link.childLastName}
                      </Text>
                      <Muted>
                        {link.teamName} · {link.relationship}
                      </Muted>
                    </View>
                    {isOtherTeam ? (
                      <Pressable
                        onPress={() => setActiveTeamId(link.teamId)}
                        style={styles.inlineActionBtn}
                      >
                        <Text style={styles.inlineActionText}>Wechseln</Text>
                      </Pressable>
                    ) : null}
                  </View>

                  <View style={styles.rsvpButtonRow}>
                    {STATUS_OPTIONS.map((opt) => {
                      const active = childStatus === opt.value;
                      return (
                        <Pressable
                          key={opt.value}
                          onPress={() => {
                            if (opt.value === "FIT") {
                              if (active) return;
                              availabilityMutation.mutate({
                                childMemberId: link.childMemberId,
                                childAvailabilityStatus: "FIT",
                              });
                            } else {
                              openChildAvailabilityModal(
                                link,
                                opt.value,
                                !active
                              );
                            }
                          }}
                          style={[
                            styles.rsvpPill,
                            active && {
                              backgroundColor: opt.activeBg,
                              borderColor: opt.activeBg,
                            },
                          ]}
                        >
                          <Text
                            style={[
                              styles.rsvpPillText,
                              active && styles.rsvpPillTextActive,
                            ]}
                          >
                            {opt.label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>

                  {childStatus !== "FIT" ? (
                    <View style={styles.availabilityMetaRow}>
                      <Text
                        style={styles.availabilityMetaText}
                        numberOfLines={2}
                      >
                        {childFormatted.summaryParts.length > 0
                          ? childFormatted.summaryParts.join(" · ")
                          : link.childInjuryNote || "Keine Details hinterlegt"}
                      </Text>
                      <Pressable
                        onPress={() =>
                          openChildAvailabilityModal(
                            link,
                            childStatus as "INJURED" | "UNAVAILABLE",
                            false
                          )
                        }
                      >
                        <Text style={styles.availabilityEditLink}>
                          {childFormatted.hasDetails ? "Bearbeiten" : "Details"}
                        </Text>
                      </Pressable>
                    </View>
                  ) : null}
                </View>
              );
            })}
          </Card>
        ) : null}

        <Button label="Abmelden" variant="secondary" onPress={logout} />
      </ScrollView>

      <AvailabilityDetailsModal
        visible={availabilityModal !== null}
        onClose={() => setAvailabilityModal(null)}
        targetStatus={availabilityModal?.targetStatus ?? "INJURED"}
        subjectName={availabilityModal?.subjectName ?? null}
        isNewStatusTransition={availabilityModal?.isNewTransition ?? true}
        memberId={availabilityModal?.memberId ?? ""}
        isStaff={roleProfile.isStaff}
        initialValues={
          availabilityModal?.initialValues ?? {
            injuryBodyArea: null,
            injuryCapability: null,
            medicalSportsBan: false,
            unavailableUntil: null,
            injuryNote: null,
          }
        }
        upcomingEvents={
          availabilityModal?.includeTeamEvents ? upcomingEvents : []
        }
        onSubmit={handleAvailabilityModalSubmit}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing(4), gap: spacing(3.5) },
  flex: { flex: 1 },
  greetingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(2.5),
  },
  inlineAvatarRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(1.5),
  },
  rowBetween: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing(2),
  },
  chipRow: { flexDirection: "row", gap: spacing(2) },
  chip: {
    paddingHorizontal: spacing(3),
    paddingVertical: spacing(2),
    borderRadius: radius.lg,
    backgroundColor: colors.surfaceAlt,
  },
  chipWithAvatar: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(1.5),
    paddingLeft: spacing(1.5),
  },
  chipActive: { backgroundColor: colors.primary },
  chipText: { color: colors.text, fontWeight: "600", fontSize: 13 },
  unavailableWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing(1.5),
  },
  unavailableChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(1.5),
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.lg,
    paddingLeft: spacing(1),
    paddingRight: spacing(2.5),
    paddingVertical: spacing(1),
  },
  unavailableText: {
    color: colors.text,
    fontSize: 12,
    fontWeight: "600",
  },
  statusCard: { gap: spacing(2) },
  statusHeader: { flexDirection: "row", justifyContent: "space-between" },
  statusLabel: { color: colors.textMuted, fontSize: 13, fontWeight: "600" },
  finesBanner: {
    backgroundColor: "rgba(234, 179, 8, 0.14)",
    borderColor: "rgba(234, 179, 8, 0.45)",
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: spacing(3.5),
    paddingVertical: spacing(3),
  },
  finesText: { color: "#fde047", fontSize: 13, fontWeight: "700" },
  warningCard: { borderColor: "rgba(234, 179, 8, 0.45)" },
  orgaRow: {
    paddingVertical: spacing(1.5),
    borderTopColor: colors.border,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  kpiRow: { flexDirection: "row", gap: spacing(2) },
  kpiCard: {
    flex: 1,
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing(3),
    gap: spacing(0.5),
  },
  kpiBox: {
    flex: 1,
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.sm,
    padding: spacing(2.5),
    gap: spacing(0.5),
  },
  kpiValue: { color: colors.text, fontSize: 18, fontWeight: "800" },
  kpiValueSmall: { color: colors.text, fontSize: 14, fontWeight: "800" },
  actionRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing(2.5),
    paddingVertical: spacing(2),
    borderTopColor: colors.border,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  inlineActionBtn: {
    minHeight: 40,
    paddingHorizontal: spacing(3),
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceAlt,
    alignItems: "center",
    justifyContent: "center",
  },
  inlineActionText: { color: colors.text, fontSize: 12, fontWeight: "700" },
  hoursBox: {
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.sm,
    padding: spacing(3),
    gap: spacing(0.5),
  },
  heroCard: { borderColor: "rgba(249, 115, 22, 0.45)", gap: spacing(3) },
  heroHeader: { gap: spacing(1) },
  heroEyebrow: {
    color: colors.primary,
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 0.8,
  },
  badgeRow: { flexDirection: "row", gap: spacing(1.5) },
  metaBadge: {
    color: colors.text,
    backgroundColor: colors.surfaceAlt,
    paddingHorizontal: spacing(2),
    paddingVertical: spacing(0.75),
    borderRadius: radius.sm,
    fontSize: 11,
    fontWeight: "600",
    overflow: "hidden",
  },
  nominatedBadge: {
    color: "#86efac",
    backgroundColor: "rgba(34, 197, 94, 0.16)",
    paddingHorizontal: spacing(2),
    paddingVertical: spacing(0.75),
    borderRadius: radius.sm,
    fontSize: 11,
    fontWeight: "700",
    overflow: "hidden",
  },
  venueRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(2.5),
  },
  carpoolText: { color: "#86efac", fontSize: 13, fontWeight: "600" },
  linkText: { color: colors.primary, fontSize: 13, fontWeight: "700" },
  warningText: { color: colors.warning, fontSize: 12, fontWeight: "600" },
  errorText: { color: colors.danger, fontSize: 13, fontWeight: "600" },
  heroRsvpWrap: { gap: spacing(2.5), paddingTop: spacing(1) },
  rsvpBlock: { gap: spacing(1.5) },
  rsvpTargetLabel: { color: colors.textMuted, fontSize: 12, fontWeight: "600" },
  rsvpButtonRow: { flexDirection: "row", gap: spacing(2) },
  rsvpPill: {
    flex: 1,
    minHeight: 44,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceAlt,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: spacing(2),
  },
  rsvpAccepted: { backgroundColor: colors.success, borderColor: colors.success },
  rsvpMaybe: { backgroundColor: colors.warning, borderColor: colors.warning },
  rsvpDeclined: { backgroundColor: colors.danger, borderColor: colors.danger },
  rsvpPillText: { color: colors.text, fontSize: 13, fontWeight: "700" },
  rsvpPillTextActive: {
    color: colors.primaryText,
    fontSize: 13,
    fontWeight: "800",
  },
  declineBox: {
    gap: spacing(2),
    backgroundColor: colors.background,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing(2.5),
  },
  declineInput: {
    color: colors.text,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    paddingHorizontal: spacing(3),
    paddingVertical: spacing(2),
    fontSize: 14,
  },
  declineActions: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: spacing(2),
  },
  declineCancel: {
    minHeight: 38,
    paddingHorizontal: spacing(3),
    justifyContent: "center",
  },
  declineConfirm: {
    minHeight: 38,
    paddingHorizontal: spacing(3),
    borderRadius: radius.sm,
    backgroundColor: colors.danger,
    justifyContent: "center",
  },
  openCountText: { color: colors.warning, fontSize: 12, fontWeight: "700" },
  filterRow: {
    flexDirection: "row",
    backgroundColor: colors.background,
    borderRadius: radius.sm,
    padding: spacing(1),
    gap: spacing(1),
  },
  filterTab: {
    flex: 1,
    minHeight: 38,
    borderRadius: radius.sm - 2,
    alignItems: "center",
    justifyContent: "center",
  },
  filterTabActive: { backgroundColor: colors.surfaceAlt },
  filterTabText: { color: colors.textMuted, fontSize: 13, fontWeight: "600" },
  filterTabTextActive: { color: colors.text, fontWeight: "700" },
  eventRow: {
    gap: spacing(2),
    paddingVertical: spacing(2.5),
    borderTopColor: colors.border,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  eventRowHeader: { gap: spacing(0.5) },
  eventRowTitle: { color: colors.text, fontSize: 15, fontWeight: "700" },
  footerLink: {
    paddingTop: spacing(2),
    borderTopColor: colors.border,
    borderTopWidth: StyleSheet.hairlineWidth,
    alignItems: "flex-end",
  },
  dutyItem: {
    gap: spacing(1),
    paddingVertical: spacing(2),
    borderTopColor: colors.border,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  careText: { color: "#7dd3fc", fontSize: 12, lineHeight: 18 },
  pollBlock: {
    gap: spacing(1.5),
    paddingTop: spacing(2),
    borderTopColor: colors.border,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  pollOption: {
    minHeight: 44,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceAlt,
    paddingHorizontal: spacing(3),
    paddingVertical: spacing(2),
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing(2),
  },
  pollOptionVoted: {
    borderColor: colors.success,
    backgroundColor: "rgba(34, 197, 94, 0.14)",
  },
  pollOptionText: { color: colors.text, fontSize: 14, fontWeight: "600", flex: 1 },
  news: {
    gap: spacing(1),
    paddingVertical: spacing(2),
    borderTopColor: colors.border,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  newsTitle: { color: colors.text, fontWeight: "700", fontSize: 15 },
  freshBadge: {
    color: colors.primary,
    backgroundColor: "rgba(217, 93, 36, 0.16)",
    paddingHorizontal: spacing(1.75),
    paddingVertical: spacing(0.5),
    borderRadius: radius.sm,
    fontSize: 11,
    fontWeight: "700",
    overflow: "hidden",
  },
  trainingHintBlock: { gap: spacing(0.5), paddingTop: spacing(0.5) },
  trainingHintTitle: { color: colors.text, fontSize: 13, fontWeight: "600" },
  deadlineMuted: { color: colors.textMuted, fontSize: 12, fontWeight: "600" },
  swapHintRow: {
    marginTop: spacing(1),
    paddingHorizontal: spacing(3),
    paddingVertical: spacing(2),
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: "rgba(234, 179, 8, 0.4)",
    backgroundColor: "rgba(234, 179, 8, 0.1)",
  },
  workHoursFooter: {
    marginTop: spacing(1),
    paddingTop: spacing(2),
    borderTopColor: colors.border,
    borderTopWidth: StyleSheet.hairlineWidth,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing(2),
  },
  seasonHeader: { gap: spacing(1.5) },
  pointsBadge: { color: colors.text, fontSize: 13, fontWeight: "800" },
  seasonScore: { fontSize: 16, fontWeight: "800" },
  seasonFooter: {
    paddingTop: spacing(2),
    borderTopColor: colors.border,
    borderTopWidth: StyleSheet.hairlineWidth,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: spacing(2),
  },
  formRow: { flexDirection: "row", gap: spacing(1) },
  formChip: {
    width: 22,
    height: 22,
    borderRadius: 6,
    alignItems: "center",
    justifyContent: "center",
  },
  formChipText: { color: colors.primaryText, fontSize: 11, fontWeight: "800" },
  availabilityMetaRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing(2),
    paddingTop: spacing(1.5),
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  availabilityMetaText: { color: colors.textMuted, fontSize: 12, flex: 1 },
  availabilityEditLink: {
    color: colors.primary,
    fontSize: 12,
    fontWeight: "700",
  },
  availabilityNotice: {
    color: colors.success,
    fontSize: 12,
    fontWeight: "600",
  },
  expiryBanner: {
    backgroundColor: "rgba(234, 179, 8, 0.14)",
    borderColor: "rgba(234, 179, 8, 0.45)",
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing(2.5),
    gap: spacing(2),
  },
  expiryText: { color: "#fde047", fontSize: 12, fontWeight: "600" },
  expiryActions: { flexDirection: "row", gap: spacing(2) },
  expiryBtnPrimary: {
    backgroundColor: colors.success,
    borderRadius: radius.sm,
    paddingHorizontal: spacing(3),
    paddingVertical: spacing(1.5),
  },
  expiryBtnPrimaryText: {
    color: colors.primaryText,
    fontSize: 12,
    fontWeight: "700",
  },
  expiryBtnGhost: {
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.sm,
    paddingHorizontal: spacing(3),
    paddingVertical: spacing(1.5),
    borderWidth: 1,
    borderColor: colors.border,
  },
  expiryBtnGhostText: { color: colors.text, fontSize: 12, fontWeight: "600" },
  unavailableList: { gap: spacing(2) },
  unavailableRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(2.5),
    paddingTop: spacing(2),
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  unavailableBadge: {
    fontSize: 11,
    fontWeight: "700",
    paddingHorizontal: spacing(2),
    paddingVertical: 2,
    borderRadius: radius.sm,
    overflow: "hidden",
  },
  unavailableBadgeDanger: {
    backgroundColor: "rgba(239, 68, 68, 0.2)",
    color: "#fca5a5",
  },
  unavailableBadgeWarn: {
    backgroundColor: "rgba(234, 179, 8, 0.2)",
    color: "#fde047",
  },
  unavailableMeta: { color: colors.textMuted, fontSize: 12, marginTop: 2 },
  unavailableMetaExpired: { color: "#fde047" },
  childCard: {
    gap: spacing(2),
    paddingTop: spacing(2),
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
});
