import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_resources_audience" AS ENUM('healthcare', 'innovators', 'implementors', 'families');
  CREATE TYPE "public"."enum__resources_v_version_audience" AS ENUM('healthcare', 'innovators', 'implementors', 'families');
  CREATE TYPE "public"."enum_content_types_icon" AS ENUM('document', 'spreadsheet', 'slides', 'video', 'link', 'publication', 'module', 'job-aid', 'poster', 'scenario', 'guideline', 'course', 'form', 'dashboard', 'toolkit');
  CREATE TABLE "resources_audience" (
  	"order" integer NOT NULL,
  	"parent_id" integer NOT NULL,
  	"value" "enum_resources_audience",
  	"id" serial PRIMARY KEY NOT NULL
  );
  
  CREATE TABLE "_resources_v_version_audience" (
  	"order" integer NOT NULL,
  	"parent_id" integer NOT NULL,
  	"value" "enum__resources_v_version_audience",
  	"id" serial PRIMARY KEY NOT NULL
  );
  
  CREATE TABLE "content_types" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"_order" varchar,
  	"title" varchar NOT NULL,
  	"slug" varchar NOT NULL,
  	"icon" "enum_content_types_icon" DEFAULT 'document' NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"deleted_at" timestamp(3) with time zone
  );
  
  ALTER TABLE "resources" ADD COLUMN "content_type_id" integer;
  ALTER TABLE "_resources_v" ADD COLUMN "version_content_type_id" integer;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "content_types_id" integer;
  ALTER TABLE "resources_audience" ADD CONSTRAINT "resources_audience_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."resources"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_resources_v_version_audience" ADD CONSTRAINT "_resources_v_version_audience_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."_resources_v"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "resources_audience_order_idx" ON "resources_audience" USING btree ("order");
  CREATE INDEX "resources_audience_parent_idx" ON "resources_audience" USING btree ("parent_id");
  CREATE INDEX "resources_audience_value_idx" ON "resources_audience" USING btree ("value");
  CREATE INDEX "_resources_v_version_audience_order_idx" ON "_resources_v_version_audience" USING btree ("order");
  CREATE INDEX "_resources_v_version_audience_parent_idx" ON "_resources_v_version_audience" USING btree ("parent_id");
  CREATE INDEX "_resources_v_version_audience_value_idx" ON "_resources_v_version_audience" USING btree ("value");
  CREATE INDEX "content_types__order_idx" ON "content_types" USING btree ("_order");
  CREATE UNIQUE INDEX "content_types_title_idx" ON "content_types" USING btree ("title");
  CREATE UNIQUE INDEX "content_types_slug_idx" ON "content_types" USING btree ("slug");
  CREATE INDEX "content_types_updated_at_idx" ON "content_types" USING btree ("updated_at");
  CREATE INDEX "content_types_created_at_idx" ON "content_types" USING btree ("created_at");
  CREATE INDEX "content_types_deleted_at_idx" ON "content_types" USING btree ("deleted_at");
  ALTER TABLE "resources" ADD CONSTRAINT "resources_content_type_id_content_types_id_fk" FOREIGN KEY ("content_type_id") REFERENCES "public"."content_types"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_resources_v" ADD CONSTRAINT "_resources_v_version_content_type_id_content_types_id_fk" FOREIGN KEY ("version_content_type_id") REFERENCES "public"."content_types"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_content_types_fk" FOREIGN KEY ("content_types_id") REFERENCES "public"."content_types"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "resources_content_type_idx" ON "resources" USING btree ("content_type_id");
  CREATE INDEX "_resources_v_version_version_content_type_idx" ON "_resources_v" USING btree ("version_content_type_id");
  CREATE INDEX "payload_locked_documents_rels_content_types_id_idx" ON "payload_locked_documents_rels" USING btree ("content_types_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "resources_audience" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_resources_v_version_audience" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "content_types" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "resources_audience" CASCADE;
  DROP TABLE "_resources_v_version_audience" CASCADE;
  DROP TABLE "content_types" CASCADE;
  ALTER TABLE "resources" DROP CONSTRAINT "resources_content_type_id_content_types_id_fk";
  
  ALTER TABLE "_resources_v" DROP CONSTRAINT "_resources_v_version_content_type_id_content_types_id_fk";
  
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_content_types_fk";
  
  DROP INDEX "resources_content_type_idx";
  DROP INDEX "_resources_v_version_version_content_type_idx";
  DROP INDEX "payload_locked_documents_rels_content_types_id_idx";
  ALTER TABLE "resources" DROP COLUMN "content_type_id";
  ALTER TABLE "_resources_v" DROP COLUMN "version_content_type_id";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "content_types_id";
  DROP TYPE "public"."enum_resources_audience";
  DROP TYPE "public"."enum__resources_v_version_audience";
  DROP TYPE "public"."enum_content_types_icon";`)
}
