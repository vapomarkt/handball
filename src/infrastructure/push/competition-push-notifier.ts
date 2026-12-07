import type {
  CompetitionNotificationPort,
  CompetitionTransitionNotificationPayload,
} from "@/domain/adapters/competition-repository";
import { prisma } from "../db/prisma";
import { ExpoPushService } from "./expo-push-service";

/**
 * Sendet Push-Benachrichtigungen bei automatischen Staffel-Übergängen
 * oder zu prüfenden Vorschlägen gezielt an Trainer & Vereins-Admins.
 */
export class ExpoCompetitionNotificationAdapter
  implements CompetitionNotificationPort
{
  private readonly pushService: ExpoPushService;

  constructor() {
    this.pushService = new ExpoPushService({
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

  async notifyStaffTransition(
    payload: CompetitionTransitionNotificationPayload
  ): Promise<void> {
    if (payload.userIds.length === 0) return;

    await this.pushService.sendToUsers({
      userIds: payload.userIds,
      title: payload.title,
      body: payload.body,
      channelId: "default",
      data: {
        kind: "COMPETITION_UPDATED",
        url: payload.url,
        teamId: payload.teamId,
        competitionLinkId: payload.competitionLinkId,
      },
    });
  }
}
