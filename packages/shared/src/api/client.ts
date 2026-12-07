import { ThrowOffApiError } from "../errors";
import type {
  RegisterPushTokenInput,
  UnregisterPushTokenInput,
} from "../schemas/push";
import type {
  BuffetTemplateDTO,
  CreateBuffetContributionInput,
  EventBuffetDTO,
  TeamBuffetsOverviewDTO,
  UpdateBuffetContributionInput,
} from "../../../../src/domain/schemas/buffet";
import type {
  CalendarSettingsResponseDTO,
  CalendarSyncRunResult,
  ExternalCalendarProvider,
  TeamCalendarShareDTO,
  UpdateCalendarPreferencesInput,
  UpdateTeamCalendarShareInput,
} from "../../../../src/domain/schemas/calendar";
import type { CarpoolDTO } from "../../../../src/domain/schemas/carpool";
import type {
  CashboxOverviewDTO,
  CashEntryStatus,
  TeamAnnouncementDTO,
  TeamCashEntryDTO,
  TeamPollDTO,
} from "../../../../src/domain/schemas/community";
import type {
  MatchdayDTO,
  TeamWorkHoursSummaryDTO,
  WorkDutyDTO,
} from "../../../../src/domain/schemas/duty";
import type {
  EventAttendanceResponseDTO,
  EventDTO,
  SubmitRsvpInput,
} from "../../../../src/domain/schemas/event";
import type { LeagueSyncChangeLogDTO } from "../../../../src/domain/schemas/league";
import type {
  ClaimInviteInput,
  InvitePreviewDTO,
} from "../../../../src/domain/schemas/invite";
import type {
  TeamMemberPublicDTO,
  TeamMemberSensitiveDTO,
} from "../../../../src/domain/schemas/member";
import type {
  QuickProfileUpdateInput,
  UpdateOnboardingStateInput,
  UserOnboardingStateDTO,
} from "../../../../src/domain/schemas/onboarding-state";
import type { TacticPlayDTO } from "../../../../src/domain/schemas/tactic";
import type {
  CarryOverNoteDTO,
  CreateTrainingSessionNoteInput,
  TrainingPlanDTO,
  TrainingSessionNoteDTO,
  UpdateTrainingPlanInput,
  UpdateTrainingSessionNoteInput,
} from "../../../../src/domain/schemas/training";
import type {
  CompetitionReconcileSummaryDTO,
  TeamCompetitionSummaryDTO,
} from "../../../../src/domain/schemas/competition";
import type {
  ClubStandingsOverviewDTO,
  TeamStandingsOverviewDTO,
  UpdateTeamStandingsSettingsInput,
} from "../../../../src/domain/schemas/standings";
import type { MePayloadDTO } from "../types/dto";

export interface ThrowOffApiClientConfig {
  /** Base URL without trailing slash (e.g. "https://throwoff.app" on mobile, "" in browser). */
  baseUrl: string;
  /** Optional provider for Authorization / Cookie headers (used by native clients). */
  getAuthHeaders?: () =>
    | Promise<Record<string, string>>
    | Record<string, string>;
  /** Optional app version sent as X-App-Version for diagnostics and soft-update checks. */
  appVersion?: string;
  /** Optional custom fetch implementation (useful in tests). */
  fetchImpl?: typeof fetch;
}

export class ThrowOffApiClient {
  private readonly baseUrl: string;
  private readonly getAuthHeaders?: ThrowOffApiClientConfig["getAuthHeaders"];
  private readonly appVersion?: string;
  private readonly fetchImpl: typeof fetch;

  constructor(config: ThrowOffApiClientConfig) {
    this.baseUrl = config.baseUrl.replace(/\/+$/, "");
    this.getAuthHeaders = config.getAuthHeaders;
    this.appVersion = config.appVersion;
    this.fetchImpl = config.fetchImpl ?? fetch;
  }

