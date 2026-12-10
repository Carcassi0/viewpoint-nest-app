import { MigrationInterface, QueryRunner } from 'typeorm';

export class JobsAndAdmin1796908119236 implements MigrationInterface {
  name = 'JobsAndAdmin1796908119236';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TYPE "public"."admin_role" AS ENUM('admin', 'operator', 'editor')`,
    );
    await queryRunner.query(
      `CREATE TABLE "admin_users" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "email" text NOT NULL, "password_hash" text NOT NULL, "roles" "public"."admin_role" array NOT NULL, "disabled" boolean NOT NULL DEFAULT false, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "last_sign_in_at" TIMESTAMP WITH TIME ZONE, CONSTRAINT "admin_users_email_unique" UNIQUE ("email"), CONSTRAINT "admin_users_pkey" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."pipeline_status" AS ENUM('running', 'completed', 'failed')`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."pipeline_trigger" AS ENUM('manual', 'schedule')`,
    );
    await queryRunner.query(
      `CREATE TABLE "pipeline_runs" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "pipeline" text NOT NULL, "run_key" text NOT NULL, "status" "public"."pipeline_status" NOT NULL DEFAULT 'running', "trigger" "public"."pipeline_trigger" NOT NULL, "params" jsonb NOT NULL DEFAULT '{}', "requested_by" text, "error" text, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "finished_at" TIMESTAMP WITH TIME ZONE, CONSTRAINT "pipeline_runs_pipeline_run_key_unique" UNIQUE ("pipeline", "run_key"), CONSTRAINT "pipeline_runs_pkey" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."job_status" AS ENUM('queued', 'running', 'retrying', 'succeeded', 'failed')`,
    );
    await queryRunner.query(
      `CREATE TABLE "job_runs" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "pipeline_run_id" uuid, "step" text NOT NULL, "status" "public"."job_status" NOT NULL DEFAULT 'queued', "attempts" integer NOT NULL DEFAULT '0', "max_attempts" integer NOT NULL, "payload" jsonb NOT NULL DEFAULT '{}', "result" jsonb, "errors" jsonb NOT NULL DEFAULT '[]', "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "started_at" TIMESTAMP WITH TIME ZONE, "finished_at" TIMESTAMP WITH TIME ZONE, CONSTRAINT "job_runs_pipeline_run_id_step_unique" UNIQUE ("pipeline_run_id", "step"), CONSTRAINT "job_runs_pkey" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "job_runs_status_idx" ON "job_runs"  ("status") `,
    );
    await queryRunner.query(
      `ALTER TABLE "job_runs" ADD CONSTRAINT "job_runs_pipeline_run_id_pipeline_runs_id_fk" FOREIGN KEY ("pipeline_run_id") REFERENCES "pipeline_runs"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "job_runs" DROP CONSTRAINT "job_runs_pipeline_run_id_pipeline_runs_id_fk"`,
    );
    await queryRunner.query(`DROP INDEX "public"."job_runs_status_idx"`);
    await queryRunner.query(`DROP TABLE "job_runs"`);
    await queryRunner.query(`DROP TYPE "public"."job_status"`);
    await queryRunner.query(`DROP TABLE "pipeline_runs"`);
    await queryRunner.query(`DROP TYPE "public"."pipeline_trigger"`);
    await queryRunner.query(`DROP TYPE "public"."pipeline_status"`);
    await queryRunner.query(`DROP TABLE "admin_users"`);
    await queryRunner.query(`DROP TYPE "public"."admin_role"`);
  }
}
