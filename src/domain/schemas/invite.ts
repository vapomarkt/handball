import { z } from "zod";
import { InviteType, InviteTypeSchema, MemberRole, MemberRoleSchema } from "./handball";
import { optionalPhoneSchema } from "./phone";

export const CreateTeamInviteSchema = z
  .object({
    type: InviteTypeSchema,
    role: MemberRoleSchema.default("PLAYER"),
    roles: z
      .array(MemberRoleSchema)
      .min(1, "Mindestens eine Rolle erforderlich.")
      .max(8)
      .optional(),
    targetMemberId: z.string().min(1).optional().nullable(),
    maxUses: z.number().int().min(1).max(200).optional().nullable(),
    expiresInDays: z.number().int().min(1).max(90).default(14),
  })
  .superRefine((val, ctx) => {
    if (
      (val.type === "PROFILE_CLAIM" || val.type === "GUARDIAN_LINK") &&
      !val.targetMemberId
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message:
          "Für Profil-Claim- und Eltern-Einladungen muss ein konkretes Kader-Profil ausgewählt werden.",
        path: ["targetMemberId"],
      });
    }
  });
export type CreateTeamInviteInput = z.infer<typeof CreateTeamInviteSchema>;

export const ClaimInviteSchema = z.object({
  firstName: z.string().trim().min(1).max(60).optional(),
  lastName: z.string().trim().min(1).max(60).optional(),
  relationship: z.string().trim().min(2).max(40).default("Elternteil"),
  phone: optionalPhoneSchema,
  emergencyContact: z
    .string()
    .trim()
    .max(200)
    .optional()
    .nullable()
    .transform((v) => (v === "" ? null : v)),
});
export type ClaimInviteInput = z.infer<typeof ClaimInviteSchema>;

export const CreateGuardianLinkSchema = z.object({
  guardianEmail: z.string().trim().email("Gültige E-Mail-Adresse des Elternteils erforderlich."),
  childMemberId: z.string().min(1, "Jugendspieler-Profil muss ausgewählt sein."),
  relationship: z.string().trim().min(2).max(40).default("Elternteil"),
});
export type CreateGuardianLinkInput = z.infer<typeof CreateGuardianLinkSchema>;

export interface TeamInviteEntity {
  id: string;
  clubId: string;
  teamId: string;
  token: string;
  shortCode: string | null;
  type: InviteType;
  role: MemberRole;
  roles?: MemberRole[];
  targetMemberId: string | null;
  createdByUserId: string;
  maxUses: number | null;
  usedCount: number;
  expiresAt: Date;
  revokedAt: Date | null;
  createdAt: Date;
}

export interface TeamInviteDTO {
  id: string;
  clubId: string;
  teamId: string;
  token: string;
  shortCode: string | null;
  type: InviteType;
  role: MemberRole;
  roles: MemberRole[];
  targetMemberId: string | null;
  targetMemberName?: string | null;
  maxUses: number | null;
  usedCount: number;
  expiresAt: string;
  revokedAt: string | null;
  createdAt: string;
}

export interface InvitePreviewDTO {
  token: string;
  shortCode: string | null;
  type: InviteType;
  role: MemberRole;
  roles: MemberRole[];
  clubName: string;
  clubLogoUrl?: string | null;
  teamName: string;
  seasonName: string;
  targetMemberFirstName: string | null;
  isValid: boolean;
  invalidReason?: string;
}

export interface GuardianLinkDTO {
  id: string;
  guardianUserId: string;
  guardianName: string;
  guardianEmail: string;
  guardianAvatarUrl?: string | null;
  childMemberId: string;
  childFirstName: string;
  childLastName: string;
  childAvatarUrl?: string | null;
  teamId: string;
  teamName: string;
  relationship: string;
  createdAt: string;
}