  private async request<T>(
    path: string,
    init: RequestInit = {}
  ): Promise<T> {
    const authHeaders = this.getAuthHeaders
      ? await this.getAuthHeaders()
      : {};

    const isFormData =
      typeof FormData !== "undefined" && init.body instanceof FormData;

    const headers: Record<string, string> = {
      Accept: "application/json",
      ...(init.body && !isFormData ? { "Content-Type": "application/json" } : {}),
      ...(this.appVersion ? { "X-App-Version": this.appVersion } : {}),
      ...authHeaders,
      ...(init.headers as Record<string, string> | undefined),
    };

    let response: Response;
    try {
      response = await this.fetchImpl(`${this.baseUrl}${path}`, {
        ...init,
        headers,
        credentials: this.baseUrl === "" ? "same-origin" : "omit",
      });
    } catch (err) {
      throw new ThrowOffApiError(
        "NETWORK_ERROR",
        "Keine Verbindung zum ThrowOff-Server.",
        0,
        err instanceof Error ? err.message : err
      );
    }

    const text = await response.text();
    let parsed: unknown = null;
    if (text.length > 0) {
      try {
        parsed = JSON.parse(text);
      } catch {
        parsed = null;
      }
    }

    if (!response.ok) {
      throw ThrowOffApiError.fromResponse(response.status, parsed);
    }

    return parsed as T;
  }

  getMe(): Promise<MePayloadDTO> {
    return this.request<MePayloadDTO>("/api/v1/me");
  }

  listTeamEvents(
    teamId: string,
    params?: { from?: string; to?: string }
  ): Promise<{ events: EventDTO[] }> {
    const query = new URLSearchParams();
    if (params?.from) query.set("from", params.from);
    if (params?.to) query.set("to", params.to);
    const qs = query.toString();
    return this.request<{ events: EventDTO[] }>(
      `/api/v1/teams/${encodeURIComponent(teamId)}/events${qs ? `?${qs}` : ""}`
    );
  }

  getEventDetail(
    teamId: string,
    eventId: string
  ): Promise<{ event: EventDTO }> {
    return this.request<{ event: EventDTO }>(
      `/api/v1/teams/${encodeURIComponent(teamId)}/events/${encodeURIComponent(eventId)}`
    );
  }

  upsertRsvp(
    teamId: string,
    eventId: string,
    input: SubmitRsvpInput
  ): Promise<{ attendance: EventAttendanceResponseDTO }> {
    return this.request<{ attendance: EventAttendanceResponseDTO }>(
      `/api/v1/teams/${encodeURIComponent(teamId)}/events/${encodeURIComponent(eventId)}/rsvp`,
      {
        method: "PUT",
        body: JSON.stringify(input),
      }
    );
  }

  listCarpools(
    teamId: string,
    eventId: string
  ): Promise<{ carpools: CarpoolDTO[] }> {
    return this.request<{ carpools: CarpoolDTO[] }>(
      `/api/v1/teams/${encodeURIComponent(teamId)}/events/${encodeURIComponent(eventId)}/carpools`
    );
  }

  listTeamMembers(teamId: string): Promise<{
    members: Array<TeamMemberPublicDTO | TeamMemberSensitiveDTO>;
  }> {
    return this.request<{
      members: Array<TeamMemberPublicDTO | TeamMemberSensitiveDTO>;
    }>(
      `/api/v1/teams/${encodeURIComponent(teamId)}/members`
    );
  }

  listAnnouncements(
    teamId: string
  ): Promise<{ announcements: TeamAnnouncementDTO[] }> {
    return this.request<{ announcements: TeamAnnouncementDTO[] }>(
      `/api/v1/teams/${encodeURIComponent(teamId)}/announcements`
    );
  }

  listPolls(teamId: string): Promise<{ polls: TeamPollDTO[] }> {
    return this.request<{ polls: TeamPollDTO[] }>(
      `/api/v1/teams/${encodeURIComponent(teamId)}/polls`
    );
  }

  votePoll(
    teamId: string,
    pollId: string,
    optionId: string
  ): Promise<{ poll: TeamPollDTO }> {
    return this.request<{ poll: TeamPollDTO }>(
      `/api/v1/teams/${encodeURIComponent(teamId)}/polls/${encodeURIComponent(pollId)}/vote`,
      {
        method: "POST",
        body: JSON.stringify({ optionId }),
      }
    );
  }

  getCashboxOverview(teamId: string): Promise<CashboxOverviewDTO> {
    return this.request<CashboxOverviewDTO>(
      `/api/v1/teams/${encodeURIComponent(teamId)}/cashbox`
    );
  }

