import type { PushNotificationData } from "@throwoff/shared";
import { PgBoss } from "pg-boss";
import type { ShortNoticeEventChangePayload } from "@/domain/adapters/calendar-repositories";
import { getNuligaFederations } from "@/domain/data/federation-registry";
import { formatGermanDateTime, GERMAN_TIME_ZONE } from "@/domain/date-time";
import {
  formatVenueLocation,
  projectSingleEventCalendarEntry,
} from "@/domain/services/calendar-projection";
import { generateIcalCalendar } from "@/domain/services/ical-generator";
import { resolveCalendarAppBaseUrl } from "../calendar/calendar-provider-registry";
import {
  CALENDAR_OAUTH_RECONCILE_QUEUE,
  CALENDAR_OAUTH_SYNC_QUEUE,
  CALENDAR_SHORT_NOTICE_MAIL_QUEUE,
  type CalendarOAuthSyncJobPayload,
} from "../calendar/calendar-sync-trigger";
import { prisma } from "../db/prisma";
import { importNuligaFederationLive } from "../leagues/directory-importer";
import { getMailProvider } from "../mail/mail-provider";
import { renderShortNoticeEventChangeEmail } from "../mail/templates";
import { ExpoPushService } from "../push/expo-push-service";
import { PrismaCalendarRepository } from "../repositories/prisma-calendar-repository";
import { services } from "../services/container";

export const LEAGUE_AUTO_SYNC_QUEUE = "league-auto-sync";
export const HVNB_DIRECTORY_SYNC_QUEUE = "hvnb-directory-sync";
export const DIRECTORY_SYNC_FEDERATION_QUEUE = "directory-sync-federation";
export const PUSH_NOTIFICATIONS_QUEUE = "push-notifications";
export const RSVP_REMINDERS_QUEUE = "rsvp-reminders";

export interface DirectorySyncFederationPayload {
  federationCode: string;
  seasonName?: string;
}

export interface PushJobPayload {
  userIds: string[];
  title: string;
  body: string;
  data?: PushNotificationData;
  channelId?: string;
}

function createPrismaPushService(): ExpoPushService {
  return new ExpoPushService({
    store: {
      async findActiveTokensByUserIds(userIds: string[]) {
        const rows = await prisma.pushDevice.findMany({
          where: { userId: { in: userIds }, enabled: true },
          select: { expoPushToken: true },
        });
        return rows.map((r) => r.expoPushToken);
      },
      async disableTokens(tokens: string[]) {
        await prisma.pushDevice.updateMany({
          where: { expoPushToken: { in: tokens } },
          data: { enabled: false },
        });
      },
    },
  });
}

async function sendUpcomingRsvpReminders(pushService: ExpoPushService) {
  const now = new Date();
  const in24h = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  const in48h = new Date(now.getTime() + 48 * 60 * 60 * 1000);

  const upcomingEvents = await prisma.event.findMany({
    where: {
      isCancelled: false,
      startAt: { gte: in24h, lte: in48h },
    },
    select: {
      id: true,
      teamId: true,
      title: true,
      startAt: true,
      team: {
        select: {
          members: {
            where: { userId: { not: null } },
            select: { id: true, userId: true },
          },
        },
      },
      attendances: {
        where: { status: { not: "PENDING" } },
        select: { memberId: true },
      },
    },
  });

  let totalSent = 0;
  for (const event of upcomingEvents) {
    const respondedMemberIds = new Set(
      event.attendances.map((a) => a.memberId)
    );
    const pendingUserIds = event.team.members
      .filter((m) => m.userId && !respondedMemberIds.has(m.id))
      .map((m) => m.userId as string);

    if (pendingUserIds.length === 0) continue;

    const result = await pushService.sendToUsers({
      userIds: pendingUserIds,
      title: "Rückmeldung offen",
      body: `Bitte gib deine Rückmeldung für „${event.title}“ ab.`,
      data: {
        kind: "RSVP_REMINDER",
        url: `throwoff://termine/${event.id}`,
        teamId: event.teamId,
        eventId: event.id,
      },
    });
    totalSent += result.sent;
  }

  return { eventsChecked: upcomingEvents.length, totalSent };
}

