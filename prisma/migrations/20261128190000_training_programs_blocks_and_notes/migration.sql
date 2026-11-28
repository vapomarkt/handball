-- CreateEnum
CREATE TYPE "HallSpace" AS ENUM ('THIRD_COURT', 'HALF_COURT', 'FULL_COURT', 'OUTDOOR_GYM');

-- CreateEnum
CREATE TYPE "TrainingIntensity" AS ENUM ('LOW', 'MEDIUM', 'HIGH');

-- CreateEnum
CREATE TYPE "TrainingScope" AS ENUM ('TEAM', 'CLUB');

-- CreateEnum
CREATE TYPE "TrainingSessionStatus" AS ENUM ('DRAFT', 'PLANNED', 'COMPLETED');

-- CreateEnum
CREATE TYPE "TrainingNoteCategory" AS ENUM ('GENERAL', 'SITUATION', 'SPORTING', 'NEXT_TIME', 'HEALTH_LOAD');

-- AlterTable: drill (Erweiterung für Hobby-Trainer-Praxis)
ALTER TABLE "drill"
    ADD COLUMN "updatedByUserId" TEXT,
    ADD COLUMN "coachingPoints" TEXT,
    ADD COLUMN "variations" TEXT,
    ADD COLUMN "minPlayers" INTEGER,
    ADD COLUMN "maxPlayers" INTEGER,
    ADD COLUMN "hallSpace" "HallSpace",
    ADD COLUMN "intensity" "TrainingIntensity" NOT NULL DEFAULT 'MEDIUM',
    ADD COLUMN "referenceUrl" TEXT;

-- Cleanup orphaned tacticPlayId references before adding FK
UPDATE "drill" d
SET "tacticPlayId" = NULL
WHERE d."tacticPlayId" IS NOT NULL
  AND NOT EXISTS (
      SELECT 1 FROM "tactic_play" tp WHERE tp."id" = d."tacticPlayId"
  );

-- CreateTable: training_block (Ebene 2: Wiederverwendbare Übungsblöcke)
CREATE TABLE "training_block" (
    "id" TEXT NOT NULL,
    "clubId" TEXT NOT NULL,
    "teamId" TEXT,
    "createdByUserId" TEXT NOT NULL,
    "updatedByUserId" TEXT,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "phase" "TrainingPhaseType" NOT NULL DEFAULT 'TECHNIQUE',
    "tags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "items" JSONB NOT NULL DEFAULT '[]',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "training_block_pkey" PRIMARY KEY ("id")
);

-- AlterTable: training_plan (Ebene 3: Vorlagen & konkrete Einheiten am Termin)
ALTER TABLE "training_plan"
    ADD COLUMN "sourceTemplateId" TEXT,
    ADD COLUMN "isTemplate" BOOLEAN NOT NULL DEFAULT true,
    ADD COLUMN "scope" "TrainingScope" NOT NULL DEFAULT 'TEAM',
    ADD COLUMN "status" "TrainingSessionStatus" NOT NULL DEFAULT 'PLANNED',
    ADD COLUMN "updatedByUserId" TEXT,
    ADD COLUMN "updatedByName" TEXT,
    ADD COLUMN "tags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    ADD COLUMN "intensity" "TrainingIntensity" NOT NULL DEFAULT 'MEDIUM',
    ADD COLUMN "hallSpace" "HallSpace",
    ADD COLUMN "blocks" JSONB NOT NULL DEFAULT '[]',
    ADD COLUMN "sharedAt" TIMESTAMP(3),
    ADD COLUMN "teamNotice" TEXT,
    ADD COLUMN "coachPrepNotes" TEXT,
    ADD COLUMN "completedAt" TIMESTAMP(3),
    ADD COLUMN "sessionRating" INTEGER;

-- Backfill: Deduplicate hypothetical duplicate eventId links safely (keep newest)
WITH ranked AS (
    SELECT
        "id",
        ROW_NUMBER() OVER (PARTITION BY "eventId" ORDER BY "updatedAt" DESC, "createdAt" DESC) AS rn
    FROM "training_plan"
    WHERE "eventId" IS NOT NULL
)
UPDATE "training_plan" tp
SET "eventId" = NULL
FROM ranked r
WHERE tp."id" = r."id"
  AND r.rn > 1;

-- Backfill: Mark event-linked plans as concrete sessions and preserve sharedAt
UPDATE "training_plan"
SET "isTemplate" = ("eventId" IS NULL),
    "sharedAt" = CASE WHEN "isSharedWithTeam" = true THEN "updatedAt" ELSE NULL END;

-- CreateTable: training_session_note (Nachbereitungs-Tagebuch & Besondere Situationen)
CREATE TABLE "training_session_note" (
    "id" TEXT NOT NULL,
    "clubId" TEXT NOT NULL,
    "teamId" TEXT NOT NULL,
    "trainingPlanId" TEXT NOT NULL,
    "authorUserId" TEXT NOT NULL,
    "authorName" TEXT NOT NULL,
    "category" "TrainingNoteCategory" NOT NULL DEFAULT 'GENERAL',
    "content" TEXT NOT NULL,
    "isResolved" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "training_session_note_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "drill_tacticPlayId_idx" ON "drill"("tacticPlayId");

-- CreateIndex
CREATE INDEX "training_block_clubId_idx" ON "training_block"("clubId");

-- CreateIndex
CREATE INDEX "training_block_teamId_idx" ON "training_block"("teamId");

-- CreateIndex
CREATE UNIQUE INDEX "training_plan_eventId_key" ON "training_plan"("eventId");

-- CreateIndex
CREATE INDEX "training_plan_clubId_isTemplate_scope_idx" ON "training_plan"("clubId", "isTemplate", "scope");

-- CreateIndex
CREATE INDEX "training_plan_teamId_isTemplate_idx" ON "training_plan"("teamId", "isTemplate");

-- CreateIndex
CREATE INDEX "training_plan_teamId_updatedAt_idx" ON "training_plan"("teamId", "updatedAt");

-- CreateIndex
CREATE INDEX "training_session_note_trainingPlanId_createdAt_idx" ON "training_session_note"("trainingPlanId", "createdAt");

-- CreateIndex
CREATE INDEX "training_session_note_teamId_category_isResolved_idx" ON "training_session_note"("teamId", "category", "isResolved");

-- AddForeignKey
ALTER TABLE "drill" ADD CONSTRAINT "drill_tacticPlayId_fkey" FOREIGN KEY ("tacticPlayId") REFERENCES "tactic_play"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "training_block" ADD CONSTRAINT "training_block_clubId_fkey" FOREIGN KEY ("clubId") REFERENCES "club"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "training_block" ADD CONSTRAINT "training_block_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "team"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "training_session_note" ADD CONSTRAINT "training_session_note_clubId_fkey" FOREIGN KEY ("clubId") REFERENCES "club"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "training_session_note" ADD CONSTRAINT "training_session_note_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "team"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "training_session_note" ADD CONSTRAINT "training_session_note_trainingPlanId_fkey" FOREIGN KEY ("trainingPlanId") REFERENCES "training_plan"("id") ON DELETE CASCADE ON UPDATE CASCADE;
