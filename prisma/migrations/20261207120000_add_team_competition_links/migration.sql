-- CreateEnum
CREATE TYPE "TeamCompetitionRole" AS ENUM ('PRIMARY', 'SECONDARY', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "TeamCompetitionStatus" AS ENUM ('ACTIVE', 'UPCOMING', 'ARCHIVED', 'PENDING_REVIEW', 'DISMISSED');

-- CreateEnum
CREATE TYPE "CompetitionPhaseType" AS ENUM ('QUALIFICATION', 'PRELIMINARY', 'REGULAR', 'MAIN_ROUND', 'PLACEMENT', 'CUP');

-- CreateEnum
CREATE TYPE "TeamCompetitionLinkOrigin" AS ENUM ('ONBOARDING', 'MANUAL', 'AUTO_DISCOVERY', 'AUTO_TRANSITION');

-- AlterTable: team (auto-matching identity + toggle)
ALTER TABLE "team"
ADD COLUMN "autoCompetitionSync" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN "directoryFederationCode" TEXT,
ADD COLUMN "directoryRegionCode" TEXT,
ADD COLUMN "directoryExternalClubId" TEXT,
ADD COLUMN "directoryClubName" TEXT,
ADD COLUMN "directoryTeamOrdinal" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN "directoryOutOfCompetition" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable: event (optional competition scope)
ALTER TABLE "event"
ADD COLUMN "leagueGroupId" TEXT;

-- CreateTable: team_competition_link
CREATE TABLE "team_competition_link" (
    "id" TEXT NOT NULL,
    "clubId" TEXT NOT NULL,
    "teamId" TEXT NOT NULL,
    "leagueGroupTeamId" TEXT NOT NULL,
    "leagueGroupId" TEXT NOT NULL,
    "role" "TeamCompetitionRole" NOT NULL DEFAULT 'SECONDARY',
    "status" "TeamCompetitionStatus" NOT NULL DEFAULT 'ACTIVE',
    "phaseType" "CompetitionPhaseType" NOT NULL DEFAULT 'REGULAR',
    "origin" "TeamCompetitionLinkOrigin" NOT NULL DEFAULT 'MANUAL',
    "isManualPrimary" BOOLEAN NOT NULL DEFAULT false,
    "matchConfidence" INTEGER,
    "firstMatchAt" TIMESTAMP(3),
    "lastMatchAt" TIMESTAMP(3),
    "linkedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "promotedAt" TIMESTAMP(3),
    "archivedAt" TIMESTAMP(3),
    "acknowledgedByStaffAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "team_competition_link_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "event_teamId_leagueGroupId_idx" ON "event"("teamId", "leagueGroupId");

-- CreateIndex
CREATE UNIQUE INDEX "team_competition_link_teamId_leagueGroupTeamId_key" ON "team_competition_link"("teamId", "leagueGroupTeamId");

-- CreateIndex
CREATE INDEX "team_competition_link_teamId_role_status_idx" ON "team_competition_link"("teamId", "role", "status");

-- CreateIndex
CREATE INDEX "team_competition_link_leagueGroupId_idx" ON "team_competition_link"("leagueGroupId");

-- CreateIndex
CREATE INDEX "team_competition_link_clubId_idx" ON "team_competition_link"("clubId");

-- AddForeignKey
ALTER TABLE "team_competition_link" ADD CONSTRAINT "team_competition_link_clubId_fkey" FOREIGN KEY ("clubId") REFERENCES "club"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "team_competition_link" ADD CONSTRAINT "team_competition_link_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "team"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "team_competition_link" ADD CONSTRAINT "team_competition_link_leagueGroupTeamId_fkey" FOREIGN KEY ("leagueGroupTeamId") REFERENCES "league_group_team"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "team_competition_link" ADD CONSTRAINT "team_competition_link_leagueGroupId_fkey" FOREIGN KEY ("leagueGroupId") REFERENCES "league_group"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Backfill existing linked teams into team_competition_link & populate directory identity
INSERT INTO "team_competition_link" (
    "id",
    "clubId",
    "teamId",
    "leagueGroupTeamId",
    "leagueGroupId",
    "role",
    "status",
    "phaseType",
    "origin",
    "isManualPrimary",
    "linkedAt",
    "acknowledgedByStaffAt",
    "createdAt",
    "updatedAt"
)
SELECT
    'tcl_' || t."id",
    t."clubId",
    t."id",
    lgt."id",
    lgt."leagueGroupId",
    'PRIMARY'::"TeamCompetitionRole",
    'ACTIVE'::"TeamCompetitionStatus",
    CASE
        WHEN lg."name" ~* '(pokal|\mcup\M)' THEN 'CUP'::"CompetitionPhaseType"
        WHEN lg."name" ~* '(\mquali|relegation|aufstiegsrunde)' THEN 'QUALIFICATION'::"CompetitionPhaseType"
        WHEN lg."name" ~* '(vorrunde|findungsrunde|orientierungsrunde|einteilungsrunde|herbstrunde)' THEN 'PRELIMINARY'::"CompetitionPhaseType"
        WHEN lg."name" ~* '(platzierungsrunde|trostrunde|endrunde|meisterrunde|finalrunde)' THEN 'PLACEMENT'::"CompetitionPhaseType"
        WHEN lg."name" ~* '(hauptrunde|r[üu]ckrunde|fr[üu]hjahrsrunde|meisterschaftsrunde)' THEN 'MAIN_ROUND'::"CompetitionPhaseType"
        ELSE 'REGULAR'::"CompetitionPhaseType"
    END,
    'MANUAL'::"TeamCompetitionLinkOrigin",
    false,
    t."updatedAt",
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP
FROM "team" t
JOIN "league_group_team" lgt ON lgt."id" = t."leagueGroupTeamId"
JOIN "league_group" lg ON lg."id" = lgt."leagueGroupId"
WHERE t."leagueGroupTeamId" IS NOT NULL
ON CONFLICT ("teamId", "leagueGroupTeamId") DO NOTHING;

UPDATE "team" t
SET
    "directoryFederationCode" = lg."federationCode",
    "directoryRegionCode" = lg."regionCode",
    "directoryExternalClubId" = lgt."externalClubId",
    "directoryClubName" = lgt."clubName",
    "directoryOutOfCompetition" = (lgt."name" ~* '(a\.?\s*k\.?|außer\s+konkurrenz)')
FROM "league_group_team" lgt
JOIN "league_group" lg ON lg."id" = lgt."leagueGroupId"
WHERE t."leagueGroupTeamId" = lgt."id"
  AND t."directoryClubName" IS NULL;
