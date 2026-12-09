CREATE TYPE "public"."vote_choice" AS ENUM('yea', 'nay', 'abstain', 'absent');--> statement-breakpoint
CREATE TABLE "assemblies" (
	"age" smallint PRIMARY KEY NOT NULL,
	"unit_cd" text NOT NULL,
	"start_date" date NOT NULL,
	"end_date" date
);
--> statement-breakpoint
CREATE TABLE "bills" (
	"bill_id" text PRIMARY KEY NOT NULL,
	"age" smallint NOT NULL,
	"bill_no" text,
	"name" text NOT NULL,
	"kind" text,
	"committee" text,
	"proposer" text,
	"proposed_at" date,
	"proc_result" text,
	"detail_url" text
);
--> statement-breakpoint
CREATE TABLE "member_terms" (
	"mona_cd" text NOT NULL,
	"age" smallint NOT NULL,
	"district" text,
	"elect_type" text,
	"elected_party_id" integer,
	"reelection" text,
	"term_start" date,
	"term_end" date,
	CONSTRAINT "member_terms_mona_cd_age_pk" PRIMARY KEY("mona_cd","age")
);
--> statement-breakpoint
CREATE TABLE "members" (
	"mona_cd" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"name_hanja" text,
	"name_en" text,
	"birth_date" date,
	"sex" text
);
--> statement-breakpoint
CREATE TABLE "parties" (
	"id" serial PRIMARY KEY NOT NULL,
	"key" text NOT NULL,
	"name" text NOT NULL,
	"short_name" text,
	"color" text,
	"founded" date,
	"dissolved" date,
	CONSTRAINT "parties_key_unique" UNIQUE("key")
);
--> statement-breakpoint
CREATE TABLE "party_lineage" (
	"from_party_id" integer NOT NULL,
	"to_party_id" integer NOT NULL,
	"date" date NOT NULL,
	"kind" text NOT NULL,
	"source_url" text,
	CONSTRAINT "party_lineage_from_party_id_to_party_id_date_pk" PRIMARY KEY("from_party_id","to_party_id","date")
);
--> statement-breakpoint
CREATE TABLE "party_memberships" (
	"id" serial PRIMARY KEY NOT NULL,
	"mona_cd" text NOT NULL,
	"party_id" integer NOT NULL,
	"start_date" date NOT NULL,
	"end_date" date,
	"source" text NOT NULL,
	"source_url" text
);
--> statement-breakpoint
CREATE TABLE "raw_responses" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"service" text NOT NULL,
	"params" jsonb NOT NULL,
	"body" jsonb NOT NULL,
	"fetched_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "roll_calls" (
	"id" serial PRIMARY KEY NOT NULL,
	"bill_id" text NOT NULL,
	"age" smallint NOT NULL,
	"kind" text DEFAULT '본회의' NOT NULL,
	"voted_at" timestamp with time zone,
	"proc_date" date,
	"session_cd" integer,
	"currents_cd" integer,
	"result" text,
	"member_total" integer,
	"vote_total" integer,
	"yea" integer,
	"nay" integer,
	"abstain" integer,
	"absent" integer
);
--> statement-breakpoint
CREATE TABLE "votes" (
	"roll_call_id" integer NOT NULL,
	"mona_cd" text NOT NULL,
	"choice" "vote_choice" NOT NULL,
	"party_id_at_vote" integer,
	"api_party_name" text,
	CONSTRAINT "votes_roll_call_id_mona_cd_pk" PRIMARY KEY("roll_call_id","mona_cd")
);
--> statement-breakpoint
ALTER TABLE "bills" ADD CONSTRAINT "bills_age_assemblies_age_fk" FOREIGN KEY ("age") REFERENCES "public"."assemblies"("age") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_terms" ADD CONSTRAINT "member_terms_mona_cd_members_mona_cd_fk" FOREIGN KEY ("mona_cd") REFERENCES "public"."members"("mona_cd") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_terms" ADD CONSTRAINT "member_terms_age_assemblies_age_fk" FOREIGN KEY ("age") REFERENCES "public"."assemblies"("age") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_terms" ADD CONSTRAINT "member_terms_elected_party_id_parties_id_fk" FOREIGN KEY ("elected_party_id") REFERENCES "public"."parties"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "party_lineage" ADD CONSTRAINT "party_lineage_from_party_id_parties_id_fk" FOREIGN KEY ("from_party_id") REFERENCES "public"."parties"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "party_lineage" ADD CONSTRAINT "party_lineage_to_party_id_parties_id_fk" FOREIGN KEY ("to_party_id") REFERENCES "public"."parties"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "party_memberships" ADD CONSTRAINT "party_memberships_mona_cd_members_mona_cd_fk" FOREIGN KEY ("mona_cd") REFERENCES "public"."members"("mona_cd") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "party_memberships" ADD CONSTRAINT "party_memberships_party_id_parties_id_fk" FOREIGN KEY ("party_id") REFERENCES "public"."parties"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "roll_calls" ADD CONSTRAINT "roll_calls_bill_id_bills_bill_id_fk" FOREIGN KEY ("bill_id") REFERENCES "public"."bills"("bill_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "roll_calls" ADD CONSTRAINT "roll_calls_age_assemblies_age_fk" FOREIGN KEY ("age") REFERENCES "public"."assemblies"("age") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "votes" ADD CONSTRAINT "votes_roll_call_id_roll_calls_id_fk" FOREIGN KEY ("roll_call_id") REFERENCES "public"."roll_calls"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "votes" ADD CONSTRAINT "votes_mona_cd_members_mona_cd_fk" FOREIGN KEY ("mona_cd") REFERENCES "public"."members"("mona_cd") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "votes" ADD CONSTRAINT "votes_party_id_at_vote_parties_id_fk" FOREIGN KEY ("party_id_at_vote") REFERENCES "public"."parties"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "bills_age_idx" ON "bills" USING btree ("age");--> statement-breakpoint
CREATE INDEX "party_memberships_member_idx" ON "party_memberships" USING btree ("mona_cd","start_date");--> statement-breakpoint
CREATE INDEX "raw_responses_service_idx" ON "raw_responses" USING btree ("service","fetched_at");--> statement-breakpoint
CREATE UNIQUE INDEX "roll_calls_bill_kind_uq" ON "roll_calls" USING btree ("bill_id","kind");--> statement-breakpoint
CREATE INDEX "roll_calls_age_date_idx" ON "roll_calls" USING btree ("age","proc_date");--> statement-breakpoint
CREATE INDEX "votes_member_idx" ON "votes" USING btree ("mona_cd");