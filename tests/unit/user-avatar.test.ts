import { describe, expect, it } from "vitest";
import type {
  UserAvatarRecord,
  UserAvatarRepository,
  UserProfileRecord,
} from "@/domain/adapters/repositories";
import {
  buildUserAvatarUrl,
  getAvatarToneIndex,
  getUserInitials,
  MAX_USER_AVATAR_BYTES,
  resolveAvatarImageUrl,
  validateUserAvatarBinary,
} from "@/domain/avatar";
import { DomainError } from "@/domain/errors";
import {
  projectEventAttendanceDTO,
  projectTeamMemberDTO,
} from "@/domain/policies/gdpr";
import type { ViewerContext } from "@/domain/policies/rbac";
import type { EventAttendanceEntity } from "@/domain/schemas/event";
import type { TeamMemberEntity } from "@/domain/schemas/member";
import { UserAvatarService } from "@/domain/services/user-avatar-service";

function makePngBytes(size = 64): Uint8Array {
  const bytes = new Uint8Array(size);
  // PNG signature: 89 50 4E 47 0D 0A 1A 0A
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
  return bytes;
}

function makeJpegBytes(size = 64): Uint8Array {
  const bytes = new Uint8Array(size);
  bytes.set([0xff, 0xd8, 0xff, 0xe0], 0);
  return bytes;
}

function makeWebpBytes(size = 64): Uint8Array {
  const bytes = new Uint8Array(size);
  // RIFF....WEBP
  bytes.set([0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50], 0);
  return bytes;
}

function makeGifBytes(size = 64): Uint8Array {
  const bytes = new Uint8Array(size);
  // GIF89a
  bytes.set([0x47, 0x49, 0x46, 0x38, 0x39, 0x61], 0);
  return bytes;
}

function createViewer(overrides: Partial<ViewerContext> = {}): ViewerContext {
  return {
    userId: "user-1",
    email: "max@example.com",
    name: "Max Mustermann",
    image: null,
    memberships: [
      {
        memberId: "mem-1",
        clubId: "club-1",
        teamId: "team-1",
        role: "PLAYER",
        roles: ["PLAYER"],
      },
    ],
    linkedChildMemberIds: [],
    linkedChildTeamIds: [],
    ...overrides,
  };
}

class InMemoryUserAvatarRepository implements UserAvatarRepository {
  private readonly profiles = new Map<string, UserProfileRecord>();
  private readonly binaries = new Map<string, UserAvatarRecord>();
  private readonly clubMembership = new Map<string, Set<string>>();

  seedUser(profile: UserProfileRecord, clubIds: string[] = []) {
    this.profiles.set(profile.id, profile);
    this.clubMembership.set(profile.id, new Set(clubIds));
  }

  async findAvatarByUserId(userId: string): Promise<UserAvatarRecord | null> {
    return this.binaries.get(userId) ?? null;
  }

  async updateAvatar(
    userId: string,
    payload: { data: Uint8Array; mimeType: string; imageUrl: string } | null
  ): Promise<UserProfileRecord | null> {
    const existing = this.profiles.get(userId);
    if (!existing) return null;

    if (payload === null) {
      this.binaries.delete(userId);
      const updated = { ...existing, image: null };
      this.profiles.set(userId, updated);
      return updated;
    }

    this.binaries.set(userId, {
      data: payload.data,
      mimeType: payload.mimeType,
      updatedAt: new Date(),
    });
    const updated = { ...existing, image: payload.imageUrl };
    this.profiles.set(userId, updated);
    return updated;
  }

  async sharesClubWithUser(
    viewerUserId: string,
    targetUserId: string
  ): Promise<boolean> {
    if (viewerUserId === targetUserId) return true;
    const viewerClubs = this.clubMembership.get(viewerUserId);
    const targetClubs = this.clubMembership.get(targetUserId);
    if (!viewerClubs || !targetClubs) return false;
    for (const clubId of viewerClubs) {
      if (targetClubs.has(clubId)) return true;
    }
    return false;
  }
}

