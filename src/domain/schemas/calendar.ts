import { z } from "zod";
import { BRANDING } from "../../config/branding";
import type { EventType, ResinPolicy } from "./event";
import type { RsvpStatus } from "./handball";

export const ExternalCalendarProviderSchema = z.enum(["GOOGLE", "MICROSOFT"]);
export type ExternalCalendarProvider = z.infer<
  typeof ExternalCalendarProviderSchema
>;

export const ExternalCalendarConnectionStatusSchema = z.enum([
  "ACTIVE",
  "REAUTH_REQUIRED",
  "ERROR",
  "DISCONNECTED",
]);
export type ExternalCalendarConnectionStatus = z.infer<
  typeof ExternalCalendarConnectionStatusSchema
>;

export const EXTERNAL_CALENDAR_PROVIDER_LABELS: Record<
  ExternalCalendarProvider,
  string
> = {
  GOOGLE: "Google Kalender",
  MICROSOFT: "Microsoft / Outlook",
};

export const ALLOWED_REMINDER_MINUTES = [15, 30, 60, 120] as const;
export type AllowedReminderMinutes = (typeof ALLOWED_REMINDER_MINUTES)[number];

export const ReminderMinutesSchema = z
  .number()
  .int()
  .refine(
    (v): v is AllowedReminderMinutes =>
      (ALLOWED_REMINDER_MINUTES as readonly number[]).includes(v),
    "Erinnerung muss 15, 30, 60 oder 120 Minuten betragen."
  )
  .nullable();

export const CalendarPreferencesSchema = z.object({
  selectedTeamIds: z.array(z.string().min(1)).default([]),
  includeTraining: z.boolean().default(true),
  includeMatch: z.boolean().default(true),
  includeTournament: z.boolean().default(true),
  includeClubEvent: z.boolean().default(true),
  includeDuties: z.boolean().default(true),
  includeBuffetNotes: z.boolean().default(true),
  blockFromMeetingTime: z.boolean().default(true),
  hideDeclinedEvents: z.boolean().default(true),
  reminderMinutes: ReminderMinutesSchema.default(null),
  emailShortNoticeChanges: z.boolean().default(true),
});
export type CalendarPreferencesDTO = z.infer<typeof CalendarPreferencesSchema>;

export const DEFAULT_CALENDAR_PREFERENCES: CalendarPreferencesDTO = {
  selectedTeamIds: [],
  includeTraining: true,
  includeMatch: true,
  includeTournament: true,
  includeClubEvent: true,
  includeDuties: true,
  includeBuffetNotes: true,
  blockFromMeetingTime: true,
  hideDeclinedEvents: true,
  reminderMinutes: null,
  emailShortNoticeChanges: true,
};

export const UpdateCalendarPreferencesSchema = z.object({
  selectedTeamIds: z.array(z.string().min(1)).max(50).optional(),
  includeTraining: z.boolean().optional(),
  includeMatch: z.boolean().optional(),
  includeTournament: z.boolean().optional(),
  includeClubEvent: z.boolean().optional(),
  includeDuties: z.boolean().optional(),
  includeBuffetNotes: z.boolean().optional(),
  blockFromMeetingTime: z.boolean().optional(),
  hideDeclinedEvents: z.boolean().optional(),
  reminderMinutes: ReminderMinutesSchema.optional(),
  emailShortNoticeChanges: z.boolean().optional(),
});
export type UpdateCalendarPreferencesInput = z.infer<
  typeof UpdateCalendarPreferencesSchema
>;

export interface CalendarSelectableTeamDTO {
  teamId: string;
  teamName: string;
  clubName: string;
  relationLabel: string; // z. B. "Spieler", "Trainer", "Kind: Leon"
}

export interface ExternalCalendarConnectionDTO {
  id: string;
  provider: ExternalCalendarProvider;
  status: ExternalCalendarConnectionStatus;
  externalAccountEmail: string | null;
  externalCalendarName: string;
  lastSyncedAt: string | null;
  lastSyncError: string | null;
  consecutiveErrors: number;
  syncedEventCount: number;
}

