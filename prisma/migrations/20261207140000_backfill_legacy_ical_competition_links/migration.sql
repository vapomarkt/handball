-- Automatically link legacy teams (e.g. seeded teams or teams created with a manual nuLiga iCal URL)
-- to their matching official LeagueGroupTeam & TeamCompetitionLink during deploy.

-- 1. Match via existing LeagueImportSource nuLiga URL (exact icalUrl or teamid/teamtable ID)
WITH matched_by_source AS (
  SELECT DISTINCT ON (t."id")
    t."id" AS "teamId",
    t."clubId" AS "clubId",
    lis."id" AS "sourceId",
    lgt."id" AS "leagueGroupTeamId",
    lg."id" AS "leagueGroupId",
    lg."leagueId" AS "leagueId",
    lg."federationCode" AS "federationCode",
    lg."regionCode" AS "regionCode",
    lgt."externalClubId" AS "externalClubId",
    lgt."clubName" AS "clubName",
    lgt."name" AS "officialTeamName",
    lg."name" AS "groupName"
  FROM "team" t
  JOIN "season" s ON s."id" = t."seasonId"
  JOIN "league_import_source" lis ON lis."teamId" = t."id"
  JOIN "league_group_team" lgt ON lgt."isActive" = true
  JOIN "league_group" lg ON lg."id" = lgt."leagueGroupId"
    AND lg."isActive" = true
    AND lg."seasonName" = s."name"
  WHERE t."leagueGroupTeamId" IS NULL
    AND lis."sourceUrl" IS NOT NULL
    AND (
      lis."sourceUrl" = lgt."icalUrl"
      OR (
        lgt."externalTeamId" IS NOT NULL
        AND lgt."externalTeamId" <> ''
        AND (
          lis."sourceUrl" ~ ('[?&](teamid|teamtable|team)=' || lgt."externalTeamId" || '(&|$)')
        )
      )
    )
  ORDER BY t."id",
    (CASE WHEN t."ageGroup" = lg."ageGroup" AND t."gender" = lg."gender" THEN 0 ELSE 1 END),
    (CASE WHEN lis."sourceUrl" = lgt."icalUrl" THEN 0 ELSE 1 END),
    lg."updatedAt" DESC
)
UPDATE "team" t
SET
  "leagueGroupTeamId" = m."leagueGroupTeamId",
  "leagueId" = COALESCE(t."leagueId", m."leagueId"),
  "directoryFederationCode" = COALESCE(t."directoryFederationCode", m."federationCode"),
  "directoryRegionCode" = COALESCE(t."directoryRegionCode", m."regionCode"),
  "directoryExternalClubId" = COALESCE(t."directoryExternalClubId", m."externalClubId"),
  "directoryClubName" = COALESCE(t."directoryClubName", m."clubName"),
  "directoryOutOfCompetition" = (m."officialTeamName" ~* '(a\.?\s*k\.?|außer\s+konkurrenz)')
FROM matched_by_source m
WHERE t."id" = m."teamId";

-- Also attach leagueGroupTeamId to matching legacy LeagueImportSource rows
UPDATE "league_import_source" lis
SET "leagueGroupTeamId" = t."leagueGroupTeamId"
FROM "team" t
WHERE lis."teamId" = t."id"
  AND lis."leagueGroupTeamId" IS NULL
  AND t."leagueGroupTeamId" IS NOT NULL
  AND lis."sourceUrl" IS NOT NULL
  AND lis."sourceUrl" ~* 'liga\.nu';

-- 2. Fallback: exact match by Club name + Season + AgeGroup + Gender (when unambiguous or matching leagueName)
WITH candidate_matches AS (
  SELECT
    t."id" AS "teamId",
    lgt."id" AS "leagueGroupTeamId",
    lg."leagueId" AS "leagueId",
    lg."federationCode" AS "federationCode",
    lg."regionCode" AS "regionCode",
    lgt."externalClubId" AS "externalClubId",
    lgt."clubName" AS "clubName",
    lgt."name" AS "officialTeamName",
    CASE
      WHEN t."leagueName" IS NOT NULL AND (
        lower(lg."name") = lower(t."leagueName")
        OR lower(lg."shortName") = lower(t."leagueName")
        OR lower(lg."name") LIKE '%' || lower(split_part(t."leagueName", ' ', 1)) || '%'
      ) THEN 1
      ELSE 0
    END AS "leagueNameBonus",
    COUNT(*) OVER (PARTITION BY t."id") AS "candidateCount"
  FROM "team" t
  JOIN "club" c ON c."id" = t."clubId"
  JOIN "season" s ON s."id" = t."seasonId"
  JOIN "league_group" lg ON lg."isActive" = true
    AND lg."seasonName" = s."name"
    AND t."ageGroup" IS NOT NULL
    AND lg."ageGroup" = t."ageGroup"
    AND lg."gender" = t."gender"
  JOIN "league_group_team" lgt ON lgt."leagueGroupId" = lg."id"
    AND lgt."isActive" = true
    AND lower(trim(lgt."name")) = lower(trim(c."name"))
  WHERE t."leagueGroupTeamId" IS NULL
),
best_fallback AS (
  SELECT DISTINCT ON ("teamId")
    *
  FROM candidate_matches
  WHERE "candidateCount" = 1 OR "leagueNameBonus" = 1
  ORDER BY "teamId", "leagueNameBonus" DESC
)
UPDATE "team" t
SET
  "leagueGroupTeamId" = b."leagueGroupTeamId",
  "leagueId" = COALESCE(t."leagueId", b."leagueId"),
  "directoryFederationCode" = COALESCE(t."directoryFederationCode", b."federationCode"),
  "directoryRegionCode" = COALESCE(t."directoryRegionCode", b."regionCode"),
  "directoryExternalClubId" = COALESCE(t."directoryExternalClubId", b."externalClubId"),
  "directoryClubName" = COALESCE(t."directoryClubName", b."clubName"),
  "directoryOutOfCompetition" = (b."officialTeamName" ~* '(a\.?\s*k\.?|außer\s+konkurrenz)')
FROM best_fallback b
WHERE t."id" = b."teamId";

-- 3. Ensure every team with a leagueGroupTeamId has a PRIMARY TeamCompetitionLink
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
    'AUTO_DISCOVERY'::"TeamCompetitionLinkOrigin",
    false,
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP
FROM "team" t
JOIN "league_group_team" lgt ON lgt."id" = t."leagueGroupTeamId"
JOIN "league_group" lg ON lg."id" = lgt."leagueGroupId"
WHERE t."leagueGroupTeamId" IS NOT NULL
ON CONFLICT ("teamId", "leagueGroupTeamId") DO NOTHING;
