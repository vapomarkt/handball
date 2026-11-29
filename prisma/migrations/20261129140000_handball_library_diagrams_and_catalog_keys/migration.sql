-- AlterTable: Drill (Katalog-Referenz + Handballfeld-Aufbauskizze)
ALTER TABLE "drill"
  ADD COLUMN "catalogKey" TEXT,
  ADD COLUMN "courtMode" "CourtMode",
  ADD COLUMN "diagramData" JSONB;

-- AlterTable: TrainingBlock (Katalog-Referenz)
ALTER TABLE "training_block"
  ADD COLUMN "catalogKey" TEXT;

-- AlterTable: TrainingPlan (Katalog-Referenz)
ALTER TABLE "training_plan"
  ADD COLUMN "catalogKey" TEXT;

-- AlterTable: TacticPlay (Katalog-Referenz)
ALTER TABLE "tactic_play"
  ADD COLUMN "catalogKey" TEXT;

-- CreateIndex
CREATE INDEX "drill_clubId_catalogKey_idx" ON "drill"("clubId", "catalogKey");

-- CreateIndex
CREATE INDEX "training_block_clubId_catalogKey_idx" ON "training_block"("clubId", "catalogKey");

-- CreateIndex
CREATE INDEX "training_plan_clubId_catalogKey_idx" ON "training_plan"("clubId", "catalogKey");

-- CreateIndex
CREATE INDEX "tactic_play_teamId_catalogKey_idx" ON "tactic_play"("teamId", "catalogKey");