  updateCashboxEntryStatus(
    teamId: string,
    entryId: string,
    status: CashEntryStatus
  ): Promise<{ entry: TeamCashEntryDTO }> {
    return this.request<{ entry: TeamCashEntryDTO }>(
      `/api/v1/teams/${encodeURIComponent(teamId)}/cashbox/entries/${encodeURIComponent(entryId)}`,
      {
        method: "PATCH",
        body: JSON.stringify({ status }),
      }
    );
  }

  listLeagueChangeLogs(
    teamId: string
  ): Promise<{ logs: LeagueSyncChangeLogDTO[] }> {
    return this.request<{ logs: LeagueSyncChangeLogDTO[] }>(
      `/api/v1/teams/${encodeURIComponent(teamId)}/league-changelog`
    );
  }

  getTeamWorkHours(
    teamId: string
  ): Promise<{ summary: TeamWorkHoursSummaryDTO }> {
    return this.request<{ summary: TeamWorkHoursSummaryDTO }>(
      `/api/v1/teams/${encodeURIComponent(teamId)}/work-hours`
    );
  }

  listTactics(teamId: string): Promise<{ plays: TacticPlayDTO[] }> {
    return this.request<{ plays: TacticPlayDTO[] }>(
      `/api/v1/teams/${encodeURIComponent(teamId)}/tactics`
    );
  }

  listClubMatchdays(clubId: string): Promise<{ matchdays: MatchdayDTO[] }> {
    return this.request<{ matchdays: MatchdayDTO[] }>(
      `/api/v1/clubs/${encodeURIComponent(clubId)}/matchdays`
    );
  }

  listClubDuties(
    clubId: string,
    params?: { teamId?: string }
  ): Promise<{ duties: WorkDutyDTO[] }> {
    const query = new URLSearchParams();
    if (params?.teamId) query.set("teamId", params.teamId);
    const qs = query.toString();
    return this.request<{ duties: WorkDutyDTO[] }>(
      `/api/v1/clubs/${encodeURIComponent(clubId)}/duties${qs ? `?${qs}` : ""}`
    );
  }

  claimDuty(
    clubId: string,
    dutyId: string,
    memberId: string
  ): Promise<{ assignment: unknown }> {
    return this.request<{ assignment: unknown }>(
      `/api/v1/clubs/${encodeURIComponent(clubId)}/duties/${encodeURIComponent(dutyId)}/claim`,
      {
        method: "POST",
        body: JSON.stringify({ memberId }),
      }
    );
  }

  getInvite(token: string): Promise<{ invite: InvitePreviewDTO }> {
    return this.request<{ invite: InvitePreviewDTO }>(
      `/api/v1/invites/${encodeURIComponent(token)}`
    );
  }

  claimInvite(
    token: string,
    input: Partial<ClaimInviteInput> = {}
  ): Promise<unknown> {
    return this.request<unknown>(
      `/api/v1/invites/${encodeURIComponent(token)}/claim`,
      {
        method: "POST",
        body: JSON.stringify(input),
      }
    );
  }

  registerPushToken(
    input: RegisterPushTokenInput
  ): Promise<{ device: { id: string; platform: string; enabled: boolean } }> {
    return this.request<{
      device: { id: string; platform: string; enabled: boolean };
    }>("/api/v1/me/push-tokens", {
      method: "POST",
      body: JSON.stringify(input),
    });
  }

  unregisterPushToken(
    input: UnregisterPushTokenInput
  ): Promise<{ unregistered: boolean }> {
    return this.request<{ unregistered: boolean }>("/api/v1/me/push-tokens", {
      method: "DELETE",
      body: JSON.stringify(input),
    });
  }

  updateOnboardingState(
    input: UpdateOnboardingStateInput
  ): Promise<{ onboardingState: UserOnboardingStateDTO }> {
    return this.request<{ onboardingState: UserOnboardingStateDTO }>(
      "/api/v1/me/onboarding-state",
      {
        method: "PATCH",
        body: JSON.stringify(input),
      }
    );
  }

  updateMyProfile(
    input: Partial<QuickProfileUpdateInput>
  ): Promise<{
    member: unknown;
    child: unknown;
    declinedEventCount?: number;
    childDeclinedEventCount?: number;
  }> {
    return this.request<{
      member: unknown;
      child: unknown;
      declinedEventCount?: number;
      childDeclinedEventCount?: number;
    }>(
      "/api/v1/me/profile",
      {
        method: "PATCH",
        body: JSON.stringify(input),
      }
    );
  }