async function processShortNoticeEventChangeMail(
  payload: ShortNoticeEventChangePayload
): Promise<{ sent: number }> {
  const calendarRepo = new PrismaCalendarRepository();
  const appBaseUrl = resolveCalendarAppBaseUrl();

  const event = await prisma.event.findFirst({
    where: { id: payload.eventId, teamId: payload.teamId },
    include: {
      team: {
        select: {
          name: true,
          members: {
            where: { userId: { not: null } },
            select: {
              id: true,
              userId: true,
              user: {
                select: {
                  id: true,
                  name: true,
                  email: true,
                  calendarSettings: {
                    select: {
                      emailShortNoticeChanges: true,
                      blockFromMeetingTime: true,
                    },
                  },
                },
              },
            },
          },
        },
      },
      venue: { select: { name: true, address: true } },
      attendances: {
        select: { memberId: true, status: true },
      },
    },
  });

  if (!event) return { sent: 0 };

  const guardians = await prisma.guardianLink.findMany({
    where: { childMember: { teamId: payload.teamId } },
    select: {
      childMemberId: true,
      guardianUser: {
        select: {
          id: true,
          name: true,
          email: true,
          calendarSettings: {
            select: {
              emailShortNoticeChanges: true,
              blockFromMeetingTime: true,
            },
          },
        },
      },
    },
  });

  const declinedMemberIds = new Set(
    event.attendances
      .filter((a) => a.status === "DECLINED")
      .map((a) => a.memberId)
  );

  const recipients = new Map<
    string,
    { email: string; name: string; blockFromMeetingTime: boolean }
  >();

  for (const m of event.team.members) {
    if (!m.user || declinedMemberIds.has(m.id)) continue;
    const enabled = m.user.calendarSettings?.emailShortNoticeChanges ?? true;
    if (!enabled) continue;
    recipients.set(m.user.id, {
      email: m.user.email,
      name: m.user.name,
      blockFromMeetingTime:
        m.user.calendarSettings?.blockFromMeetingTime ?? true,
    });
  }

  for (const g of guardians) {
    if (declinedMemberIds.has(g.childMemberId)) continue;
    const enabled =
      g.guardianUser.calendarSettings?.emailShortNoticeChanges ?? true;
    if (!enabled) continue;
    recipients.set(g.guardianUser.id, {
      email: g.guardianUser.email,
      name: g.guardianUser.name,
      blockFromMeetingTime:
        g.guardianUser.calendarSettings?.blockFromMeetingTime ?? true,
    });
  }

  if (recipients.size === 0) return { sent: 0 };

  const mailProvider = getMailProvider();
  const deepLinkUrl = `${appBaseUrl}/termine?eventId=${encodeURIComponent(event.id)}`;
  const venueLine = formatVenueLocation(
    event.venue
      ? {
          name: event.venue.name,
          address: event.venue.address,
          mapsUrl: null,
          latitude: null,
          longitude: null,
          resinPolicy: "UNKNOWN",
        }
      : null
  );

  const oldSummary =
    payload.changeKind === "RESCHEDULED" && payload.oldStartAt
      ? formatGermanDateTime(payload.oldStartAt, {
          includeWeekday: true,
          includeUhr: true,
          timeZone: GERMAN_TIME_ZONE,
        })
      : payload.changeKind === "VENUE_CHANGED" && payload.oldVenueName
        ? `Bisherige Halle: ${payload.oldVenueName}`
        : null;

  const newSummary =
    payload.changeKind === "CANCELLED"
      ? `ABGESAGT (${formatGermanDateTime(event.startAt, {
          includeWeekday: true,
          includeUhr: true,
          timeZone: GERMAN_TIME_ZONE,
        })})`
      : formatGermanDateTime(event.startAt, {
          includeWeekday: true,
          includeUhr: true,
          timeZone: GERMAN_TIME_ZONE,
        });

  let sent = 0;
  for (const [userId, recipient] of recipients.entries()) {
    try {
      const eventSource = await calendarRepo.loadSingleEventForUser(
        userId,
        payload.teamId,
        payload.eventId
      );
      const icsAttachment = eventSource
        ? generateIcalCalendar(
            {
              calendarName: `ThrowOff – ${event.team.name}`,
              method: payload.changeKind === "CANCELLED" ? "CANCEL" : "PUBLISH",
            },
            [
              projectSingleEventCalendarEntry({
                event: eventSource,
                blockFromMeetingTime: recipient.blockFromMeetingTime,
                appBaseUrl,
              }),
            ]
          )
        : null;

      const rendered = renderShortNoticeEventChangeEmail({
        recipientName: recipient.name,
        teamName: event.team.name,
        eventTitle: event.title,
        changeKind: payload.changeKind,
        oldSummary,
        newSummary,
        venueLine,
        deepLinkUrl,
      });

      await mailProvider.send({
        to: recipient.email,
        subject: rendered.subject,
        text: rendered.text,
        html: rendered.html,
        ...(icsAttachment
          ? {
              attachments: [
                {
                  filename: "termin-update.ics",
                  content: icsAttachment,
                  contentType: "text/calendar; charset=utf-8; method=PUBLISH",
                },
              ],
            }
          : {}),
      });
      sent += 1;
    } catch (err) {
      console.warn(
        `[pg-boss] Kurzfrist-Mail an ${recipient.email} fehlgeschlagen:`,
        err instanceof Error ? err.message : err
      );
    }
  }

  return { sent };
}

