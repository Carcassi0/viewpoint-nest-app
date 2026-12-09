CREATE TABLE "ideal_points" (
	"model_id" text NOT NULL,
	"mona_cd" text NOT NULL,
	"dim1" real,
	"dim2" real,
	"se1" real,
	"se2" real,
	"n_votes" integer NOT NULL,
	CONSTRAINT "ideal_points_model_id_mona_cd_pk" PRIMARY KEY("model_id","mona_cd")
);
--> statement-breakpoint
CREATE TABLE "models" (
	"model_id" text PRIMARY KEY NOT NULL,
	"kind" text NOT NULL,
	"age" smallint NOT NULL,
	"variant" text NOT NULL,
	"params" jsonb NOT NULL,
	"fit" jsonb NOT NULL,
	"is_public" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "roll_call_cutlines" (
	"model_id" text NOT NULL,
	"roll_call_id" integer NOT NULL,
	"midpoint1" real NOT NULL,
	"spread1" real NOT NULL,
	"midpoint2" real NOT NULL,
	"spread2" real NOT NULL,
	"pre" real,
	"correct" integer NOT NULL,
	"wrong" integer NOT NULL,
	CONSTRAINT "roll_call_cutlines_model_id_roll_call_id_pk" PRIMARY KEY("model_id","roll_call_id")
);
--> statement-breakpoint
ALTER TABLE "ideal_points" ADD CONSTRAINT "ideal_points_model_id_models_model_id_fk" FOREIGN KEY ("model_id") REFERENCES "public"."models"("model_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ideal_points" ADD CONSTRAINT "ideal_points_mona_cd_members_mona_cd_fk" FOREIGN KEY ("mona_cd") REFERENCES "public"."members"("mona_cd") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "models" ADD CONSTRAINT "models_age_assemblies_age_fk" FOREIGN KEY ("age") REFERENCES "public"."assemblies"("age") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "roll_call_cutlines" ADD CONSTRAINT "roll_call_cutlines_model_id_models_model_id_fk" FOREIGN KEY ("model_id") REFERENCES "public"."models"("model_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "roll_call_cutlines" ADD CONSTRAINT "roll_call_cutlines_roll_call_id_roll_calls_id_fk" FOREIGN KEY ("roll_call_id") REFERENCES "public"."roll_calls"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "roll_call_cutlines_rc_idx" ON "roll_call_cutlines" USING btree ("roll_call_id");