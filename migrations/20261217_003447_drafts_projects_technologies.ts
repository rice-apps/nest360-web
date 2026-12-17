import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_projects_status" AS ENUM('draft', 'published');
  CREATE TYPE "public"."enum__projects_v_version_category" AS ENUM('healthcare', 'innovators', 'implementors', 'families', 'dashboards');
  CREATE TYPE "public"."enum__projects_v_version_layout" AS ENUM('list', 'groups');
  CREATE TYPE "public"."enum__projects_v_version_status" AS ENUM('draft', 'published');
  CREATE TYPE "public"."enum_technologies_status" AS ENUM('draft', 'published');
  CREATE TYPE "public"."enum__technologies_v_version_category_of_care" AS ENUM('respiratory', 'thermal', 'hydration', 'jaundice', 'monitoring', 'diagnostics');
  CREATE TYPE "public"."enum__technologies_v_version_status" AS ENUM('draft', 'published');
  CREATE TABLE "_projects_v_version_resource_groups_resources" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"resource_id" integer,
  	"is_new" boolean DEFAULT false,
  	"_uuid" varchar
  );
  
  CREATE TABLE "_projects_v_version_resource_groups" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"title" varchar,
  	"description" varchar,
  	"_uuid" varchar
  );
  
  CREATE TABLE "_projects_v" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"parent_id" integer,
  	"version_title" varchar,
  	"version_slug" varchar,
  	"version_category" "enum__projects_v_version_category",
  	"version_featured_image_id" integer,
  	"version_description" jsonb,
  	"version_tag_id" integer,
  	"version_layout" "enum__projects_v_version_layout" DEFAULT 'list',
  	"version_citation" varchar,
  	"version_updated_at" timestamp(3) with time zone,
  	"version_created_at" timestamp(3) with time zone,
  	"version_deleted_at" timestamp(3) with time zone,
  	"version__status" "enum__projects_v_version_status" DEFAULT 'draft',
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"latest" boolean,
  	"autosave" boolean
  );
  
  CREATE TABLE "_projects_v_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" integer NOT NULL,
  	"path" varchar NOT NULL,
  	"projects_id" integer
  );
  
  CREATE TABLE "_technologies_v_version_qualified_products" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"name" varchar,
  	"regulation" varchar,
  	"image_id" integer,
  	"price" varchar,
  	"consumables" varchar,
  	"power_source" varchar,
  	"voltage" varchar,
  	"warranty" varchar,
  	"product_url" varchar,
  	"_uuid" varchar
  );
  
  CREATE TABLE "_technologies_v_version_resource_groups_resources" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"resource_id" integer,
  	"is_new" boolean DEFAULT false,
  	"_uuid" varchar
  );
  
  CREATE TABLE "_technologies_v_version_resource_groups" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"title" varchar,
  	"description" varchar,
  	"_uuid" varchar
  );
  
  CREATE TABLE "_technologies_v" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"parent_id" integer,
  	"version_title" varchar,
  	"version_slug" varchar,
  	"version_category_of_care" "enum__technologies_v_version_category_of_care",
  	"version_featured_image_id" integer,
  	"version_description" jsonb,
  	"version_purchase_url" varchar DEFAULT 'https://www.hatch-tech.org/',
  	"version_updated_at" timestamp(3) with time zone,
  	"version_created_at" timestamp(3) with time zone,
  	"version_deleted_at" timestamp(3) with time zone,
  	"version__status" "enum__technologies_v_version_status" DEFAULT 'draft',
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"latest" boolean,
  	"autosave" boolean
  );
  
  ALTER TABLE "projects_resource_groups_resources" ALTER COLUMN "resource_id" DROP NOT NULL;
  ALTER TABLE "projects" ALTER COLUMN "title" DROP NOT NULL;
  ALTER TABLE "projects" ALTER COLUMN "slug" DROP NOT NULL;
  ALTER TABLE "projects" ALTER COLUMN "category" DROP NOT NULL;
  ALTER TABLE "projects" ALTER COLUMN "description" DROP NOT NULL;
  ALTER TABLE "projects" ALTER COLUMN "tag_id" DROP NOT NULL;
  ALTER TABLE "projects" ALTER COLUMN "layout" DROP NOT NULL;
  ALTER TABLE "technologies_qualified_products" ALTER COLUMN "name" DROP NOT NULL;
  ALTER TABLE "technologies_resource_groups_resources" ALTER COLUMN "resource_id" DROP NOT NULL;
  ALTER TABLE "technologies" ALTER COLUMN "title" DROP NOT NULL;
  ALTER TABLE "technologies" ALTER COLUMN "slug" DROP NOT NULL;
  ALTER TABLE "technologies" ALTER COLUMN "category_of_care" DROP NOT NULL;
  ALTER TABLE "technologies" ALTER COLUMN "description" DROP NOT NULL;
  ALTER TABLE "projects" ADD COLUMN "_status" "enum_projects_status" DEFAULT 'draft';
  ALTER TABLE "technologies" ADD COLUMN "_status" "enum_technologies_status" DEFAULT 'draft';
  ALTER TABLE "_projects_v_version_resource_groups_resources" ADD CONSTRAINT "_projects_v_version_resource_groups_resources_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_projects_v_version_resource_groups"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_projects_v_version_resource_groups_resources" ADD CONSTRAINT "_projects_v_version_resource_groups_resources_resou_f84aa139_fk" FOREIGN KEY ("resource_id") REFERENCES "public"."resources"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_projects_v_version_resource_groups" ADD CONSTRAINT "_projects_v_version_resource_groups_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_projects_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_projects_v" ADD CONSTRAINT "_projects_v_parent_id_projects_id_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."projects"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_projects_v" ADD CONSTRAINT "_projects_v_version_featured_image_id_media_id_fk" FOREIGN KEY ("version_featured_image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_projects_v" ADD CONSTRAINT "_projects_v_version_tag_id_tags_id_fk" FOREIGN KEY ("version_tag_id") REFERENCES "public"."tags"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_projects_v_rels" ADD CONSTRAINT "_projects_v_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."_projects_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_projects_v_rels" ADD CONSTRAINT "_projects_v_rels_projects_fk" FOREIGN KEY ("projects_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_technologies_v_version_qualified_products" ADD CONSTRAINT "_technologies_v_version_qualified_products_image_id_media_id_fk" FOREIGN KEY ("image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_technologies_v_version_qualified_products" ADD CONSTRAINT "_technologies_v_version_qualified_products_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_technologies_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_technologies_v_version_resource_groups_resources" ADD CONSTRAINT "_technologies_v_version_resource_groups_resources_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_technologies_v_version_resource_groups"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_technologies_v_version_resource_groups_resources" ADD CONSTRAINT "_technologies_v_version_resource_groups_resources_r_4b1b7a0d_fk" FOREIGN KEY ("resource_id") REFERENCES "public"."resources"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_technologies_v_version_resource_groups" ADD CONSTRAINT "_technologies_v_version_resource_groups_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_technologies_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_technologies_v" ADD CONSTRAINT "_technologies_v_parent_id_technologies_id_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."technologies"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_technologies_v" ADD CONSTRAINT "_technologies_v_version_featured_image_id_media_id_fk" FOREIGN KEY ("version_featured_image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "_projects_v_version_resource_groups_resources_order_idx" ON "_projects_v_version_resource_groups_resources" USING btree ("_order");
  CREATE INDEX "_projects_v_version_resource_groups_resources_parent_id_idx" ON "_projects_v_version_resource_groups_resources" USING btree ("_parent_id");
  CREATE INDEX "_projects_v_version_resource_groups_resources_resource_idx" ON "_projects_v_version_resource_groups_resources" USING btree ("resource_id");
  CREATE INDEX "_projects_v_version_resource_groups_order_idx" ON "_projects_v_version_resource_groups" USING btree ("_order");
  CREATE INDEX "_projects_v_version_resource_groups_parent_id_idx" ON "_projects_v_version_resource_groups" USING btree ("_parent_id");
  CREATE INDEX "_projects_v_parent_idx" ON "_projects_v" USING btree ("parent_id");
  CREATE INDEX "_projects_v_version_version_slug_idx" ON "_projects_v" USING btree ("version_slug");
  CREATE INDEX "_projects_v_version_version_featured_image_idx" ON "_projects_v" USING btree ("version_featured_image_id");
  CREATE INDEX "_projects_v_version_version_tag_idx" ON "_projects_v" USING btree ("version_tag_id");
  CREATE INDEX "_projects_v_version_version_updated_at_idx" ON "_projects_v" USING btree ("version_updated_at");
  CREATE INDEX "_projects_v_version_version_created_at_idx" ON "_projects_v" USING btree ("version_created_at");
  CREATE INDEX "_projects_v_version_version_deleted_at_idx" ON "_projects_v" USING btree ("version_deleted_at");
  CREATE INDEX "_projects_v_version_version__status_idx" ON "_projects_v" USING btree ("version__status");
  CREATE INDEX "_projects_v_created_at_idx" ON "_projects_v" USING btree ("created_at");
  CREATE INDEX "_projects_v_updated_at_idx" ON "_projects_v" USING btree ("updated_at");
  CREATE INDEX "_projects_v_latest_idx" ON "_projects_v" USING btree ("latest");
  CREATE INDEX "_projects_v_autosave_idx" ON "_projects_v" USING btree ("autosave");
  CREATE INDEX "_projects_v_rels_order_idx" ON "_projects_v_rels" USING btree ("order");
  CREATE INDEX "_projects_v_rels_parent_idx" ON "_projects_v_rels" USING btree ("parent_id");
  CREATE INDEX "_projects_v_rels_path_idx" ON "_projects_v_rels" USING btree ("path");
  CREATE INDEX "_projects_v_rels_projects_id_idx" ON "_projects_v_rels" USING btree ("projects_id");
  CREATE INDEX "_technologies_v_version_qualified_products_order_idx" ON "_technologies_v_version_qualified_products" USING btree ("_order");
  CREATE INDEX "_technologies_v_version_qualified_products_parent_id_idx" ON "_technologies_v_version_qualified_products" USING btree ("_parent_id");
  CREATE INDEX "_technologies_v_version_qualified_products_image_idx" ON "_technologies_v_version_qualified_products" USING btree ("image_id");
  CREATE INDEX "_technologies_v_version_resource_groups_resources_order_idx" ON "_technologies_v_version_resource_groups_resources" USING btree ("_order");
  CREATE INDEX "_technologies_v_version_resource_groups_resources_parent_id_idx" ON "_technologies_v_version_resource_groups_resources" USING btree ("_parent_id");
  CREATE INDEX "_technologies_v_version_resource_groups_resources_resour_idx" ON "_technologies_v_version_resource_groups_resources" USING btree ("resource_id");
  CREATE INDEX "_technologies_v_version_resource_groups_order_idx" ON "_technologies_v_version_resource_groups" USING btree ("_order");
  CREATE INDEX "_technologies_v_version_resource_groups_parent_id_idx" ON "_technologies_v_version_resource_groups" USING btree ("_parent_id");
  CREATE INDEX "_technologies_v_parent_idx" ON "_technologies_v" USING btree ("parent_id");
  CREATE INDEX "_technologies_v_version_version_slug_idx" ON "_technologies_v" USING btree ("version_slug");
  CREATE INDEX "_technologies_v_version_version_category_of_care_idx" ON "_technologies_v" USING btree ("version_category_of_care");
  CREATE INDEX "_technologies_v_version_version_featured_image_idx" ON "_technologies_v" USING btree ("version_featured_image_id");
  CREATE INDEX "_technologies_v_version_version_updated_at_idx" ON "_technologies_v" USING btree ("version_updated_at");
  CREATE INDEX "_technologies_v_version_version_created_at_idx" ON "_technologies_v" USING btree ("version_created_at");
  CREATE INDEX "_technologies_v_version_version_deleted_at_idx" ON "_technologies_v" USING btree ("version_deleted_at");
  CREATE INDEX "_technologies_v_version_version__status_idx" ON "_technologies_v" USING btree ("version__status");
  CREATE INDEX "_technologies_v_created_at_idx" ON "_technologies_v" USING btree ("created_at");
  CREATE INDEX "_technologies_v_updated_at_idx" ON "_technologies_v" USING btree ("updated_at");
  CREATE INDEX "_technologies_v_latest_idx" ON "_technologies_v" USING btree ("latest");
  CREATE INDEX "_technologies_v_autosave_idx" ON "_technologies_v" USING btree ("autosave");
  CREATE INDEX "projects__status_idx" ON "projects" USING btree ("_status");
  CREATE INDEX "technologies__status_idx" ON "technologies" USING btree ("_status");`)

  // Added by hand: everything that existed before drafts was live on the site, so it stays published.
  // (New columns default to 'draft', which the public can't see.)
  await db.execute(sql`
  UPDATE "projects" SET "_status" = 'published';
  UPDATE "technologies" SET "_status" = 'published';`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "_projects_v_version_resource_groups_resources" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_projects_v_version_resource_groups" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_projects_v" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_projects_v_rels" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_technologies_v_version_qualified_products" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_technologies_v_version_resource_groups_resources" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_technologies_v_version_resource_groups" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_technologies_v" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "_projects_v_version_resource_groups_resources" CASCADE;
  DROP TABLE "_projects_v_version_resource_groups" CASCADE;
  DROP TABLE "_projects_v" CASCADE;
  DROP TABLE "_projects_v_rels" CASCADE;
  DROP TABLE "_technologies_v_version_qualified_products" CASCADE;
  DROP TABLE "_technologies_v_version_resource_groups_resources" CASCADE;
  DROP TABLE "_technologies_v_version_resource_groups" CASCADE;
  DROP TABLE "_technologies_v" CASCADE;
  DROP INDEX "projects__status_idx";
  DROP INDEX "technologies__status_idx";
  ALTER TABLE "projects_resource_groups_resources" ALTER COLUMN "resource_id" SET NOT NULL;
  ALTER TABLE "projects" ALTER COLUMN "title" SET NOT NULL;
  ALTER TABLE "projects" ALTER COLUMN "slug" SET NOT NULL;
  ALTER TABLE "projects" ALTER COLUMN "category" SET NOT NULL;
  ALTER TABLE "projects" ALTER COLUMN "description" SET NOT NULL;
  ALTER TABLE "projects" ALTER COLUMN "tag_id" SET NOT NULL;
  ALTER TABLE "projects" ALTER COLUMN "layout" SET NOT NULL;
  ALTER TABLE "technologies_qualified_products" ALTER COLUMN "name" SET NOT NULL;
  ALTER TABLE "technologies_resource_groups_resources" ALTER COLUMN "resource_id" SET NOT NULL;
  ALTER TABLE "technologies" ALTER COLUMN "title" SET NOT NULL;
  ALTER TABLE "technologies" ALTER COLUMN "slug" SET NOT NULL;
  ALTER TABLE "technologies" ALTER COLUMN "category_of_care" SET NOT NULL;
  ALTER TABLE "technologies" ALTER COLUMN "description" SET NOT NULL;
  ALTER TABLE "projects" DROP COLUMN "_status";
  ALTER TABLE "technologies" DROP COLUMN "_status";
  DROP TYPE "public"."enum_projects_status";
  DROP TYPE "public"."enum__projects_v_version_category";
  DROP TYPE "public"."enum__projects_v_version_layout";
  DROP TYPE "public"."enum__projects_v_version_status";
  DROP TYPE "public"."enum_technologies_status";
  DROP TYPE "public"."enum__technologies_v_version_category_of_care";
  DROP TYPE "public"."enum__technologies_v_version_status";`)
}