export interface CalendarOAuthCapabilitiesDTO {
  googleOAuthEnabled: boolean;
  microsoftOAuthEnabled: boolean;
}

export interface CalendarSubscribeUrlsDTO {
  feedUrl: string;
  webcalUrl: string;
  googleSubscribeUrl: string;
  outlookLiveSubscribeUrl: string;
  outlookOfficeSubscribeUrl: string;
}

export interface CalendarSettingsResponseDTO {
  preferences: CalendarPreferencesDTO;
  urls: CalendarSubscribeUrlsDTO;
  feedLastAccessedAt: string | null;
  feedAccessCount: number;
  feedRotatedAt: string | null;
  availableTeams: CalendarSelectableTeamDTO[];
  connections: ExternalCalendarConnectionDTO[];
  capabilities: CalendarOAuthCapabilitiesDTO;
  hasActiveCalendar: boolean;
}

export const UpdateTeamCalendarShareSchema = z.object({
  isEnabled: z.boolean().optional(),
  includeTraining: z.boolean().optional(),
  includeMatch: z.boolean().optional(),
  includeTournament: z.boolean().optional(),
  includeClubEvent: z.boolean().optional(),
  blockFromMeetingTime: z.boolean().optional(),
});
export type UpdateTeamCalendarShareInput = z.infer<
  typeof UpdateTeamCalendarShareSchema
>;

export interface TeamCalendarShareDTO {
  teamId: string;
  teamName: string;
  clubName: string;
  isEnabled: boolean;
  includeTraining: boolean;
  includeMatch: boolean;
  includeTournament: boolean;
  includeClubEvent: boolean;
  blockFromMeetingTime: boolean;
  lastAccessedAt: string | null;
  urls: CalendarSubscribeUrlsDTO | null;
}

export type CalendarEntryKind = "EVENT" | "DUTY";
export type CalendarEntryStatus = "CONFIRMED" | "TENTATIVE" | "CANCELLED";
export type CalendarEntryBusyState = "BUSY" | "FREE";

export interface CalendarEntry {
  sourceKey: string;
  uid: string;
  kind: CalendarEntryKind;
  title: string;
  description: string;
  location: string | null;
  geo: { lat: number; lng: number } | null;
  startAt: Date;
  endAt: Date;
  status: CalendarEntryStatus;
  busyState: CalendarEntryBusyState;
  categories: string[];
  deepLinkUrl: string;
  reminderMinutes: number | null;
  updatedAt: Date;
  sequence: number;
  contentHash: string;
}

export interface CalendarSyncRunResult {
  connectionId: string;
  provider: ExternalCalendarProvider;
  created: number;
  updated: number;
  deleted: number;
  unchanged: number;
  totalDesired: number;
  status: ExternalCalendarConnectionStatus;
  error: string | null;
}

export interface CalendarVenueInput {
  name: string;
  address: string | null;
  mapsUrl: string | null;
  latitude: number | null;
  longitude: number | null;
  resinPolicy: ResinPolicy;
}

export interface CalendarEventRsvpContext {
  memberId: string;
  displayName: string;
  isChild: boolean;
  status: RsvpStatus;
  isNominated: boolean;
}

export interface CalendarEventCarpoolContext {
  role: "DRIVER" | "PASSENGER";
  departureLocation: string;
  departureTime: string | null;
  forName?: string;
}

export interface CalendarEventBuffetItemContext {
  title: string;
  quantity: number;
  unit: string | null;
  brought: boolean;
}

export interface CalendarPersonalEventSource {
  id: string;
  teamId: string;
  teamName: string;
  clubName: string;
  teamUsesResin: boolean;
  type: EventType;
  title: string;
  description: string | null;
  startAt: Date;
  endAt: Date | null;
  meetingAt: Date | null;
  isCancelled: boolean;
  updatedAt: Date;
  venue: CalendarVenueInput | null;
  matchDetails: {
    opponentName: string;
    isHome: boolean;
    jerseyColor: string | null;
    jerseySetName: string | null;
    jerseySetColors: string | null;
    homeScoreFull: number | null;
    awayScoreFull: number | null;
    updatedAt: Date;
  } | null;
  rsvps: CalendarEventRsvpContext[];
  carpools: CalendarEventCarpoolContext[];
  buffetContributions: CalendarEventBuffetItemContext[];
}

