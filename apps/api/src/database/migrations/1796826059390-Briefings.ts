import { MigrationInterface, QueryRunner } from 'typeorm';

export class Briefings1796826059390 implements MigrationInterface {
  name = 'Briefings1796826059390';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TYPE "public"."briefing_status" AS ENUM('collected', 'draft', 'published')`,
    );
    await queryRunner.query(
      `CREATE TABLE "briefings" ("week" text NOT NULL, "from_date" date NOT NULL, "to_date" date NOT NULL, "status" "public"."briefing_status" NOT NULL DEFAULT 'collected', "data" jsonb NOT NULL, "title" text, "summary" text, "body" text, "published_on" date, "authors" text array NOT NULL DEFAULT '{}', "drafted_by" text, "corrections" jsonb NOT NULL DEFAULT '[]', "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "briefings_pkey" PRIMARY KEY ("week"))`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "briefings"`);
    await queryRunner.query(`DROP TYPE "public"."briefing_status"`);
  }
}