export async function startPgBossWorker(): Promise<PgBoss> {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL ist für pg-boss nicht gesetzt.");
  }

  const boss = new PgBoss(connectionString);
  boss.on("error", (err) => {
    console.error("[pg-boss error]", err);
  });

  await boss.start();
  await boss.createQueue(LEAGUE_AUTO_SYNC_QUEUE);

  // Stündlicher Auto-Sync aller aktiven Liga-iCal-Quellen (kein Redis nötig)
  await boss.schedule(LEAGUE_AUTO_SYNC_QUEUE, "0 * * * *", {}, {
    tz: "Europe/Berlin",
  });

  await boss.work(LEAGUE_AUTO_SYNC_QUEUE, async () => {
    const result = await services.leagueSync.syncAllEnabledIcalSources();
    console.log(
      `[pg-boss] Liga-Auto-Sync abgeschlossen: ${result.sourcesProcessed} Quellen geprüft, ${result.errors.length} Fehler.`
    );
  });

  await boss.createQueue(DIRECTORY_SYNC_FEDERATION_QUEUE);
  await boss.work<DirectorySyncFederationPayload>(
    DIRECTORY_SYNC_FEDERATION_QUEUE,
    async (jobs) => {
      for (const job of jobs) {
        const fedCode = job.data?.federationCode;
        if (!fedCode) continue;

        let seasonName = job.data?.seasonName;
        if (!seasonName) {
          const defaultSeason = await prisma.seasonCatalog.findFirst({
            where: { isActive: true },
            orderBy: [{ isDefault: "desc" }, { sortOrder: "asc" }],
            select: { name: true },
          });
          seasonName = defaultSeason?.name ?? "2026/27";
        }

        const result = await importNuligaFederationLive(prisma, fedCode, {
          seasonName,
          delayMs: 150,
        });
        console.log(
          `[pg-boss] Verzeichnis ${result.countryCode}/${result.federationCode} (${result.status}): ` +
            `${result.groups} Staffeln, ${result.teams} Mannschaften, ${result.failures.length} Fehler.`
        );

        // Automatischer Phasenübergang & Erst-Verknüpfung für alle Teams dieses Verbands
        if (!result.safetyGuardTriggered) {
          try {
            const reconcile =
              await services.competitionTransition.reconcileFederationSeason(
                result.federationCode,
                result.seasonName
              );
            if (
              reconcile.autoLinkedCount > 0 ||
              reconcile.pendingReviewCount > 0 ||
              reconcile.promotedCount > 0
            ) {
              console.log(
                `[pg-boss] Auto-Wettbewerbsabgleich ${result.federationCode} (${result.seasonName}): ` +
                  `${reconcile.teamsChecked} Teams geprüft, ${reconcile.autoLinkedCount} auto-verknüpft, ` +
                  `${reconcile.promotedCount} umgestellt, ${reconcile.pendingReviewCount} zur Prüfung, ` +
                  `${reconcile.notificationsSent} Staff-Pushes gesendet.`
              );
            }
          } catch (err) {
            console.warn(
              `[pg-boss] Auto-Wettbewerbsabgleich ${result.federationCode} fehlgeschlagen:`,
              err instanceof Error ? err.message : err
            );
          }
        }
      }
    }
  );

  await boss.createQueue(HVNB_DIRECTORY_SYNC_QUEUE);
  // Nächtlicher Orchestrator für alle aktiven nuLiga-Verbände (zeitlich gestaffelt ab 02:30 Uhr)
  await boss.schedule(HVNB_DIRECTORY_SYNC_QUEUE, "30 2 * * *", {}, {
    tz: "Europe/Berlin",
  });
  await boss.work(HVNB_DIRECTORY_SYNC_QUEUE, async () => {
    const federations = getNuligaFederations();
    const activeSeasons = await prisma.seasonCatalog.findMany({
      where: { isActive: true },
      orderBy: [{ isDefault: "desc" }, { sortOrder: "asc" }],
      select: { name: true },
    });
    const seasonNames =
      activeSeasons.length > 0
        ? activeSeasons.map((s) => s.name)
        : ["2026/27"];

    let jobIndex = 0;
    for (const seasonName of seasonNames) {
      for (const fed of federations) {
        await boss.send(
          DIRECTORY_SYNC_FEDERATION_QUEUE,
          { federationCode: fed.federationCode, seasonName },
          {
            startAfter: jobIndex * 10 * 60, // 10 Minuten Versatz pro Job
            singletonKey: `dir-sync-${fed.federationCode}-${seasonName}`,
          }
        );
        jobIndex += 1;
      }
    }
    console.log(
      `[pg-boss] Nächtlicher Verzeichnis-Sync für ${federations.length} nuLiga-Verbände × ${seasonNames.length} Saison(s) eingereiht.`
    );
  });

  const pushService = createPrismaPushService();

  await boss.createQueue(PUSH_NOTIFICATIONS_QUEUE);
  await boss.work<PushJobPayload>(PUSH_NOTIFICATIONS_QUEUE, async (jobs) => {
    for (const job of jobs) {
      if (!job.data) continue;
      const result = await pushService.sendToUsers(job.data);
      console.log(
        `[pg-boss] Push-Job ${job.id}: ${result.sent}/${result.attempted} zugestellt, ${result.invalidTokens.length} ungültige Tokens deaktiviert.`
      );
    }
  });

  await boss.createQueue(RSVP_REMINDERS_QUEUE);
  // Tägliche RSVP-Erinnerung um 18:00 Uhr für Termine in 24–48 Stunden
  await boss.schedule(RSVP_REMINDERS_QUEUE, "0 18 * * *", {}, {
    tz: "Europe/Berlin",
  });
  await boss.work(RSVP_REMINDERS_QUEUE, async () => {
    const result = await sendUpcomingRsvpReminders(pushService);
    console.log(
      `[pg-boss] RSVP-Erinnerungen: ${result.eventsChecked} Termine geprüft, ${result.totalSent} Pushes gesendet.`
    );
  });

  // === Kalender-Echtzeit-Sync (Google Calendar & Microsoft Graph) ===
  await boss.createQueue(CALENDAR_OAUTH_SYNC_QUEUE);
  await boss.work<CalendarOAuthSyncJobPayload>(
    CALENDAR_OAUTH_SYNC_QUEUE,
    async (jobs) => {
      const appBaseUrl = resolveCalendarAppBaseUrl();
      for (const job of jobs) {
        const connectionId = job.data?.connectionId;
        if (!connectionId) continue;
        const result = await services.calendarSync.syncConnection(
          connectionId,
          appBaseUrl
        );
        console.log(
          `[pg-boss] Kalender-Sync (${result.provider}) ${connectionId}: ` +
            `+${result.created} / ~${result.updated} / -${result.deleted} / =${result.unchanged} (${result.status})`
        );
      }
    }
  );

  // Periodischer Reconcile alle 6 Stunden + Cleanup abgelaufener OAuth-States
  const calendarRepo = new PrismaCalendarRepository();
  await boss.createQueue(CALENDAR_OAUTH_RECONCILE_QUEUE);
  await boss.schedule(CALENDAR_OAUTH_RECONCILE_QUEUE, "15 */6 * * *", {}, {
    tz: "Europe/Berlin",
  });
  await boss.work(CALENDAR_OAUTH_RECONCILE_QUEUE, async () => {
    const [connectionIds, deletedStates] = await Promise.all([
      calendarRepo.listAllActiveConnectionIds(),
      calendarRepo.deleteExpiredOAuthStates(new Date()),
    ]);
    for (const connectionId of connectionIds) {
      await boss.send(
        CALENDAR_OAUTH_SYNC_QUEUE,
        { connectionId } satisfies CalendarOAuthSyncJobPayload,
        {
          singletonKey: `cal-sync-${connectionId}`,
          retryLimit: 2,
          retryDelay: 60,
        }
      );
    }
    console.log(
      `[pg-boss] Kalender-Reconcile: ${connectionIds.length} Verbindungen eingereiht, ${deletedStates} abgelaufene OAuth-States bereinigt.`
    );
  });

  // Kurzfristige Änderungs-Mails (< 24h) mit .ics-Anhang
  await boss.createQueue(CALENDAR_SHORT_NOTICE_MAIL_QUEUE);
  await boss.work<ShortNoticeEventChangePayload>(
    CALENDAR_SHORT_NOTICE_MAIL_QUEUE,
    async (jobs) => {
      for (const job of jobs) {
        if (!job.data) continue;
        const result = await processShortNoticeEventChangeMail(job.data);
        console.log(
          `[pg-boss] Kurzfrist-Änderungsmail (${job.data.changeKind}) für Event ${job.data.eventId}: ${result.sent} E-Mails versendet.`
        );
      }
    }
  );

  return boss;
}
