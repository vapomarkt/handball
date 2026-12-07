-- CreateEnum
CREATE TYPE "LeagueStandingsStatus" AS ENUM (
  'AVAILABLE',
  'NOT_APPLICABLE_YOUTH',
  'UNSUPPORTED_COMPETITION',
  'UNAVAILABLE'
);

-- CreateEnum
CREATE TYPE "LeagueStandingEntryStatus" AS ENUM (
  'ACTIVE',
  'OUT_OF_COMPETITION',
  'WITHDRAWN'
);

-- AlterTable: Team (Sichtbarkeit für Kinderhandball & optionale Zonen-Konfiguration)
ALTER TABLE "team"
  ADD COLUMN "showStandings" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN "standingsZoneConfig" JSONB;

-- AlterTable: LeagueGroup (Zentraler Tabellen-Sync-Status)
ALTER TABLE "league_group"
  ADD COLUMN "standingsStatus" "LeagueStandingsStatus" NOT NULL DEFAULT 'UNAVAILABLE',
  ADD COLUMN "standingsSyncedAt" TIMESTAMP(3),
  ADD COLUMN "standingsError" TEXT;

-- CreateTable: LeagueGroupStanding (Zentrale offizielle Staffel-Tabellen)
CREATE TABLE "league_group_standing" (
  "id" TEXT NOT NULL,
  "leagueGroupId" TEXT NOT NULL,
  "leagueGroupTeamId" TEXT,
  "position" INTEGER NOT NULL,
  "rank" INTEGER,
  "rankLabel" TEXT,
  "status" "LeagueStandingEntryStatus" NOT NULL DEFAULT 'ACTIVE',
  "externalTeamId" TEXT,
  "teamName" TEXT NOT NULL,
  "externalUrl" TEXT,
  "played" INTEGER NOT NULL DEFAULT 0,
  "wins" INTEGER NOT NULL DEFAULT 0,
  "draws" INTEGER NOT NULL DEFAULT 0,
  "losses" INTEGER NOT NULL DEFAULT 0,
  "goalsFor" INTEGER NOT NULL DEFAULT 0,
  "goalsAgainst" INTEGER NOT NULL DEFAULT 0,
  "goalDiff" INTEGER NOT NULL DEFAULT 0,
  "plusPoints" INTEGER NOT NULL DEFAULT 0,
  "minusPoints" INTEGER NOT NULL DEFAULT 0,
  "pointAdjustmentNote" TEXT,
  "zoneType" TEXT,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "league_group_standing_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "league_group_standing_leagueGroupId_position_idx"
  ON "league_group_standing"("leagueGroupId", "position");

-- CreateIndex
CREATE INDEX "league_group_standing_leagueGroupTeamId_idx"
  ON "league_group_standing"("leagueGroupTeamId");

-- AddForeignKey
ALTER TABLE "league_group_standing"
  ADD CONSTRAINT "league_group_standing_leagueGroupId_fkey"
  FOREIGN KEY ("leagueGroupId") REFERENCES "league_group"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "league_group_standing"
  ADD CONSTRAINT "league_group_standing_leagueGroupTeamId_fkey"
  FOREIGN KEY ("leagueGroupTeamId") REFERENCES "league_group_team"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;