  uploadMyAvatar(
    formData: FormData
  ): Promise<{ user: MePayloadDTO["user"] }> {
    return this.request<{ user: MePayloadDTO["user"] }>("/api/v1/me/avatar", {
      method: "POST",
      body: formData,
    });
  }

  deleteMyAvatar(): Promise<{ user: MePayloadDTO["user"] }> {
    return this.request<{ user: MePayloadDTO["user"] }>("/api/v1/me/avatar", {
      method: "DELETE",
    });
  }

  listTeamBuffets(teamId: string): Promise<TeamBuffetsOverviewDTO> {
    return this.request<TeamBuffetsOverviewDTO>(
      `/api/v1/teams/${encodeURIComponent(teamId)}/buffets`
    );
  }

  listBuffetTemplates(
    teamId: string
  ): Promise<{ templates: BuffetTemplateDTO[] }> {
    return this.request<{ templates: BuffetTemplateDTO[] }>(
      `/api/v1/teams/${encodeURIComponent(teamId)}/buffet-templates`
    );
  }

  getEventBuffet(
    teamId: string,
    eventId: string
  ): Promise<{ buffet: EventBuffetDTO | null }> {
    return this.request<{ buffet: EventBuffetDTO | null }>(
      `/api/v1/teams/${encodeURIComponent(teamId)}/events/${encodeURIComponent(eventId)}/buffet`
    );
  }

  addBuffetContribution(
    teamId: string,
    eventId: string,
    itemId: string,
    input: Partial<CreateBuffetContributionInput>
  ): Promise<{ buffet: EventBuffetDTO }> {
    return this.request<{ buffet: EventBuffetDTO }>(
      `/api/v1/teams/${encodeURIComponent(teamId)}/events/${encodeURIComponent(eventId)}/buffet/items/${encodeURIComponent(itemId)}/contributions`,
      {
        method: "POST",
        body: JSON.stringify(input),
      }
    );
  }

  updateBuffetContribution(
    teamId: string,
    eventId: string,
    contributionId: string,
    input: UpdateBuffetContributionInput
  ): Promise<{ buffet: EventBuffetDTO }> {
    return this.request<{ buffet: EventBuffetDTO }>(
      `/api/v1/teams/${encodeURIComponent(teamId)}/events/${encodeURIComponent(eventId)}/buffet/contributions/${encodeURIComponent(contributionId)}`,
      {
        method: "PATCH",
        body: JSON.stringify(input),
      }
    );
  }

  deleteBuffetContribution(
    teamId: string,
    eventId: string,
    contributionId: string
  ): Promise<{ buffet: EventBuffetDTO }> {
    return this.request<{ buffet: EventBuffetDTO }>(
      `/api/v1/teams/${encodeURIComponent(teamId)}/events/${encodeURIComponent(eventId)}/buffet/contributions/${encodeURIComponent(contributionId)}`,
      { method: "DELETE" }
    );
  }

  getEventTrainingPlan(
    teamId: string,
    eventId: string
  ): Promise<{
    plan: TrainingPlanDTO | null;
    carryOverNotes: CarryOverNoteDTO[];
  }> {
    return this.request<{
      plan: TrainingPlanDTO | null;
      carryOverNotes: CarryOverNoteDTO[];
    }>(
      `/api/v1/teams/${encodeURIComponent(teamId)}/events/${encodeURIComponent(eventId)}/training`
    );
  }

  listTeamTrainingPlans(
    teamId: string,
    mode: "all" | "templates" | "sessions" = "all"
  ): Promise<{ plans: TrainingPlanDTO[] }> {
    return this.request<{ plans: TrainingPlanDTO[] }>(
      `/api/v1/teams/${encodeURIComponent(teamId)}/training-plans?mode=${encodeURIComponent(mode)}`
    );
  }

  updateTrainingPlan(
    teamId: string,
    planId: string,
    input: UpdateTrainingPlanInput
  ): Promise<{ plan: TrainingPlanDTO }> {
    return this.request<{ plan: TrainingPlanDTO }>(
      `/api/v1/teams/${encodeURIComponent(teamId)}/training-plans/${encodeURIComponent(planId)}`,
      {
        method: "PATCH",
        body: JSON.stringify(input),
      }
    );
  }

