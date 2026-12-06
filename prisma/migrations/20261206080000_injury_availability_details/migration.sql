-- CreateEnum
CREATE TYPE "InjuryBodyArea" AS ENUM (
  'KNEE',
  'ANKLE_FOOT',
  'SHOULDER_ARM',
  'FINGER_HAND',
  'MUSCLE',
  'BACK_HIP',
  'HEAD',
  'ILLNESS',
  'OTHER'
);

-- CreateEnum
CREATE TYPE "InjuryTrainingCapability" AS ENUM (
  'NONE',
  'LIMITED_REHAB',
  'MATCH_ONLY'
);

-- AlterTable: TeamMember (optionale DSGVO-geschützte Verletzungs- & Ausfalldetails)
ALTER TABLE "team_member"
  ADD COLUMN "injuryBodyArea" "InjuryBodyArea",
  ADD COLUMN "injuryCapability" "InjuryTrainingCapability",
  ADD COLUMN "medicalSportsBan" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "unavailableUntil" TIMESTAMP(3);
