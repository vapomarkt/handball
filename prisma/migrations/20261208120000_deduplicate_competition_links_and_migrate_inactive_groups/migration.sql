-- Deduplicate team_competition_link entries that point to two different league_group rows
-- representing the same external federation competition (e.g. legacy/seeded HVNB-2627-HRLU-...
-- group self-healed to the same nuLiga groupPage as the live-crawled HVNB-2627-HRLS-... group),
-- and seamlessly upgrade remaining inactive legacy links to their active live counterparts.

DO $$
DECLARE
  rec RECORD;
BEGIN
  -- 1. Deduplicate pairs of links on the same team pointing to the same external competition
  CREATE TEMP TABLE _tmp_dup_comp_links ON COMMIT DROP AS
  WITH enriched AS (
    SELECT
      tcl."id" AS link_id,
      tcl."teamId" AS team_id,
      tcl."leagueGroupTeamId" AS group_team_id,
      tcl."leagueGroupId" AS group_id,
      tcl."role" AS link_role,
      tcl."status" AS link_status,
      tcl."phaseType" AS phase_type,
      tcl."isManualPrimary" AS is_manual_primary,
      tcl."linkedAt" AS linked_at,
      lg."isActive" AS group_is_active,
      lg."standingsStatus" AS standings_status,
      lg."federationCode" AS federation_code,
      lg."seasonName" AS season_name,
      lg."ageGroup" AS age_group,
      lg."gender" AS gender,
      lg."name" AS group_name,
      lg."leagueId" AS league_id,
      COALESCE(
        NULLIF(trim(COALESCE(lg."externalGroupId", '')), ''),
        substring(COALESCE(lg."externalUrl", '') FROM '[?&]group=([0-9]+)')
      ) AS canonical_ext_id,
      NULLIF(trim(COALESCE(lg."externalUrl", '')), '') AS canonical_ext_url,
      trim(regexp_replace(
        regexp_replace(
          regexp_replace(
            regexp_replace(
              regexp_replace(
                replace(replace(replace(replace(lower(lg."name"), 'ä', 'ae'), 'ö', 'oe'), 'ü', 'ue'), 'ß', 'ss'),
                '[^a-z0-9]+', ' ', 'g'
              ),
              '\ymaennliche\s+jugend\s+([a-f])\y', 'mj\1', 'g'
            ),
            '\yweibliche\s+jugend\s+([a-f])\y', 'wj\1', 'g'
          ),
          '\ygemischte\s+jugend\s+([a-f])\y', 'gj\1', 'g'
        ),
        '\s+', ' ', 'g'
      )) AS normalized_name,
      (
        (CASE WHEN lg."isActive" THEN 1000 ELSE 0 END) +
        (CASE WHEN tcl."status" NOT IN ('PENDING_REVIEW', 'DISMISSED') THEN 200 ELSE 0 END) +
        (CASE WHEN lg."standingsStatus" = 'AVAILABLE' THEN 100 ELSE 0 END) +
        (CASE WHEN tcl."role" = 'PRIMARY' THEN 50 ELSE 0 END) +
        (CASE WHEN tcl."status" = 'ACTIVE' THEN 25 ELSE 0 END)
      ) AS priority_score
    FROM "team_competition_link" tcl
    JOIN "league_group" lg ON lg."id" = tcl."leagueGroupId"
    WHERE tcl."status" <> 'DISMISSED'
  ),
  matched_pairs AS (
    SELECT
      loser.team_id,
      loser.link_id AS loser_link_id,
      loser.group_id AS loser_group_id,
      loser.group_team_id AS loser_group_team_id,
      loser.link_role AS loser_role,
      loser.is_manual_primary AS loser_manual_primary,
      winner.link_id AS winner_link_id,
      winner.group_id AS winner_group_id,
      winner.group_team_id AS winner_group_team_id,
      winner.phase_type AS winner_phase_type,
      winner.group_name AS winner_group_name,
      winner.federation_code AS winner_federation_code,
      winner.league_id AS winner_league_id,
      ROW_NUMBER() OVER (
        PARTITION BY loser.link_id
        ORDER BY winner.priority_score DESC, winner.linked_at DESC, winner.link_id ASC
      ) AS rn
    FROM enriched loser
    JOIN enriched winner
      ON winner.team_id = loser.team_id
     AND winner.link_id <> loser.link_id
     AND upper(trim(winner.federation_code)) = upper(trim(loser.federation_code))
     AND trim(winner.season_name) = trim(loser.season_name)
     AND (
       winner.priority_score > loser.priority_score
       OR (winner.priority_score = loser.priority_score AND winner.linked_at > loser.linked_at)
       OR (winner.priority_score = loser.priority_score AND winner.linked_at = loser.linked_at AND winner.link_id < loser.link_id)
     )
     AND (
       (winner.canonical_ext_id IS NOT NULL AND winner.canonical_ext_id = loser.canonical_ext_id)
       OR (winner.canonical_ext_url IS NOT NULL AND winner.canonical_ext_url = loser.canonical_ext_url)
       OR (
         (winner.group_is_active = true AND loser.group_is_active = false)
         AND winner.age_group = loser.age_group
         AND winner.gender = loser.gender
         AND length(winner.normalized_name) >= 4
         AND winner.normalized_name = loser.normalized_name
       )
     )
  )
  SELECT * FROM matched_pairs WHERE rn = 1;

  FOR rec IN SELECT * FROM _tmp_dup_comp_links LOOP
    -- Preserve PRIMARY / ACTIVE status & manual primary flag on the winning live link
    IF rec.loser_role = 'PRIMARY' AND rec.winner_phase_type <> 'CUP' THEN
      UPDATE "team_competition_link"
      SET
        "role" = 'PRIMARY'::"TeamCompetitionRole",
        "status" = 'ACTIVE'::"TeamCompetitionStatus",
        "archivedAt" = NULL,
        "isManualPrimary" = ("isManualPrimary" OR rec.loser_manual_primary),
        "updatedAt" = CURRENT_TIMESTAMP
      WHERE "id" = rec.winner_link_id;
    ELSIF rec.loser_manual_primary THEN
      UPDATE "team_competition_link"
      SET
        "isManualPrimary" = true,
        "updatedAt" = CURRENT_TIMESTAMP
      WHERE "id" = rec.winner_link_id;
    END IF;

    -- Migrate events from loser leagueGroupId to winner leagueGroupId
    UPDATE "event"
    SET "leagueGroupId" = rec.winner_group_id
    WHERE "teamId" = rec.team_id
      AND "leagueGroupId" = rec.loser_group_id;

    -- Migrate Team.leagueGroupTeamId projection
    UPDATE "team"
    SET
      "leagueGroupTeamId" = rec.winner_group_team_id,
      "leagueName" = rec.winner_group_name || ' (' || rec.winner_federation_code || ')',
      "leagueId" = COALESCE(rec.winner_league_id, "leagueId")
    WHERE "id" = rec.team_id
      AND "leagueGroupTeamId" = rec.loser_group_team_id;

    -- Deduplicate or repoint LeagueImportSource
    IF EXISTS (
      SELECT 1 FROM "league_import_source"
      WHERE "teamId" = rec.team_id
        AND "leagueGroupTeamId" = rec.winner_group_team_id
    ) THEN
      DELETE FROM "league_import_source"
      WHERE "teamId" = rec.team_id
        AND "leagueGroupTeamId" = rec.loser_group_team_id;
    ELSE
      UPDATE "league_import_source"
      SET "leagueGroupTeamId" = rec.winner_group_team_id
      WHERE "teamId" = rec.team_id
        AND "leagueGroupTeamId" = rec.loser_group_team_id;
    END IF;

    -- Remove duplicate loser competition link
    DELETE FROM "team_competition_link"
    WHERE "id" = rec.loser_link_id;
  END LOOP;

  -- 2. Upgrade remaining single links pointing to inactive legacy/seed groups onto active live counterparts
  CREATE TEMP TABLE _tmp_upgrade_inactive_links ON COMMIT DROP AS
  WITH inactive_links AS (
    SELECT
      tcl."id" AS link_id,
      tcl."teamId" AS team_id,
      tcl."leagueGroupId" AS old_group_id,
      tcl."leagueGroupTeamId" AS old_group_team_id,
      lg."federationCode" AS federation_code,
      lg."seasonName" AS season_name,
      lg."ageGroup" AS age_group,
      lg."gender" AS gender,
      COALESCE(
        NULLIF(trim(COALESCE(lg."externalGroupId", '')), ''),
        substring(COALESCE(lg."externalUrl", '') FROM '[?&]group=([0-9]+)')
      ) AS canonical_ext_id,
      NULLIF(trim(COALESCE(lg."externalUrl", '')), '') AS canonical_ext_url,
      trim(regexp_replace(
        regexp_replace(
          regexp_replace(
            regexp_replace(
              regexp_replace(
                replace(replace(replace(replace(lower(lg."name"), 'ä', 'ae'), 'ö', 'oe'), 'ü', 'ue'), 'ß', 'ss'),
                '[^a-z0-9]+', ' ', 'g'
              ),
              '\ymaennliche\s+jugend\s+([a-f])\y', 'mj\1', 'g'
            ),
            '\yweibliche\s+jugend\s+([a-f])\y', 'wj\1', 'g'
          ),
          '\ygemischte\s+jugend\s+([a-f])\y', 'gj\1', 'g'
        ),
        '\s+', ' ', 'g'
      )) AS normalized_name,
      lgt."externalTeamId" AS old_ext_team_id,
      lower(trim(lgt."name")) AS old_team_name
    FROM "team_competition_link" tcl
    JOIN "league_group" lg ON lg."id" = tcl."leagueGroupId"
    JOIN "league_group_team" lgt ON lgt."id" = tcl."leagueGroupTeamId"
    WHERE lg."isActive" = false
      AND tcl."status" <> 'DISMISSED'
  ),
  active_candidates AS (
    SELECT
      lg."id" AS new_group_id,
      lg."name" AS new_group_name,
      lg."federationCode" AS federation_code,
      lg."seasonName" AS season_name,
      lg."ageGroup" AS age_group,
      lg."gender" AS gender,
      lg."leagueId" AS new_league_id,
      COALESCE(
        NULLIF(trim(COALESCE(lg."externalGroupId", '')), ''),
        substring(COALESCE(lg."externalUrl", '') FROM '[?&]group=([0-9]+)')
      ) AS canonical_ext_id,
      NULLIF(trim(COALESCE(lg."externalUrl", '')), '') AS canonical_ext_url,
      trim(regexp_replace(
        regexp_replace(
          regexp_replace(
            regexp_replace(
              regexp_replace(
                replace(replace(replace(replace(lower(lg."name"), 'ä', 'ae'), 'ö', 'oe'), 'ü', 'ue'), 'ß', 'ss'),
                '[^a-z0-9]+', ' ', 'g'
              ),
              '\ymaennliche\s+jugend\s+([a-f])\y', 'mj\1', 'g'
            ),
            '\yweibliche\s+jugend\s+([a-f])\y', 'wj\1', 'g'
          ),
          '\ygemischte\s+jugend\s+([a-f])\y', 'gj\1', 'g'
        ),
        '\s+', ' ', 'g'
      )) AS normalized_name,
      lgt."id" AS new_group_team_id,
      lgt."externalTeamId" AS new_ext_team_id,
      lower(trim(lgt."name")) AS new_team_name
    FROM "league_group" lg
    JOIN "league_group_team" lgt ON lgt."leagueGroupId" = lg."id" AND lgt."isActive" = true
    WHERE lg."isActive" = true
  ),
  upgrades AS (
    SELECT
      il.link_id,
      il.team_id,
      il.old_group_id,
      il.old_group_team_id,
      ac.new_group_id,
      ac.new_group_team_id,
      ac.new_group_name,
      ac.federation_code,
      ac.new_league_id,
      ROW_NUMBER() OVER (
        PARTITION BY il.link_id
        ORDER BY
          (CASE WHEN ac.canonical_ext_id IS NOT NULL AND ac.canonical_ext_id = il.canonical_ext_id THEN 0 ELSE 1 END),
          (CASE WHEN ac.new_ext_team_id = il.old_ext_team_id THEN 0 ELSE 1 END),
          ac.new_group_id ASC
      ) AS rn
    FROM inactive_links il
    JOIN active_candidates ac
      ON upper(trim(ac.federation_code)) = upper(trim(il.federation_code))
     AND trim(ac.season_name) = trim(il.season_name)
     AND (
       (ac.canonical_ext_id IS NOT NULL AND ac.canonical_ext_id = il.canonical_ext_id)
       OR (ac.canonical_ext_url IS NOT NULL AND ac.canonical_ext_url = il.canonical_ext_url)
       OR (
         ac.age_group = il.age_group
         AND ac.gender = il.gender
         AND length(ac.normalized_name) >= 4
         AND ac.normalized_name = il.normalized_name
       )
     )
     AND (
       ac.new_ext_team_id = il.old_ext_team_id
       OR ac.new_team_name = il.old_team_name
     )
    WHERE NOT EXISTS (
      SELECT 1 FROM "team_competition_link" existing
      WHERE existing."teamId" = il.team_id
        AND existing."leagueGroupTeamId" = ac.new_group_team_id
    )
  )
  SELECT * FROM upgrades WHERE rn = 1;

  FOR rec IN SELECT * FROM _tmp_upgrade_inactive_links LOOP
    IF NOT EXISTS (
      SELECT 1 FROM "team_competition_link" existing
      WHERE existing."teamId" = rec.team_id
        AND existing."leagueGroupTeamId" = rec.new_group_team_id
    ) THEN
      UPDATE "team_competition_link"
      SET
        "leagueGroupId" = rec.new_group_id,
        "leagueGroupTeamId" = rec.new_group_team_id,
        "updatedAt" = CURRENT_TIMESTAMP
      WHERE "id" = rec.link_id;

      UPDATE "event"
      SET "leagueGroupId" = rec.new_group_id
      WHERE "teamId" = rec.team_id
        AND "leagueGroupId" = rec.old_group_id;

      UPDATE "team"
      SET
        "leagueGroupTeamId" = rec.new_group_team_id,
        "leagueName" = rec.new_group_name || ' (' || rec.federation_code || ')',
        "leagueId" = COALESCE(rec.new_league_id, "leagueId")
      WHERE "id" = rec.team_id
        AND "leagueGroupTeamId" = rec.old_group_team_id;

      UPDATE "league_import_source"
      SET "leagueGroupTeamId" = rec.new_group_team_id
      WHERE "teamId" = rec.team_id
        AND "leagueGroupTeamId" = rec.old_group_team_id;
    END IF;
  END LOOP;
END $$;
