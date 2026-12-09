CREATE TABLE "districts" (
	"age" smallint NOT NULL,
	"district" text NOT NULL,
	"label" text NOT NULL,
	"sido" text NOT NULL,
	"aliases" text[] DEFAULT '{}' NOT NULL,
	CONSTRAINT "districts_age_district_pk" PRIMARY KEY("age","district")
);
--> statement-breakpoint
CREATE TABLE "dong_districts" (
	"code" text NOT NULL,
	"age" smallint NOT NULL,
	"district" text NOT NULL,
	"share" real NOT NULL,
	"partial" boolean DEFAULT false NOT NULL,
	"approx" boolean DEFAULT false NOT NULL,
	CONSTRAINT "dong_districts_code_age_district_pk" PRIMARY KEY("code","age","district")
);
--> statement-breakpoint
CREATE TABLE "dongs" (
	"code" text PRIMARY KEY NOT NULL,
	"sido" text NOT NULL,
	"sigungu" text NOT NULL,
	"emd" text NOT NULL
);
--> statement-breakpoint
ALTER TABLE "districts" ADD CONSTRAINT "districts_age_assemblies_age_fk" FOREIGN KEY ("age") REFERENCES "public"."assemblies"("age") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dong_districts" ADD CONSTRAINT "dong_districts_code_dongs_code_fk" FOREIGN KEY ("code") REFERENCES "public"."dongs"("code") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "dong_districts_age_district_idx" ON "dong_districts" USING btree ("age","district");--> statement-breakpoint
CREATE INDEX "dongs_sido_sigungu_idx" ON "dongs" USING btree ("sido","sigungu");