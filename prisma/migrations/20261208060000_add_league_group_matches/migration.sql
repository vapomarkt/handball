-- CreateEnum
CREATE TYPE "LeagueGroupMatchStatus" AS ENUM (
  'SCHEDULED',
  'FINISHED',
  'CANCELLED',
  'POSTPONED',
  'BYE',
  'FORFEIT'
);

-- CreateEnum
CREATE TYPE "MatchDecidedBy" AS ENUM (
  'REGULAR',
  'OVERTIME',
  'PENALTIES',
  'FORFEIT',
  'BYE'
);

-- AlterTable: LeagueGroup (Zentraler Pokal-/Gruppenspiel-Sync-Status)
ALTER TABLE "league_group"
  ADD COLUMN "matchesSyncedAt" TIMESTAMP(3),
  ADD COLUMN "matchesError" TEXT;

-- CreateTable: LeagueGroupMatch (Alle Begegnungen einer Pokal-/Wettbewerbsgruppe)
CREATE TABLE "league_group_match" (
  "id" TEXT NOT NULL,
  "leagueGroupId" TEXT NOT NULL,
  "externalMatchId" TEXT NOT NULL,
  "matchNumber" TEXT,
  "roundName" TEXT,
  "roundOrder" INTEGER,
  "bracketSlot" INTEGER,
  "startsAt" TIMESTAMP(3),
  "timeTbd" BOOLEAN NOT NULL DEFAULT false,
  "venueName" TEXT,
  "homeGroupTeamId" TEXT,
  "awayGroupTeamId" TEXT,
  "homeTeamName" TEXT NOT NULL,
  "awayTeamName" TEXT NOT NULL,
  "status" "LeagueGroupMatchStatus" NOT NULL DEFAULT 'SCHEDULED',
  "homeScoreHalf" INTEGER,
  "awayScoreHalf" INTEGER,
  "homeScoreFull" INTEGER,
  "awayScoreFull" INTEGER,
  "decidedBy" "MatchDecidedBy" NOT NULL DEFAULT 'REGULAR',
  "winnerSide" TEXT,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "league_group_match_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "league_group_match_leagueGroupId_externalMatchId_key"
  ON "league_group_match"("leagueGroupId", "externalMatchId");

-- CreateIndex
CREATE INDEX "league_group_match_leagueGroupId_roundOrder_startsAt_idx"
  ON "league_group_match"("leagueGroupId", "roundOrder", "startsAt");

-- CreateIndex
CREATE INDEX "league_group_match_leagueGroupId_startsAt_idx"
  ON "league_group_match"("leagueGroupId", "startsAt");

-- CreateIndex
CREATE INDEX "league_group_match_homeGroupTeamId_idx"
  ON "league_group_match"("homeGroupTeamId");

-- CreateIndex
CREATE INDEX "league_group_match_awayGroupTeamId_idx"
  ON "league_group_match"("awayGroupTeamId");

-- AddForeignKey
ALTER TABLE "league_group_match"
  ADD CONSTRAINT "league_group_match_leagueGroupId_fkey"
  FOREIGN KEY ("leagueGroupId") REFERENCES "league_group"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "league_group_match"
  ADD CONSTRAINT "league_group_match_homeGroupTeamId_fkey"
  FOREIGN KEY ("homeGroupTeamId") REFERENCES "league_group_team"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "league_group_match"
  ADD CONSTRAINT "league_group_match_awayGroupTeamId_fkey"
  FOREIGN KEY ("awayGroupTeamId") REFERENCES "league_group_team"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;
