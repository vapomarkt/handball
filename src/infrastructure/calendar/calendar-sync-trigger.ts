import { PgBoss } from "pg-boss";
import {
  CalendarRepository,
  CalendarSyncTriggerPort,
  ShortNoticeEventChangePayload,
} from "@/domain/adapters/calendar-repositories";

export const CALENDAR_OAUTH_SYNC_QUEUE = "calendar-oauth-sync";
export const CALENDAR_OAUTH_RECONCILE_QUEUE = "calendar-oauth-reconcile";
export const CALENDAR_SHORT_NOTICE_MAIL_QUEUE = "calendar-short-notice-mail";

export interface CalendarOAuthSyncJobPayload {
  connectionId: string;
}

const globalForCalendarBoss = globalThis as unknown as {
  __throwoffCalendarBossPromise?: Promise<PgBoss | null>;
};

async function getPgBossSender(): Promise<PgBoss | null> {
  const connectionString = process.env.DATABASE_URL?.trim();
  if (!connectionString || process.env.NODE_ENV === "test") {
    return null;
  }

  if (!globalForCalendarBoss.__throwoffCalendarBossPromise) {
    globalForCalendarBoss.__throwoffCalendarBossPromise = (async () => {
      try {
        const boss = new PgBoss(connectionString);
        boss.on("error", (err) => {
          console.error("[pg-boss calendar sender error]", err);
        });
        await boss.start();
        await boss.createQueue(CALENDAR_OAUTH_SYNC_QUEUE);
        await boss.createQueue(CALENDAR_SHORT_NOTICE_MAIL_QUEUE);
        return boss;
      } catch (err) {
        console.warn(
          "[calendar-sync-trigger] pg-boss Sender konnte nicht initialisiert werden:",
          err instanceof Error ? err.message : err
        );
        globalForCalendarBoss.__throwoffCalendarBossPromise = undefined;
        return null;
      }
    })();
  }

  return globalForCalendarBoss.__throwoffCalendarBossPromise;
}

export class PgBossCalendarSyncTrigger implements CalendarSyncTriggerPort {
  constructor(private readonly calendarRepo: CalendarRepository) {}

  private async enqueueConnections(connectionIds: string[]): Promise<void> {
    if (connectionIds.length === 0) return;
    const boss = await getPgBossSender();
    if (!boss) return;

    await Promise.all(
      connectionIds.map((connectionId) =>
        boss
          .send(
            CALENDAR_OAUTH_SYNC_QUEUE,
            { connectionId } satisfies CalendarOAuthSyncJobPayload,
            {
              singletonKey: `cal-sync-${connectionId}`,
              startAfter: 3, // 3 Sekunden Debounce für Bulk-/Serien-Operationen
              retryLimit: 3,
              retryDelay: 30,
              retryBackoff: true,
            }
          )
          .catch((err) => {
            console.warn(
              `[calendar-sync-trigger] Enqueue für Connection ${connectionId} fehlgeschlagen:`,
              err instanceof Error ? err.message : err
            );
          })
      )
    );
  }

  async notifyTeamChanged(teamId: string): Promise<void> {
    try {
      const connectionIds =
        await this.calendarRepo.listActiveConnectionIdsForTeam(teamId);
      await this.enqueueConnections(connectionIds);
    } catch (err) {
      console.warn(
        "[calendar-sync-trigger] notifyTeamChanged fehlgeschlagen:",
        err instanceof Error ? err.message : err
      );
    }
  }

  async notifyUsersChanged(userIds: string[]): Promise<void> {
    try {
      const connectionIds =
        await this.calendarRepo.listActiveConnectionIdsForUsers(userIds);
      await this.enqueueConnections(connectionIds);
    } catch (err) {
      console.warn(
        "[calendar-sync-trigger] notifyUsersChanged fehlgeschlagen:",
        err instanceof Error ? err.message : err
      );
    }
  }

  async notifyShortNoticeEventChange(
    payload: ShortNoticeEventChangePayload
  ): Promise<void> {
    try {
      const boss = await getPgBossSender();
      if (!boss) return;

      const fingerprint = `${payload.changeKind}-${payload.newStartAt ?? ""}-${payload.newVenueName ?? ""}`;
      await boss.send(CALENDAR_SHORT_NOTICE_MAIL_QUEUE, payload, {
        singletonKey: `short-notice-${payload.eventId}-${fingerprint}`.slice(
          0,
          120
        ),
        retryLimit: 2,
        retryDelay: 60,
      });
    } catch (err) {
      console.warn(
        "[calendar-sync-trigger] notifyShortNoticeEventChange fehlgeschlagen:",
        err instanceof Error ? err.message : err
      );
    }
  }
}
