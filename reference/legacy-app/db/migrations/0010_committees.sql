CREATE TABLE "committee_bills" (
	"bill_id" text PRIMARY KEY NOT NULL,
	"age" smallint NOT NULL,
	"bill_no" text,
	"name" text NOT NULL,
	"proposer" text,
	"proposer_kind" text,
	"proposed_at" date,
	"committee_id" text,
	"committee_name" text,
	"status" text NOT NULL,
	"referred_at" date,
	"committee_processed_at" date,
	"committee_result" text,
	"processed_at" date,
	"result" text,
	"detail_url" text
);
--> statement-breakpoint
CREATE TABLE "committee_members" (
	"committee_id" text NOT NULL,
	"mona_cd" text NOT NULL,
	"name" text NOT NULL,
	"role" text NOT NULL,
	"party_name" text,
	CONSTRAINT "committee_members_committee_id_mona_cd_pk" PRIMARY KEY("committee_id","mona_cd")
);
--> statement-breakpoint
CREATE TABLE "committees" (
	"committee_id" text PRIMARY KEY NOT NULL,
	"age" smallint NOT NULL,
	"name" text NOT NULL,
	"kind" text NOT NULL,
	"sort" integer NOT NULL,
	"seats_limit" integer,
	"seats_current" integer,
	"fetched_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "committee_bills" ADD CONSTRAINT "committee_bills_age_assemblies_age_fk" FOREIGN KEY ("age") REFERENCES "public"."assemblies"("age") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "committee_members" ADD CONSTRAINT "committee_members_committee_id_committees_committee_id_fk" FOREIGN KEY ("committee_id") REFERENCES "public"."committees"("committee_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "committees" ADD CONSTRAINT "committees_age_assemblies_age_fk" FOREIGN KEY ("age") REFERENCES "public"."assemblies"("age") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "committee_bills_committee_idx" ON "committee_bills" USING btree ("committee_id","status");--> statement-breakpoint
CREATE INDEX "committee_members_mona_idx" ON "committee_members" USING btree ("mona_cd");