export interface CalendarPersonalDutySource {
  assignmentId: string;
  dutyId: string;
  teamName: string | null;
  clubName: string;
  category: string;
  title: string;
  description: string | null;
  status: "ASSIGNED" | "SWAP_REQUESTED";
  assigneeDisplayName: string;
  isChild: boolean;
  startAt: Date;
  endAt: Date | null;
  hoursCredit: number;
  venue: CalendarVenueInput | null;
  jerseyCareInstructions: string | null;
  updatedAt: Date;
}

/**
 * Erzeugt konsistente Abo-Links (HTTPS, webcal://, Google, Outlook.com, Microsoft 365)
 * für einen persönlichen oder Team-Feed.
 */
export function buildCalendarSubscribeUrls(params: {
  appBaseUrl: string;
  path: string;
  calendarName: string;
}): CalendarSubscribeUrlsDTO {
  const cleanBase = params.appBaseUrl.replace(/\/+$/, "");
  const cleanPath = params.path.startsWith("/")
    ? params.path
    : `/${params.path}`;
  const feedUrl = `${cleanBase}${cleanPath}`;
  const webcalUrl = feedUrl.replace(/^https?:\/\//i, "webcal://");
  const encodedWebcal = encodeURIComponent(webcalUrl);
  const encodedHttps = encodeURIComponent(feedUrl);
  const encodedName = encodeURIComponent(params.calendarName);

  return {
    feedUrl,
    webcalUrl,
    googleSubscribeUrl: `https://calendar.google.com/calendar/r?cid=${encodedWebcal}`,
    outlookLiveSubscribeUrl: `https://outlook.live.com/calendar/0/addfromweb?url=${encodedHttps}&name=${encodedName}`,
    outlookOfficeSubscribeUrl: `https://outlook.office.com/calendar/0/addfromweb?url=${encodedHttps}&name=${encodedName}`,
  };
}

function formatGoogleTemplateDateUtc(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return (
    `${date.getUTCFullYear()}` +
    `${pad(date.getUTCMonth() + 1)}` +
    `${pad(date.getUTCDate())}T` +
    `${pad(date.getUTCHours())}` +
    `${pad(date.getUTCMinutes())}` +
    `${pad(date.getUTCSeconds())}Z`
  );
}

/**
 * Erzeugt einen 1-Klick-Link zum Hinzufügen eines Einzeltermins in Google Kalender.
 */
export function buildGoogleSingleEventUrl(entry: {
  title: string;
  description: string;
  location: string | null;
  startAt: Date;
  endAt: Date;
}): string {
  const dates = `${formatGoogleTemplateDateUtc(entry.startAt)}/${formatGoogleTemplateDateUtc(entry.endAt)}`;
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: entry.title,
    dates,
    details: entry.description,
    ...(entry.location ? { location: entry.location } : {}),
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

/**
 * Erzeugt einen 1-Klick-Link zum Hinzufügen eines Einzeltermins in Outlook.com.
 */
export function buildOutlookSingleEventUrl(entry: {
  title: string;
  description: string;
  location: string | null;
  startAt: Date;
  endAt: Date;
}): string {
  const params = new URLSearchParams({
    path: "/calendar/action/compose",
    rru: "addevent",
    subject: entry.title,
    startdt: entry.startAt.toISOString(),
    enddt: entry.endAt.toISOString(),
    body: entry.description,
    ...(entry.location ? { location: entry.location } : {}),
  });
  return `https://outlook.live.com/calendar/0/action/compose?${params.toString()}`;
}

export function getDefaultCalendarDomain(): string {
  return BRANDING.domain;
}
