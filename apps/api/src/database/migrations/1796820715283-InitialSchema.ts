import { MigrationInterface, QueryRunner } from 'typeorm';

export class InitialSchema1796820715283 implements MigrationInterface {
  name = 'InitialSchema1796820715283';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "assemblies" ("age" smallint NOT NULL, "unit_cd" text NOT NULL, "start_date" date NOT NULL, "end_date" date, CONSTRAINT "assemblies_pkey" PRIMARY KEY ("age"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "bills" ("bill_id" text NOT NULL, "age" smallint NOT NULL, "bill_no" text, "name" text NOT NULL, "kind" text, "committee" text, "proposer" text, "proposed_at" date, "proc_result" text, "detail_url" text, "summary" text, "proposer_kind" text, "committee_referred_at" date, "committee_presented_at" date, "committee_processed_at" date, "committee_result" text, "law_referred_at" date, "law_presented_at" date, "law_processed_at" date, "law_result" text, "plenary_presented_at" date, "plenary_resolved_at" date, "plenary_conf_name" text, "plenary_result" text, "gov_transferred_at" date, "promulgated_at" date, "promulgation_no" text, "promulgated_law_name" text, "details_fetched_at" TIMESTAMP WITH TIME ZONE, CONSTRAINT "bills_pkey" PRIMARY KEY ("bill_id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "bills_age_idx" ON "bills"  ("age") `,
    );
    await queryRunner.query(
      `CREATE TABLE "committees" ("committee_id" text NOT NULL, "age" smallint NOT NULL, "name" text NOT NULL, "kind" text NOT NULL, "sort" integer NOT NULL, "seats_limit" integer, "seats_current" integer, "fetched_at" TIMESTAMP WITH TIME ZONE NOT NULL, CONSTRAINT "committees_pkey" PRIMARY KEY ("committee_id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "committee_members" ("committee_id" text NOT NULL, "mona_cd" text NOT NULL, "name" text NOT NULL, "role" text NOT NULL, "party_name" text, CONSTRAINT "committee_members_committee_id_mona_cd_pk" PRIMARY KEY ("committee_id", "mona_cd"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "committee_members_mona_idx" ON "committee_members"  ("mona_cd") `,
    );
    await queryRunner.query(
      `CREATE TABLE "committee_bills" ("bill_id" text NOT NULL, "age" smallint NOT NULL, "bill_no" text, "name" text NOT NULL, "proposer" text, "proposer_kind" text, "proposed_at" date, "committee_id" text, "committee_name" text, "status" text NOT NULL, "referred_at" date, "committee_processed_at" date, "committee_result" text, "processed_at" date, "result" text, "detail_url" text, CONSTRAINT "committee_bills_pkey" PRIMARY KEY ("bill_id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "committee_bills_committee_idx" ON "committee_bills"  ("committee_id", "status") `,
    );
    await queryRunner.query(
      `CREATE TABLE "bill_details" ("bill_id" text NOT NULL, "kind" text, "summary" text, "proposer" text, "proposer_kind" text, "proposed_at" date, "committee" text, "committee_referred_at" date, "committee_presented_at" date, "committee_processed_at" date, "committee_result" text, "law_referred_at" date, "law_presented_at" date, "law_processed_at" date, "law_result" text, "plenary_presented_at" date, "plenary_resolved_at" date, "plenary_conf_name" text, "plenary_result" text, "gov_transferred_at" date, "promulgated_at" date, "promulgation_no" text, "promulgated_law_name" text, "fetched_at" TIMESTAMP WITH TIME ZONE NOT NULL, CONSTRAINT "bill_details_pkey" PRIMARY KEY ("bill_id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "districts" ("age" smallint NOT NULL, "district" text NOT NULL, "label" text NOT NULL, "sido" text NOT NULL, "aliases" text array NOT NULL DEFAULT '{}', CONSTRAINT "districts_age_district_pk" PRIMARY KEY ("age", "district"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "dongs" ("code" text NOT NULL, "sido" text NOT NULL, "sigungu" text NOT NULL, "emd" text NOT NULL, CONSTRAINT "dongs_pkey" PRIMARY KEY ("code"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "dongs_sido_sigungu_idx" ON "dongs"  ("sido", "sigungu") `,
    );
    await queryRunner.query(
      `CREATE TABLE "dong_districts" ("code" text NOT NULL, "age" smallint NOT NULL, "district" text NOT NULL, "share" real NOT NULL, "partial" boolean NOT NULL DEFAULT false, "approx" boolean NOT NULL DEFAULT false, CONSTRAINT "dong_districts_code_age_district_pk" PRIMARY KEY ("code", "age", "district"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "dong_districts_age_district_idx" ON "dong_districts"  ("age", "district") `,
    );
    await queryRunner.query(
      `CREATE TABLE "members" ("mona_cd" text NOT NULL, "name" text NOT NULL, "name_hanja" text, "name_en" text, "birth_date" date, "sex" text, "photo_url" text, "photo" text, "links" jsonb, CONSTRAINT "members_pkey" PRIMARY KEY ("mona_cd"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "parties" ("id" SERIAL NOT NULL, "key" text NOT NULL, "name" text NOT NULL, "short_name" text, "color" text, "founded" date, "dissolved" date, "logo" text, CONSTRAINT "parties_key_unique" UNIQUE ("key"), CONSTRAINT "parties_pkey" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "member_terms" ("mona_cd" text NOT NULL, "age" smallint NOT NULL, "district" text, "elect_type" text, "elected_party_id" integer, "reelection" text, "term_start" date, "term_end" date, CONSTRAINT "member_terms_mona_cd_age_pk" PRIMARY KEY ("mona_cd", "age"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "party_lineage" ("from_party_id" integer NOT NULL, "to_party_id" integer NOT NULL, "date" date NOT NULL, "kind" text NOT NULL, "source_url" text, CONSTRAINT "party_lineage_from_party_id_to_party_id_date_pk" PRIMARY KEY ("from_party_id", "to_party_id", "date"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "party_memberships" ("id" SERIAL NOT NULL, "mona_cd" text NOT NULL, "party_id" integer NOT NULL, "start_date" date NOT NULL, "end_date" date, "source" text NOT NULL, "source_url" text, "age" smallint NOT NULL, CONSTRAINT "party_memberships_pkey" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "party_memberships_member_idx" ON "party_memberships"  ("mona_cd", "start_date") `,
    );
    await queryRunner.query(
      `CREATE TABLE "raw_responses" ("id" BIGSERIAL NOT NULL, "service" text NOT NULL, "params" jsonb NOT NULL, "body" jsonb NOT NULL, "fetched_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "raw_responses_pkey" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "raw_responses_service_idx" ON "raw_responses"  ("service", "fetched_at") `,
    );
    await queryRunner.query(
      `CREATE TABLE "roll_calls" ("id" SERIAL NOT NULL, "bill_id" text NOT NULL, "age" smallint NOT NULL, "kind" text NOT NULL DEFAULT '본회의', "voted_at" TIMESTAMP WITH TIME ZONE, "proc_date" date, "session_cd" integer, "currents_cd" integer, "result" text, "member_total" integer, "vote_total" integer, "yea" integer, "nay" integer, "abstain" integer, "absent" integer, CONSTRAINT "roll_calls_pkey" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "roll_calls_age_date_idx" ON "roll_calls"  ("age", "proc_date") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "roll_calls_bill_kind_uq" ON "roll_calls"  ("bill_id", "kind") `,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."vote_choice" AS ENUM('yea', 'nay', 'abstain', 'absent')`,
    );
    await queryRunner.query(
      `CREATE TABLE "votes" ("roll_call_id" integer NOT NULL, "mona_cd" text NOT NULL, "choice" "public"."vote_choice" NOT NULL, "party_id_at_vote" integer, "api_party_name" text, CONSTRAINT "votes_roll_call_id_mona_cd_pk" PRIMARY KEY ("roll_call_id", "mona_cd"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "votes_member_idx" ON "votes"  ("mona_cd") `,
    );
    await queryRunner.query(
      `CREATE TABLE "models" ("model_id" text NOT NULL, "kind" text NOT NULL, "age" smallint NOT NULL, "variant" text NOT NULL, "params" jsonb NOT NULL, "fit" jsonb NOT NULL, "is_public" boolean NOT NULL DEFAULT false, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL, CONSTRAINT "models_pkey" PRIMARY KEY ("model_id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "ideal_points" ("model_id" text NOT NULL, "mona_cd" text NOT NULL, "dim1" real, "dim2" real, "se1" real, "se2" real, "n_votes" integer NOT NULL, CONSTRAINT "ideal_points_model_id_mona_cd_pk" PRIMARY KEY ("model_id", "mona_cd"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "roll_call_cutlines" ("model_id" text NOT NULL, "roll_call_id" integer NOT NULL, "midpoint1" real NOT NULL, "spread1" real NOT NULL, "midpoint2" real NOT NULL, "spread2" real NOT NULL, "pre" real, "correct" integer NOT NULL, "wrong" integer NOT NULL, CONSTRAINT "roll_call_cutlines_model_id_roll_call_id_pk" PRIMARY KEY ("model_id", "roll_call_id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "roll_call_cutlines_rc_idx" ON "roll_call_cutlines"  ("roll_call_id") `,
    );
    await queryRunner.query(
      `ALTER TABLE "bills" ADD CONSTRAINT "bills_age_assemblies_age_fk" FOREIGN KEY ("age") REFERENCES "assemblies"("age") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "committees" ADD CONSTRAINT "committees_age_assemblies_age_fk" FOREIGN KEY ("age") REFERENCES "assemblies"("age") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "committee_members" ADD CONSTRAINT "committee_members_committee_id_committees_committee_id_fk" FOREIGN KEY ("committee_id") REFERENCES "committees"("committee_id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "committee_bills" ADD CONSTRAINT "committee_bills_age_assemblies_age_fk" FOREIGN KEY ("age") REFERENCES "assemblies"("age") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "districts" ADD CONSTRAINT "districts_age_assemblies_age_fk" FOREIGN KEY ("age") REFERENCES "assemblies"("age") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "dong_districts" ADD CONSTRAINT "dong_districts_code_dongs_code_fk" FOREIGN KEY ("code") REFERENCES "dongs"("code") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "member_terms" ADD CONSTRAINT "member_terms_mona_cd_members_mona_cd_fk" FOREIGN KEY ("mona_cd") REFERENCES "members"("mona_cd") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "member_terms" ADD CONSTRAINT "member_terms_age_assemblies_age_fk" FOREIGN KEY ("age") REFERENCES "assemblies"("age") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "member_terms" ADD CONSTRAINT "member_terms_elected_party_id_parties_id_fk" FOREIGN KEY ("elected_party_id") REFERENCES "parties"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "party_lineage" ADD CONSTRAINT "party_lineage_from_party_id_parties_id_fk" FOREIGN KEY ("from_party_id") REFERENCES "parties"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "party_lineage" ADD CONSTRAINT "party_lineage_to_party_id_parties_id_fk" FOREIGN KEY ("to_party_id") REFERENCES "parties"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "party_memberships" ADD CONSTRAINT "party_memberships_mona_cd_members_mona_cd_fk" FOREIGN KEY ("mona_cd") REFERENCES "members"("mona_cd") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "party_memberships" ADD CONSTRAINT "party_memberships_party_id_parties_id_fk" FOREIGN KEY ("party_id") REFERENCES "parties"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "party_memberships" ADD CONSTRAINT "party_memberships_age_assemblies_age_fk" FOREIGN KEY ("age") REFERENCES "assemblies"("age") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "roll_calls" ADD CONSTRAINT "roll_calls_bill_id_bills_bill_id_fk" FOREIGN KEY ("bill_id") REFERENCES "bills"("bill_id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "roll_calls" ADD CONSTRAINT "roll_calls_age_assemblies_age_fk" FOREIGN KEY ("age") REFERENCES "assemblies"("age") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "votes" ADD CONSTRAINT "votes_roll_call_id_roll_calls_id_fk" FOREIGN KEY ("roll_call_id") REFERENCES "roll_calls"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "votes" ADD CONSTRAINT "votes_mona_cd_members_mona_cd_fk" FOREIGN KEY ("mona_cd") REFERENCES "members"("mona_cd") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "votes" ADD CONSTRAINT "votes_party_id_at_vote_parties_id_fk" FOREIGN KEY ("party_id_at_vote") REFERENCES "parties"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "models" ADD CONSTRAINT "models_age_assemblies_age_fk" FOREIGN KEY ("age") REFERENCES "assemblies"("age") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "ideal_points" ADD CONSTRAINT "ideal_points_model_id_models_model_id_fk" FOREIGN KEY ("model_id") REFERENCES "models"("model_id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "ideal_points" ADD CONSTRAINT "ideal_points_mona_cd_members_mona_cd_fk" FOREIGN KEY ("mona_cd") REFERENCES "members"("mona_cd") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "roll_call_cutlines" ADD CONSTRAINT "roll_call_cutlines_model_id_models_model_id_fk" FOREIGN KEY ("model_id") REFERENCES "models"("model_id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "roll_call_cutlines" ADD CONSTRAINT "roll_call_cutlines_roll_call_id_roll_calls_id_fk" FOREIGN KEY ("roll_call_id") REFERENCES "roll_calls"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(`CREATE MATERIALIZED VIEW "mv_party_roll_call" AS 
SELECT
  v.roll_call_id,
  rc.age,
  v.party_id_at_vote AS party_id,
  count(*)::int AS members,
  count(*) FILTER (WHERE v.choice = 'yea')::int AS yea,
  count(*) FILTER (WHERE v.choice = 'nay')::int AS nay,
  count(*) FILTER (WHERE v.choice = 'abstain')::int AS abstain,
  count(*) FILTER (WHERE v.choice = 'absent')::int AS absent,
  CASE
    WHEN count(*) FILTER (WHERE v.choice = 'yea') > count(*) FILTER (WHERE v.choice = 'nay') THEN 'yea'
    WHEN count(*) FILTER (WHERE v.choice = 'nay') > count(*) FILTER (WHERE v.choice = 'yea') THEN 'nay'
  END AS majority
FROM votes v
JOIN roll_calls rc ON rc.id = v.roll_call_id
WHERE v.party_id_at_vote IS NOT NULL
GROUP BY v.roll_call_id, rc.age, v.party_id_at_vote`);
    await queryRunner.query(
      `INSERT INTO "typeorm_metadata"("database", "schema", "table", "type", "name", "value") VALUES (DEFAULT, $1, DEFAULT, $2, $3, $4)`,
      [
        'public',
        'MATERIALIZED_VIEW',
        'mv_party_roll_call',
        "SELECT\n  v.roll_call_id,\n  rc.age,\n  v.party_id_at_vote AS party_id,\n  count(*)::int AS members,\n  count(*) FILTER (WHERE v.choice = 'yea')::int AS yea,\n  count(*) FILTER (WHERE v.choice = 'nay')::int AS nay,\n  count(*) FILTER (WHERE v.choice = 'abstain')::int AS abstain,\n  count(*) FILTER (WHERE v.choice = 'absent')::int AS absent,\n  CASE\n    WHEN count(*) FILTER (WHERE v.choice = 'yea') > count(*) FILTER (WHERE v.choice = 'nay') THEN 'yea'\n    WHEN count(*) FILTER (WHERE v.choice = 'nay') > count(*) FILTER (WHERE v.choice = 'yea') THEN 'nay'\n  END AS majority\nFROM votes v\nJOIN roll_calls rc ON rc.id = v.roll_call_id\nWHERE v.party_id_at_vote IS NOT NULL\nGROUP BY v.roll_call_id, rc.age, v.party_id_at_vote",
      ],
    );
    await queryRunner.query(`CREATE MATERIALIZED VIEW "mv_roll_call_summary" AS 
SELECT
  rc.id AS roll_call_id,
  rc.age,
  count(*) FILTER (WHERE v.choice = 'yea')::int AS yea,
  count(*) FILTER (WHERE v.choice = 'nay')::int AS nay,
  count(*) FILTER (WHERE v.choice = 'abstain')::int AS abstain,
  count(*) FILTER (WHERE v.choice = 'absent')::int AS absent,
  COALESCE((
    SELECT count(DISTINCT p.majority) > 1
    FROM mv_party_roll_call p
    WHERE p.roll_call_id = rc.id AND p.majority IS NOT NULL AND (p.yea + p.nay) >= 10
  ), false) AS party_split
FROM roll_calls rc
LEFT JOIN votes v ON v.roll_call_id = rc.id
GROUP BY rc.id, rc.age`);
    await queryRunner.query(
      `INSERT INTO "typeorm_metadata"("database", "schema", "table", "type", "name", "value") VALUES (DEFAULT, $1, DEFAULT, $2, $3, $4)`,
      [
        'public',
        'MATERIALIZED_VIEW',
        'mv_roll_call_summary',
        "SELECT\n  rc.id AS roll_call_id,\n  rc.age,\n  count(*) FILTER (WHERE v.choice = 'yea')::int AS yea,\n  count(*) FILTER (WHERE v.choice = 'nay')::int AS nay,\n  count(*) FILTER (WHERE v.choice = 'abstain')::int AS abstain,\n  count(*) FILTER (WHERE v.choice = 'absent')::int AS absent,\n  COALESCE((\n    SELECT count(DISTINCT p.majority) > 1\n    FROM mv_party_roll_call p\n    WHERE p.roll_call_id = rc.id AND p.majority IS NOT NULL AND (p.yea + p.nay) >= 10\n  ), false) AS party_split\nFROM roll_calls rc\nLEFT JOIN votes v ON v.roll_call_id = rc.id\nGROUP BY rc.id, rc.age",
      ],
    );
    await queryRunner.query(`CREATE MATERIALIZED VIEW "mv_member_stats" AS 
SELECT
  v.mona_cd,
  rc.age,
  count(*)::int AS total,
  count(*) FILTER (WHERE v.choice = 'yea')::int AS yea,
  count(*) FILTER (WHERE v.choice = 'nay')::int AS nay,
  count(*) FILTER (WHERE v.choice = 'abstain')::int AS abstain,
  count(*) FILTER (WHERE v.choice = 'absent')::int AS absent,
  count(*) FILTER (
    WHERE v.choice IN ('yea', 'nay') AND p.majority IS NOT NULL AND pt.key <> '무소속'
  )::int AS deviation_base,
  count(*) FILTER (
    WHERE v.choice IN ('yea', 'nay') AND p.majority IS NOT NULL AND pt.key <> '무소속'
      AND v.choice::text <> p.majority
  )::int AS deviations
FROM votes v
JOIN roll_calls rc ON rc.id = v.roll_call_id
LEFT JOIN mv_party_roll_call p ON p.roll_call_id = v.roll_call_id AND p.party_id = v.party_id_at_vote
LEFT JOIN parties pt ON pt.id = v.party_id_at_vote
GROUP BY v.mona_cd, rc.age`);
    await queryRunner.query(
      `INSERT INTO "typeorm_metadata"("database", "schema", "table", "type", "name", "value") VALUES (DEFAULT, $1, DEFAULT, $2, $3, $4)`,
      [
        'public',
        'MATERIALIZED_VIEW',
        'mv_member_stats',
        "SELECT\n  v.mona_cd,\n  rc.age,\n  count(*)::int AS total,\n  count(*) FILTER (WHERE v.choice = 'yea')::int AS yea,\n  count(*) FILTER (WHERE v.choice = 'nay')::int AS nay,\n  count(*) FILTER (WHERE v.choice = 'abstain')::int AS abstain,\n  count(*) FILTER (WHERE v.choice = 'absent')::int AS absent,\n  count(*) FILTER (\n    WHERE v.choice IN ('yea', 'nay') AND p.majority IS NOT NULL AND pt.key <> '무소속'\n  )::int AS deviation_base,\n  count(*) FILTER (\n    WHERE v.choice IN ('yea', 'nay') AND p.majority IS NOT NULL AND pt.key <> '무소속'\n      AND v.choice::text <> p.majority\n  )::int AS deviations\nFROM votes v\nJOIN roll_calls rc ON rc.id = v.roll_call_id\nLEFT JOIN mv_party_roll_call p ON p.roll_call_id = v.roll_call_id AND p.party_id = v.party_id_at_vote\nLEFT JOIN parties pt ON pt.id = v.party_id_at_vote\nGROUP BY v.mona_cd, rc.age",
      ],
    );
    await queryRunner.query(`CREATE MATERIALIZED VIEW "mv_party_boycott" AS 
SELECT
  p.roll_call_id,
  p.age,
  p.party_id,
  p.members,
  p.absent,
  (s.yea + s.nay + s.abstain + s.absent - p.members)::int AS others,
  (s.absent - p.absent)::int AS others_absent,
  (
    p.members >= 5
    AND p.absent * 10 >= p.members * 8
    AND (s.absent - p.absent) * 10 < (s.yea + s.nay + s.abstain + s.absent - p.members) * 3
  ) AS is_boycott
FROM mv_party_roll_call p
JOIN mv_roll_call_summary s ON s.roll_call_id = p.roll_call_id
JOIN parties pt ON pt.id = p.party_id
WHERE pt.key <> '무소속'`);
    await queryRunner.query(
      `INSERT INTO "typeorm_metadata"("database", "schema", "table", "type", "name", "value") VALUES (DEFAULT, $1, DEFAULT, $2, $3, $4)`,
      [
        'public',
        'MATERIALIZED_VIEW',
        'mv_party_boycott',
        "SELECT\n  p.roll_call_id,\n  p.age,\n  p.party_id,\n  p.members,\n  p.absent,\n  (s.yea + s.nay + s.abstain + s.absent - p.members)::int AS others,\n  (s.absent - p.absent)::int AS others_absent,\n  (\n    p.members >= 5\n    AND p.absent * 10 >= p.members * 8\n    AND (s.absent - p.absent) * 10 < (s.yea + s.nay + s.abstain + s.absent - p.members) * 3\n  ) AS is_boycott\nFROM mv_party_roll_call p\nJOIN mv_roll_call_summary s ON s.roll_call_id = p.roll_call_id\nJOIN parties pt ON pt.id = p.party_id\nWHERE pt.key <> '무소속'",
      ],
    );
    await queryRunner.query(`CREATE MATERIALIZED VIEW "mv_contested_roll_calls" AS 
SELECT roll_call_id, age, reasons
FROM (
  SELECT
    s.roll_call_id,
    s.age,
    array_remove(ARRAY[
      CASE WHEN s.yea + s.nay + s.abstain > 0 AND (s.nay + s.abstain) * 10 >= (s.yea + s.nay + s.abstain) THEN 'dissent' END,
      CASE WHEN s.party_split THEN 'party_split' END,
      CASE WHEN EXISTS (
        SELECT 1 FROM mv_party_boycott b WHERE b.roll_call_id = s.roll_call_id AND b.is_boycott
      ) THEN 'boycott' END
    ], NULL) AS reasons
  FROM mv_roll_call_summary s
) x
WHERE cardinality(reasons) > 0`);
    await queryRunner.query(
      `INSERT INTO "typeorm_metadata"("database", "schema", "table", "type", "name", "value") VALUES (DEFAULT, $1, DEFAULT, $2, $3, $4)`,
      [
        'public',
        'MATERIALIZED_VIEW',
        'mv_contested_roll_calls',
        "SELECT roll_call_id, age, reasons\nFROM (\n  SELECT\n    s.roll_call_id,\n    s.age,\n    array_remove(ARRAY[\n      CASE WHEN s.yea + s.nay + s.abstain > 0 AND (s.nay + s.abstain) * 10 >= (s.yea + s.nay + s.abstain) THEN 'dissent' END,\n      CASE WHEN s.party_split THEN 'party_split' END,\n      CASE WHEN EXISTS (\n        SELECT 1 FROM mv_party_boycott b WHERE b.roll_call_id = s.roll_call_id AND b.is_boycott\n      ) THEN 'boycott' END\n    ], NULL) AS reasons\n  FROM mv_roll_call_summary s\n) x\nWHERE cardinality(reasons) > 0",
      ],
    );
    await queryRunner.query(
      `CREATE INDEX "mv_party_roll_call_party" ON "mv_party_roll_call"  ("party_id", "age") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "mv_party_roll_call_pk" ON "mv_party_roll_call"  ("roll_call_id", "party_id") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "mv_roll_call_summary_pk" ON "mv_roll_call_summary"  ("roll_call_id") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "mv_member_stats_pk" ON "mv_member_stats"  ("mona_cd", "age") `,
    );
    await queryRunner.query(
      `CREATE INDEX "mv_party_boycott_flag" ON "mv_party_boycott"  ("age", "party_id") WHERE is_boycott`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "mv_party_boycott_pk" ON "mv_party_boycott"  ("roll_call_id", "party_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "mv_contested_roll_calls_age" ON "mv_contested_roll_calls"  ("age") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "mv_contested_roll_calls_pk" ON "mv_contested_roll_calls"  ("roll_call_id") `,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "public"."mv_contested_roll_calls_pk"`);
    await queryRunner.query(
      `DROP INDEX "public"."mv_contested_roll_calls_age"`,
    );
    await queryRunner.query(`DROP INDEX "public"."mv_party_boycott_pk"`);
    await queryRunner.query(`DROP INDEX "public"."mv_party_boycott_flag"`);
    await queryRunner.query(`DROP INDEX "public"."mv_member_stats_pk"`);
    await queryRunner.query(`DROP INDEX "public"."mv_roll_call_summary_pk"`);
    await queryRunner.query(`DROP INDEX "public"."mv_party_roll_call_pk"`);
    await queryRunner.query(`DROP INDEX "public"."mv_party_roll_call_party"`);
    await queryRunner.query(
      `DELETE FROM "typeorm_metadata" WHERE "type" = $1 AND "name" = $2 AND "schema" = $3`,
      ['MATERIALIZED_VIEW', 'mv_contested_roll_calls', 'public'],
    );
    await queryRunner.query(`DROP MATERIALIZED VIEW "mv_contested_roll_calls"`);
    await queryRunner.query(
      `DELETE FROM "typeorm_metadata" WHERE "type" = $1 AND "name" = $2 AND "schema" = $3`,
      ['MATERIALIZED_VIEW', 'mv_party_boycott', 'public'],
    );
    await queryRunner.query(`DROP MATERIALIZED VIEW "mv_party_boycott"`);
    await queryRunner.query(
      `DELETE FROM "typeorm_metadata" WHERE "type" = $1 AND "name" = $2 AND "schema" = $3`,
      ['MATERIALIZED_VIEW', 'mv_member_stats', 'public'],
    );
    await queryRunner.query(`DROP MATERIALIZED VIEW "mv_member_stats"`);
    await queryRunner.query(
      `DELETE FROM "typeorm_metadata" WHERE "type" = $1 AND "name" = $2 AND "schema" = $3`,
      ['MATERIALIZED_VIEW', 'mv_roll_call_summary', 'public'],
    );
    await queryRunner.query(`DROP MATERIALIZED VIEW "mv_roll_call_summary"`);
    await queryRunner.query(
      `DELETE FROM "typeorm_metadata" WHERE "type" = $1 AND "name" = $2 AND "schema" = $3`,
      ['MATERIALIZED_VIEW', 'mv_party_roll_call', 'public'],
    );
    await queryRunner.query(`DROP MATERIALIZED VIEW "mv_party_roll_call"`);
    await queryRunner.query(
      `ALTER TABLE "roll_call_cutlines" DROP CONSTRAINT "roll_call_cutlines_roll_call_id_roll_calls_id_fk"`,
    );
    await queryRunner.query(
      `ALTER TABLE "roll_call_cutlines" DROP CONSTRAINT "roll_call_cutlines_model_id_models_model_id_fk"`,
    );
    await queryRunner.query(
      `ALTER TABLE "ideal_points" DROP CONSTRAINT "ideal_points_mona_cd_members_mona_cd_fk"`,
    );
    await queryRunner.query(
      `ALTER TABLE "ideal_points" DROP CONSTRAINT "ideal_points_model_id_models_model_id_fk"`,
    );
    await queryRunner.query(
      `ALTER TABLE "models" DROP CONSTRAINT "models_age_assemblies_age_fk"`,
    );
    await queryRunner.query(
      `ALTER TABLE "votes" DROP CONSTRAINT "votes_party_id_at_vote_parties_id_fk"`,
    );
    await queryRunner.query(
      `ALTER TABLE "votes" DROP CONSTRAINT "votes_mona_cd_members_mona_cd_fk"`,
    );
    await queryRunner.query(
      `ALTER TABLE "votes" DROP CONSTRAINT "votes_roll_call_id_roll_calls_id_fk"`,
    );
    await queryRunner.query(
      `ALTER TABLE "roll_calls" DROP CONSTRAINT "roll_calls_age_assemblies_age_fk"`,
    );
    await queryRunner.query(
      `ALTER TABLE "roll_calls" DROP CONSTRAINT "roll_calls_bill_id_bills_bill_id_fk"`,
    );
    await queryRunner.query(
      `ALTER TABLE "party_memberships" DROP CONSTRAINT "party_memberships_age_assemblies_age_fk"`,
    );
    await queryRunner.query(
      `ALTER TABLE "party_memberships" DROP CONSTRAINT "party_memberships_party_id_parties_id_fk"`,
    );
    await queryRunner.query(
      `ALTER TABLE "party_memberships" DROP CONSTRAINT "party_memberships_mona_cd_members_mona_cd_fk"`,
    );
    await queryRunner.query(
      `ALTER TABLE "party_lineage" DROP CONSTRAINT "party_lineage_to_party_id_parties_id_fk"`,
    );
    await queryRunner.query(
      `ALTER TABLE "party_lineage" DROP CONSTRAINT "party_lineage_from_party_id_parties_id_fk"`,
    );
    await queryRunner.query(
      `ALTER TABLE "member_terms" DROP CONSTRAINT "member_terms_elected_party_id_parties_id_fk"`,
    );
    await queryRunner.query(
      `ALTER TABLE "member_terms" DROP CONSTRAINT "member_terms_age_assemblies_age_fk"`,
    );
    await queryRunner.query(
      `ALTER TABLE "member_terms" DROP CONSTRAINT "member_terms_mona_cd_members_mona_cd_fk"`,
    );
    await queryRunner.query(
      `ALTER TABLE "dong_districts" DROP CONSTRAINT "dong_districts_code_dongs_code_fk"`,
    );
    await queryRunner.query(
      `ALTER TABLE "districts" DROP CONSTRAINT "districts_age_assemblies_age_fk"`,
    );
    await queryRunner.query(
      `ALTER TABLE "committee_bills" DROP CONSTRAINT "committee_bills_age_assemblies_age_fk"`,
    );
    await queryRunner.query(
      `ALTER TABLE "committee_members" DROP CONSTRAINT "committee_members_committee_id_committees_committee_id_fk"`,
    );
    await queryRunner.query(
      `ALTER TABLE "committees" DROP CONSTRAINT "committees_age_assemblies_age_fk"`,
    );
    await queryRunner.query(
      `ALTER TABLE "bills" DROP CONSTRAINT "bills_age_assemblies_age_fk"`,
    );
    await queryRunner.query(`DROP INDEX "public"."roll_call_cutlines_rc_idx"`);
    await queryRunner.query(`DROP TABLE "roll_call_cutlines"`);
    await queryRunner.query(`DROP TABLE "ideal_points"`);
    await queryRunner.query(`DROP TABLE "models"`);
    await queryRunner.query(`DROP INDEX "public"."votes_member_idx"`);
    await queryRunner.query(`DROP TABLE "votes"`);
    await queryRunner.query(`DROP TYPE "public"."vote_choice"`);
    await queryRunner.query(`DROP INDEX "public"."roll_calls_bill_kind_uq"`);
    await queryRunner.query(`DROP INDEX "public"."roll_calls_age_date_idx"`);
    await queryRunner.query(`DROP TABLE "roll_calls"`);
    await queryRunner.query(`DROP INDEX "public"."raw_responses_service_idx"`);
    await queryRunner.query(`DROP TABLE "raw_responses"`);
    await queryRunner.query(
      `DROP INDEX "public"."party_memberships_member_idx"`,
    );
    await queryRunner.query(`DROP TABLE "party_memberships"`);
    await queryRunner.query(`DROP TABLE "party_lineage"`);
    await queryRunner.query(`DROP TABLE "member_terms"`);
    await queryRunner.query(`DROP TABLE "parties"`);
    await queryRunner.query(`DROP TABLE "members"`);
    await queryRunner.query(
      `DROP INDEX "public"."dong_districts_age_district_idx"`,
    );
    await queryRunner.query(`DROP TABLE "dong_districts"`);
    await queryRunner.query(`DROP INDEX "public"."dongs_sido_sigungu_idx"`);
    await queryRunner.query(`DROP TABLE "dongs"`);
    await queryRunner.query(`DROP TABLE "districts"`);
    await queryRunner.query(`DROP TABLE "bill_details"`);
    await queryRunner.query(
      `DROP INDEX "public"."committee_bills_committee_idx"`,
    );
    await queryRunner.query(`DROP TABLE "committee_bills"`);
    await queryRunner.query(`DROP INDEX "public"."committee_members_mona_idx"`);
    await queryRunner.query(`DROP TABLE "committee_members"`);
    await queryRunner.query(`DROP TABLE "committees"`);
    await queryRunner.query(`DROP INDEX "public"."bills_age_idx"`);
    await queryRunner.query(`DROP TABLE "bills"`);
    await queryRunner.query(`DROP TABLE "assemblies"`);
  }
}