describe("Avatar-Helfer (Initialen, Farben, URLs, Validierung)", () => {
  it("erzeugt korrekte 2-Buchstaben-Kürzel inkl. deutscher Umlaute und Fallbacks", () => {
    expect(getUserInitials({ firstName: "Max", lastName: "Mustermann" })).toBe("MM");
    expect(getUserInitials({ firstName: "Ömer", lastName: "Ünal" })).toBe("ÖÜ");
    expect(getUserInitials({ name: "Anna Lena Schmidt" })).toBe("AS");
    expect(getUserInitials("Lukas")).toBe("LU");
    expect(getUserInitials({ firstName: "  ", lastName: "", email: "torwart@tsv.de" })).toBe("TO");
    expect(getUserInitials({ name: "   ", email: "" })).toBe("?");
    expect(getUserInitials(null)).toBe("?");
  });

  it("ermittelt deterministische Paletten-Indizes innerhalb der Grenzen", () => {
    const a = getAvatarToneIndex("Max Mustermann", 6);
    const b = getAvatarToneIndex("max mustermann", 6);
    expect(a).toBe(b);
    expect(a).toBeGreaterThanOrEqual(0);
    expect(a).toBeLessThan(6);
    expect(getAvatarToneIndex("", 6)).toBe(0);
    expect(getAvatarToneIndex("Test", 1)).toBe(0);
  });

  it("baut versionierte Avatar-URLs und löst relative vs. absolute Pfade auf", () => {
    expect(buildUserAvatarUrl("usr_123", 1700000000000)).toBe(
      "/api/v1/users/usr_123/avatar?v=1700000000000"
    );
    expect(
      resolveAvatarImageUrl("/api/v1/users/u1/avatar?v=1", "https://throwoff.app/")
    ).toBe("https://throwoff.app/api/v1/users/u1/avatar?v=1");
    expect(resolveAvatarImageUrl("/api/v1/users/u1/avatar?v=1")).toBe(
      "/api/v1/users/u1/avatar?v=1"
    );
    expect(
      resolveAvatarImageUrl("https://cdn.example.com/pic.png", "https://throwoff.app")
    ).toBe("https://cdn.example.com/pic.png");
    expect(resolveAvatarImageUrl("javascript:alert(1)")).toBeNull();
    expect(resolveAvatarImageUrl("   ")).toBeNull();
  });

  it("validiert unterstützte Bildformate (PNG, JPEG, WebP, GIF) und blockiert ungültige Uploads", () => {
    expect(validateUserAvatarBinary(makePngBytes()).mimeType).toBe("image/png");
    expect(validateUserAvatarBinary(makeJpegBytes()).mimeType).toBe("image/jpeg");
    expect(validateUserAvatarBinary(makeWebpBytes()).mimeType).toBe("image/webp");
    expect(validateUserAvatarBinary(makeGifBytes()).mimeType).toBe("image/gif");

    // Zu klein / leer
    expect(() => validateUserAvatarBinary(new Uint8Array(10))).toThrowError(
      DomainError
    );

    // Zu groß (> 2 MB)
    expect(() =>
      validateUserAvatarBinary(makePngBytes(MAX_USER_AVATAR_BYTES + 1))
    ).toThrowError(DomainError);

    // SVG / HTML wird wegen XSS-Risiko abgewiesen
    const svg = new TextEncoder().encode(
      '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'
    );
    expect(() => validateUserAvatarBinary(svg)).toThrowError(DomainError);
  });
});

