import type {
  UserAvatarRecord,
  UserAvatarRepository,
  UserProfileRecord,
} from "../adapters/repositories";
import { buildUserAvatarUrl, validateUserAvatarBinary } from "../avatar";
import { DomainError } from "../errors";
import type { ViewerContext } from "../policies/rbac";

export class UserAvatarService {
  constructor(private readonly avatars: UserAvatarRepository) {}

  async uploadOwnAvatar(
    viewer: ViewerContext,
    rawBytes: Uint8Array
  ): Promise<UserProfileRecord> {
    const validated = validateUserAvatarBinary(rawBytes);
    const updated = await this.avatars.updateAvatar(viewer.userId, {
      data: validated.data,
      mimeType: validated.mimeType,
      imageUrl: buildUserAvatarUrl(viewer.userId),
    });
    if (!updated) {
      throw DomainError.notFound("Benutzerkonto nicht gefunden.");
    }
    return updated;
  }

  async removeOwnAvatar(viewer: ViewerContext): Promise<UserProfileRecord> {
    const updated = await this.avatars.updateAvatar(viewer.userId, null);
    if (!updated) {
      throw DomainError.notFound("Benutzerkonto nicht gefunden.");
    }
    return updated;
  }

  /**
   * Liefert das Profilbild eines Nutzers DSGVO-sicher aus:
   * Nur für den Nutzer selbst oder andere angemeldete Mitglieder desselben Vereins.
   */
  async getUserAvatarBinary(
    viewer: ViewerContext,
    targetUserId: string
  ): Promise<UserAvatarRecord | null> {
    if (!targetUserId.trim()) {
      return null;
    }
    if (viewer.userId !== targetUserId) {
      const allowed = await this.avatars.sharesClubWithUser(
        viewer.userId,
        targetUserId
      );
      if (!allowed) {
        throw DomainError.forbidden("Kein Zugriff auf dieses Profilbild.");
      }
    }
    return this.avatars.findAvatarByUserId(targetUserId);
  }
}