  createTrainingSessionNote(
    teamId: string,
    planId: string,
    input: CreateTrainingSessionNoteInput
  ): Promise<{ note: TrainingSessionNoteDTO }> {
    return this.request<{ note: TrainingSessionNoteDTO }>(
      `/api/v1/teams/${encodeURIComponent(teamId)}/training-plans/${encodeURIComponent(planId)}/notes`,
      {
        method: "POST",
        body: JSON.stringify(input),
      }
    );
  }

  updateTrainingSessionNote(
    teamId: string,
    planId: string,
    noteId: string,
    input: UpdateTrainingSessionNoteInput
  ): Promise<{ note: TrainingSessionNoteDTO }> {
    return this.request<{ note: TrainingSessionNoteDTO }>(
      `/api/v1/teams/${encodeURIComponent(teamId)}/training-plans/${encodeURIComponent(planId)}/notes/${encodeURIComponent(noteId)}`,
      {
        method: "PATCH",
        body: JSON.stringify(input),
      }
    );
  }

  deleteTrainingSessionNote(
    teamId: string,
    planId: string,
    noteId: string
  ): Promise<{ deleted: true }> {
    return this.request<{ deleted: true }>(
      `/api/v1/teams/${encodeURIComponent(teamId)}/training-plans/${encodeURIComponent(planId)}/notes/${encodeURIComponent(noteId)}`,
      { method: "DELETE" }
    );
  }

  // === Kalender-Synchronisation ===

  getCalendarSettings(): Promise<{ calendar: CalendarSettingsResponseDTO }> {
    return this.request<{ calendar: CalendarSettingsResponseDTO }>(
      "/api/v1/me/calendar"
    );
  }

  updateCalendarPreferences(
    input: UpdateCalendarPreferencesInput
  ): Promise<{ calendar: CalendarSettingsResponseDTO }> {
    return this.request<{ calendar: CalendarSettingsResponseDTO }>(
      "/api/v1/me/calendar",
      {
        method: "PATCH",
        body: JSON.stringify(input),
      }
    );
  }

  rotateCalendarFeedToken(): Promise<{ calendar: CalendarSettingsResponseDTO }> {
    return this.request<{ calendar: CalendarSettingsResponseDTO }>(
      "/api/v1/me/calendar/rotate-token",
      { method: "POST" }
    );
  }

  sendCalendarSetupEmail(): Promise<{ sent: true; email: string }> {
    return this.request<{ sent: true; email: string }>(
      "/api/v1/me/calendar/email-setup",
      { method: "POST" }
    );
  }

  startCalendarOAuth(
    provider: ExternalCalendarProvider,
    target: "web" | "mobile" = "mobile"
  ): Promise<{ authUrl: string; provider: ExternalCalendarProvider }> {
    return this.request<{ authUrl: string; provider: ExternalCalendarProvider }>(
      `/api/v1/me/calendar/oauth/${provider.toLowerCase()}/start?target=${encodeURIComponent(target)}&mode=json`
    );
  }

  triggerCalendarSync(provider: ExternalCalendarProvider): Promise<{
    syncResult: CalendarSyncRunResult;
    calendar: CalendarSettingsResponseDTO;
  }> {
    return this.request<{
      syncResult: CalendarSyncRunResult;
      calendar: CalendarSettingsResponseDTO;
    }>(`/api/v1/me/calendar/connections/${provider.toLowerCase()}/sync`, {
      method: "POST",
    });
  }

  disconnectCalendar(
    provider: ExternalCalendarProvider,
    deleteCalendar = false
  ): Promise<{
    disconnected: true;
    remoteCalendarDeleted: boolean;
    calendar: CalendarSettingsResponseDTO;
  }> {
    return this.request<{
      disconnected: true;
      remoteCalendarDeleted: boolean;
      calendar: CalendarSettingsResponseDTO;
    }>(
      `/api/v1/me/calendar/connections/${provider.toLowerCase()}?deleteCalendar=${deleteCalendar ? "true" : "false"}`,
      { method: "DELETE" }
    );
  }

  getTeamCalendarShare(
    teamId: string
  ): Promise<{ teamShare: TeamCalendarShareDTO }> {
    return this.request<{ teamShare: TeamCalendarShareDTO }>(
      `/api/v1/teams/${encodeURIComponent(teamId)}/calendar-share`
    );
  }

