import { DomainError } from "@/domain/errors";
import { QuickProfileUpdateSchema } from "@/domain/schemas/onboarding-state";
import { buildAutoDeclineReason } from "@/domain/services/availability-helpers";
import { requireViewerContext } from "@/infrastructure/auth/session";
import { prisma } from "@/infrastructure/db/prisma";
import {
  handleApiError,
  jsonOk,
  parseJsonBody,
} from "@/infrastructure/http/api-handler";
import { services } from "@/infrastructure/services/container";

export async function PATCH(request: Request) {
  try {
    const viewer = await requireViewerContext(request.headers);
    const body = await parseJsonBody(request);
    const parsed = QuickProfileUpdateSchema.safeParse(body);
    if (!parsed.success) {
      throw DomainError.validation(
        "Ungültige Profildaten.",
        parsed.error.flatten().fieldErrors
      );
    }

    const input = parsed.data;

    // 1. User-Anzeigename aktualisieren, wenn Vor- und Nachname angegeben wurden
    if (input.firstName || input.lastName) {
      const nameParts = viewer.name.trim().split(/\s+/);
      const nextFirst = input.firstName ?? nameParts[0] ?? "";
      const nextLast =
        input.lastName ??
        (nameParts.length > 1 ? nameParts.slice(1).join(" ") : "");
      const fullName = `${nextFirst} ${nextLast}`.trim();
      if (fullName.length > 0) {
        await prisma.user.update({
          where: { id: viewer.userId },
          data: { name: fullName },
        });
      }
    }

    // 2. Eigenes TeamMember-Profil im gewählten (oder ersten) Team aktualisieren
    const targetMembership = input.teamId
      ? viewer.memberships.find((m) => m.teamId === input.teamId)
      : viewer.memberships[0];

    let updatedMember = null;
    let declinedEventCount = 0;
    if (targetMembership) {
      const memberPatch: Record<string, unknown> = {};
      if (input.firstName !== undefined) memberPatch.firstName = input.firstName;
      if (input.lastName !== undefined) memberPatch.lastName = input.lastName;
      if (input.phone !== undefined) memberPatch.phone = input.phone;
      if (input.emergencyContact !== undefined) {
        memberPatch.emergencyContact = input.emergencyContact;
      }
      if (input.primaryPosition !== undefined) {
        memberPatch.primaryPosition = input.primaryPosition;
      }
      if (input.secondaryPosition !== undefined) {
        memberPatch.secondaryPosition = input.secondaryPosition;
      }
      if (input.throwingHand !== undefined) {
        memberPatch.throwingHand = input.throwingHand;
      }
      if (input.availabilityStatus !== undefined) {
        memberPatch.availabilityStatus = input.availabilityStatus;
      }
      if (input.injuryNote !== undefined) {
        memberPatch.injuryNote = input.injuryNote;
      }
      if (input.injuryBodyArea !== undefined) {
        memberPatch.injuryBodyArea = input.injuryBodyArea;
      }
      if (input.injuryCapability !== undefined) {
        memberPatch.injuryCapability = input.injuryCapability;
      }
      if (input.medicalSportsBan !== undefined) {
        memberPatch.medicalSportsBan = input.medicalSportsBan;
      }
      if (input.unavailableUntil !== undefined) {
        memberPatch.unavailableUntil = input.unavailableUntil;
      }

      if (Object.keys(memberPatch).length > 0) {
        updatedMember = await services.roster.updateMember(
          viewer,
          targetMembership.teamId,
          targetMembership.memberId,
          memberPatch
        );

        if (
          input.declineUpcomingEvents &&
          updatedMember.canViewSensitive &&
          updatedMember.availabilityStatus !== "FIT" &&
          updatedMember.unavailableUntil
        ) {
          const reason = buildAutoDeclineReason(
            updatedMember.availabilityStatus,
            {
              injuryBodyArea: updatedMember.injuryBodyArea,
              injuryCapability: updatedMember.injuryCapability,
              medicalSportsBan: updatedMember.medicalSportsBan,
              unavailableUntil: updatedMember.unavailableUntil,
              injuryNote: updatedMember.injuryNote,
            }
          );
          const result = await services.event.declineEventsInRange(
            viewer,
            targetMembership.teamId,
            targetMembership.memberId,
            {
              untilIso: updatedMember.unavailableUntil,
              category:
                updatedMember.availabilityStatus === "INJURED"
                  ? "INJURY"
                  : "OTHER",
              reason,
            }
          );
          declinedEventCount = result.declinedEventCount;
        }
      }
    }

    // 3. Optional: verknüpftes Kind aktualisieren (Notfallkontakt, Verletzungs-/Abwesenheitsstatus)
    let updatedChild = null;
    let childDeclinedEventCount = 0;
    const hasChildPatch =
      input.childEmergencyContact !== undefined ||
      input.childAvailabilityStatus !== undefined ||
      input.childInjuryNote !== undefined ||
      input.childInjuryBodyArea !== undefined ||
      input.childInjuryCapability !== undefined ||
      input.childMedicalSportsBan !== undefined ||
      input.childUnavailableUntil !== undefined;

    if (input.childMemberId && hasChildPatch) {
      const child = await prisma.teamMember.findUnique({
        where: { id: input.childMemberId },
        select: { id: true, teamId: true },
      });
      if (!child) {
        throw DomainError.notFound("Verknüpftes Kinderprofil nicht gefunden.");
      }
      const childPatch: Record<string, unknown> = {};
      if (input.childEmergencyContact !== undefined) {
        childPatch.emergencyContact = input.childEmergencyContact;
      }
      if (input.childAvailabilityStatus !== undefined) {
        childPatch.availabilityStatus = input.childAvailabilityStatus;
      }
      if (input.childInjuryNote !== undefined) {
        childPatch.injuryNote = input.childInjuryNote;
      }
      if (input.childInjuryBodyArea !== undefined) {
        childPatch.injuryBodyArea = input.childInjuryBodyArea;
      }
      if (input.childInjuryCapability !== undefined) {
        childPatch.injuryCapability = input.childInjuryCapability;
      }
      if (input.childMedicalSportsBan !== undefined) {
        childPatch.medicalSportsBan = input.childMedicalSportsBan;
      }
      if (input.childUnavailableUntil !== undefined) {
        childPatch.unavailableUntil = input.childUnavailableUntil;
      }

      updatedChild = await services.roster.updateMember(
        viewer,
        child.teamId,
        child.id,
        childPatch
      );

      if (
        input.childDeclineUpcomingEvents &&
        updatedChild.canViewSensitive &&
        updatedChild.availabilityStatus !== "FIT" &&
        updatedChild.unavailableUntil
      ) {
        const reason = buildAutoDeclineReason(updatedChild.availabilityStatus, {
          injuryBodyArea: updatedChild.injuryBodyArea,
          injuryCapability: updatedChild.injuryCapability,
          medicalSportsBan: updatedChild.medicalSportsBan,
          unavailableUntil: updatedChild.unavailableUntil,
          injuryNote: updatedChild.injuryNote,
        });
        const result = await services.event.declineEventsInRange(
          viewer,
          child.teamId,
          child.id,
          {
            untilIso: updatedChild.unavailableUntil,
            category:
              updatedChild.availabilityStatus === "INJURED"
                ? "INJURY"
                : "OTHER",
            reason,
          }
        );
        childDeclinedEventCount = result.declinedEventCount;
      }
    }

    return jsonOk({
      member: updatedMember,
      child: updatedChild,
      declinedEventCount,
      childDeclinedEventCount,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
