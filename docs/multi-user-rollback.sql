-- Undoes the second multi-user migration (20261229T0601_multi_user_contract),
-- so that code from before users existed can write again. No row is deleted.
-- Run the whole file at once, for example in the Neon SQL editor, and then
-- redeploy the old code. See docs/multi-user-design.md, section 5.1.

BEGIN;

-- The old code shows every row to the owner.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM (
      SELECT "userId" FROM "public"."Business"
      UNION ALL SELECT "userId" FROM "public"."Audit"
      UNION ALL SELECT "userId" FROM "public"."Message"
      UNION ALL SELECT "userId" FROM "public"."Preview"
      UNION ALL SELECT "userId" FROM "public"."Order"
      UNION ALL SELECT "userId" FROM "public"."SearchTarget"
      UNION ALL SELECT "userId" FROM "public"."Settings"
    ) AS "owned"
    WHERE "userId" <> 'owner'
  ) THEN
    RAISE EXCEPTION 'There is data of another user: this cannot be undone';
  END IF;
END $$;

ALTER TABLE "public"."Settings" DROP CONSTRAINT "Settings_pkey";
ALTER TABLE "public"."Settings" ADD COLUMN "id" int4 NOT NULL DEFAULT 1;
ALTER TABLE "public"."Settings" ADD CONSTRAINT "Settings_pkey" PRIMARY KEY ("id");
ALTER TABLE "public"."Settings" ADD CONSTRAINT "Settings_userId_key" UNIQUE ("userId");
ALTER TABLE "public"."Business" ADD CONSTRAINT "Business_placeId_key" UNIQUE ("placeId");

ALTER TABLE "public"."Audit" ALTER COLUMN "userId" DROP NOT NULL, ALTER COLUMN "userId" SET DEFAULT 'owner';
ALTER TABLE "public"."Business" ALTER COLUMN "userId" DROP NOT NULL, ALTER COLUMN "userId" SET DEFAULT 'owner';
ALTER TABLE "public"."Message" ALTER COLUMN "userId" DROP NOT NULL, ALTER COLUMN "userId" SET DEFAULT 'owner';
ALTER TABLE "public"."Order" ALTER COLUMN "userId" DROP NOT NULL, ALTER COLUMN "userId" SET DEFAULT 'owner';
ALTER TABLE "public"."Preview" ALTER COLUMN "userId" DROP NOT NULL, ALTER COLUMN "userId" SET DEFAULT 'owner';
ALTER TABLE "public"."SearchTarget" ALTER COLUMN "userId" DROP NOT NULL, ALTER COLUMN "userId" SET DEFAULT 'owner';
ALTER TABLE "public"."Settings" ALTER COLUMN "userId" DROP NOT NULL, ALTER COLUMN "userId" SET DEFAULT 'owner';

-- The second migration must wait until the new code is signed in to again.
UPDATE "public"."User" SET "clerkUserId" = NULL WHERE "id" = 'owner';

-- Tell Prisma the database is back at the first migration.
UPDATE "prisma"."signatures"
   SET "core_hash" = '4ff0e837a4e8e8b04120fb13ff8498bc5faa3d4b159f60ec368c150e08105923'
 WHERE "space" = 'app';

COMMIT;