  updateTeamCalendarShare(
    teamId: string,
    input: UpdateTeamCalendarShareInput
  ): Promise<{ teamShare: TeamCalendarShareDTO }> {
    return this.request<{ teamShare: TeamCalendarShareDTO }>(
      `/api/v1/teams/${encodeURIComponent(teamId)}/calendar-share`,
      {
        method: "PATCH",
        body: JSON.stringify(input),
      }
    );
  }

  rotateTeamCalendarShareToken(
    teamId: string
  ): Promise<{ teamShare: TeamCalendarShareDTO }> {
    return this.request<{ teamShare: TeamCalendarShareDTO }>(
      `/api/v1/teams/${encodeURIComponent(teamId)}/calendar-share`,
      { method: "POST" }
    );
  }

  getSingleEventIcsUrl(teamId: string, eventId: string): string {
    return `${this.baseUrl}/api/v1/teams/${encodeURIComponent(teamId)}/events/${encodeURIComponent(eventId)}/ics`;
  }

  getTeamStandings(
    teamId: string,
    options?: { competitionId?: string | null }
  ): Promise<{ standings: TeamStandingsOverviewDTO }> {
    const qs = options?.competitionId
      ? `?competitionId=${encodeURIComponent(options.competitionId)}`
      : "";
    return this.request<{ standings: TeamStandingsOverviewDTO }>(
      `/api/v1/teams/${encodeURIComponent(teamId)}/standings${qs}`
    );
  }

  refreshTeamStandings(
    teamId: string,
    options?: { competitionId?: string | null }
  ): Promise<{ standings: TeamStandingsOverviewDTO }> {
    const qs = options?.competitionId
      ? `?competitionId=${encodeURIComponent(options.competitionId)}`
      : "";
    return this.request<{ standings: TeamStandingsOverviewDTO }>(
      `/api/v1/teams/${encodeURIComponent(teamId)}/standings/refresh${qs}`,
      { method: "POST" }
    );
  }

  updateTeamStandingsSettings(
    teamId: string,
    input: UpdateTeamStandingsSettingsInput
  ): Promise<{ standings: TeamStandingsOverviewDTO }> {
    return this.request<{ standings: TeamStandingsOverviewDTO }>(
      `/api/v1/teams/${encodeURIComponent(teamId)}/standings/settings`,
      {
        method: "PATCH",
        body: JSON.stringify(input),
      }
    );
  }

  updateTeamCompetition(
    teamId: string,
    linkId: string,
    action: "SET_PRIMARY" | "CONFIRM" | "DISMISS" | "ACKNOWLEDGE"
  ): Promise<{
    competitions: TeamCompetitionSummaryDTO[];
    message: string;
    standings: TeamStandingsOverviewDTO;
  }> {
    return this.request<{
      competitions: TeamCompetitionSummaryDTO[];
      message: string;
      standings: TeamStandingsOverviewDTO;
    }>(
      `/api/v1/teams/${encodeURIComponent(teamId)}/competitions/${encodeURIComponent(linkId)}`,
      {
        method: "PATCH",
        body: JSON.stringify({ action }),
      }
    );
  }

  removeTeamCompetition(
    teamId: string,
    linkId: string
  ): Promise<{
    competitions: TeamCompetitionSummaryDTO[];
    standings: TeamStandingsOverviewDTO;
  }> {
    return this.request<{
      competitions: TeamCompetitionSummaryDTO[];
      standings: TeamStandingsOverviewDTO;
    }>(
      `/api/v1/teams/${encodeURIComponent(teamId)}/competitions/${encodeURIComponent(linkId)}`,
      { method: "DELETE" }
    );
  }

  reconcileTeamCompetitions(
    teamId: string
  ): Promise<{
    summary: CompetitionReconcileSummaryDTO;
    standings: TeamStandingsOverviewDTO;
  }> {
    return this.request<{
      summary: CompetitionReconcileSummaryDTO;
      standings: TeamStandingsOverviewDTO;
    }>(`/api/v1/teams/${encodeURIComponent(teamId)}/competitions`, {
      method: "POST",
    });
  }

  getClubStandings(
    clubId: string
  ): Promise<{ overview: ClubStandingsOverviewDTO }> {
    return this.request<{ overview: ClubStandingsOverviewDTO }>(
      `/api/v1/clubs/${encodeURIComponent(clubId)}/standings`
    );
  }
}

export function createThrowOffApiClient(
  config: ThrowOffApiClientConfig
): ThrowOffApiClient {
  return new ThrowOffApiClient(config);
}
