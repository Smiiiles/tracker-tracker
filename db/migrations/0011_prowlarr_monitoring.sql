-- 0011_prowlarr_monitoring.sql
-- Upstream's read-only Prowlarr indexer monitoring, and the removal of PTPImg.
-- Not related to the Prowlarr import columns from 0004, which stay unmodeled.

CREATE TABLE "prowlarr_instances" (
  "id" serial PRIMARY KEY NOT NULL,
  "name" varchar(100) NOT NULL,
  "url" text NOT NULL,
  "encrypted_api_key" text,
  "enabled" boolean DEFAULT true NOT NULL,
  "last_polled_at" timestamp,
  "indexers_read_at" timestamp,
  "stats_read_at" timestamp,
  "stats_attempted_at" timestamp,
  "stats_7d_read_at" timestamp,
  "last_error" text,
  "error_since" timestamp,
  "version" varchar(50),
  "created_at" timestamp DEFAULT now() NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE "prowlarr_indexers" (
  "id" serial PRIMARY KEY NOT NULL,
  "instance_id" integer NOT NULL,
  "indexer_id" integer NOT NULL,
  "name" varchar(255) NOT NULL,
  "enabled" boolean DEFAULT true NOT NULL,
  "hosts" text[] DEFAULT '{}' NOT NULL,
  "disabled_till" timestamp,
  "most_recent_failure" timestamp,
  "initial_failure" timestamp,
  "stats_24h" jsonb,
  "stats_7d" jsonb,
  "checked_at" timestamp NOT NULL
);

ALTER TABLE "prowlarr_indexers" ADD CONSTRAINT "prowlarr_indexers_instance_id_prowlarr_instances_id_fk" FOREIGN KEY ("instance_id") REFERENCES "public"."prowlarr_instances"("id") ON DELETE cascade ON UPDATE no action;
CREATE UNIQUE INDEX "uq_prowlarr_indexer" ON "prowlarr_indexers" ("instance_id", "indexer_id");

ALTER TABLE "trackers" ADD COLUMN "prowlarr_instance_id" integer;
ALTER TABLE "trackers" ADD COLUMN "prowlarr_indexer_id" integer;
ALTER TABLE "trackers" ADD COLUMN "prowlarr_opt_out" boolean DEFAULT false NOT NULL;
ALTER TABLE "trackers" ADD CONSTRAINT "trackers_prowlarr_instance_id_prowlarr_instances_id_fk" FOREIGN KEY ("prowlarr_instance_id") REFERENCES "public"."prowlarr_instances"("id") ON DELETE set null ON UPDATE no action;

-- PTPImg shut down. Its stored key is dropped rather than left as an unused secret.
ALTER TABLE "app_settings" DROP COLUMN IF EXISTS "encrypted_ptpimg_api_key";