describe("UserAvatarService (Upload, Löschen, DSGVO-Zugriffsschutz)", () => {
  it("speichert ein eigenes Profilbild, aktualisiert User.image und entfernt es wieder", async () => {
    const repo = new InMemoryUserAvatarRepository();
    repo.seedUser(
      { id: "user-1", email: "max@example.com", name: "Max Mustermann", image: null },
      ["club-1"]
    );
    const service = new UserAvatarService(repo);
    const viewer = createViewer();

    const uploaded = await service.uploadOwnAvatar(viewer, makePngBytes(128));
    expect(uploaded.image).toMatch(/^\/api\/v1\/users\/user-1\/avatar\?v=\d+$/);

    const binary = await service.getUserAvatarBinary(viewer, "user-1");
    expect(binary).not.toBeNull();
    expect(binary?.mimeType).toBe("image/png");
    expect(binary?.data.length).toBe(128);

    const removed = await service.removeOwnAvatar(viewer);
    expect(removed.image).toBeNull();
    expect(await service.getUserAvatarBinary(viewer, "user-1")).toBeNull();
  });

  it("erlaubt Abruf für Vereinsmitglieder desselben Vereins und blockiert vereinsfremde Nutzer", async () => {
    const repo = new InMemoryUserAvatarRepository();
    repo.seedUser(
      { id: "user-1", email: "max@example.com", name: "Max", image: null },
      ["club-1"]
    );
    repo.seedUser(
      { id: "user-2", email: "teammate@example.com", name: "Tom", image: null },
      ["club-1"]
    );
    repo.seedUser(
      { id: "user-3", email: "outsider@other.de", name: "Otto", image: null },
      ["club-2"]
    );

    const service = new UserAvatarService(repo);
    await service.uploadOwnAvatar(createViewer({ userId: "user-1" }), makeJpegBytes(96));

    // Gleicher Verein -> erlaubt
    const sameClub = await service.getUserAvatarBinary(
      createViewer({ userId: "user-2" }),
      "user-1"
    );
    expect(sameClub?.mimeType).toBe("image/jpeg");

    // Fremder Verein -> 403 FORBIDDEN
    await expect(
      service.getUserAvatarBinary(createViewer({ userId: "user-3" }), "user-1")
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
      httpStatus: 403,
    });
  });
});

describe("DSGVO-DTO-Projektion mit Profilbildern", () => {
  it("liefert avatarUrl/memberAvatarUrl für Mitspieler, ohne sensible Felder preiszugeben", () => {
    const viewer = createViewer({ userId: "viewer-player" });

    const teammate: TeamMemberEntity = {
      id: "mem-2",
      clubId: "club-1",
      teamId: "team-1",
      userId: "user-2",
      avatarUrl: "/api/v1/users/user-2/avatar?v=123",
      role: "PLAYER",
      roles: ["PLAYER"],
      firstName: "Lukas",
      lastName: "Meyer",
      jerseyNumber: 9,
      primaryPosition: "RL",
      secondaryPosition: null,
      throwingHand: "RIGHT",
      availabilityStatus: "FIT",
      teamRoles: [],
      isMinor: false,
      passNumber: "PASS-SECRET",
      injuryNote: "Knie",
      emergencyContact: "0171-999999",
      email: "lukas@example.com",
      phone: "0171-111111",
      createdAt: new Date("2026-11-01T10:00:00.000Z"),
      updatedAt: new Date("2026-11-01T10:00:00.000Z"),
    };

    const projectedMember = projectTeamMemberDTO(viewer, teammate);
    expect(projectedMember.canViewSensitive).toBe(false);
    expect(projectedMember.avatarUrl).toBe("/api/v1/users/user-2/avatar?v=123");
    expect("emergencyContact" in projectedMember).toBe(false);
    expect("passNumber" in projectedMember).toBe(false);

    const attendance: EventAttendanceEntity = {
      id: "att-1",
      eventId: "ev-1",
      memberId: "mem-2",
      clubId: "club-1",
      teamId: "team-1",
      memberUserId: "user-2",
      memberFirstName: "Lukas",
      memberLastName: "Meyer",
      memberJerseyNumber: 9,
      memberPrimaryPosition: "RL",
      memberAvatarUrl: "/api/v1/users/user-2/avatar?v=123",
      status: "DECLINED",
      declineReasonCategory: "INJURY",
      declineReason: "Knieverletzung",
      respondedAt: new Date("2026-11-28T10:00:00.000Z"),
    };

    const projectedAttendance = projectEventAttendanceDTO(viewer, attendance);
    expect(projectedAttendance.canViewSensitive).toBe(false);
    expect(projectedAttendance.memberAvatarUrl).toBe(
      "/api/v1/users/user-2/avatar?v=123"
    );
    expect("declineReason" in projectedAttendance).toBe(false);
  });
});
