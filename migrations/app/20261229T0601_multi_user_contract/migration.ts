#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/31cddcdfab9e8354d409efe8d0b4a367564c78a1499799adb54cbc7381dcb1c5/contract';
import endContract from '../../snapshots/31cddcdfab9e8354d409efe8d0b4a367564c78a1499799adb54cbc7381dcb1c5/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/4ff0e837a4e8e8b04120fb13ff8498bc5faa3d4b159f60ec368c150e08105923/contract';
import startContract from '../../snapshots/4ff0e837a4e8e8b04120fb13ff8498bc5faa3d4b159f60ec368c150e08105923/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, rawSql } from '@prisma/orm-postgres/migration';

/**
 * This migration breaks the code from before users existed, so it may only run
 * once the new code is live: that code records the owner's Clerk id when they
 * sign in to it. A database with no data has nothing to protect.
 */
const NEW_CODE_IS_LIVE = `
  SELECT EXISTS (
    SELECT 1 FROM "public"."User"
     WHERE "id" = 'owner' AND "clerkUserId" IS NOT NULL
  ) OR NOT (
    EXISTS (SELECT 1 FROM "public"."Business")
    OR EXISTS (SELECT 1 FROM "public"."Settings")
    OR EXISTS (SELECT 1 FROM "public"."SearchTarget")
  )
`;

/** Numbers that already got a first message and are not recorded yet. */
const UNRECORDED = `
  SELECT DISTINCT ON (b."phone") b."phone", b."userId" FROM "public"."Business" b
   WHERE b."phone" IS NOT NULL
     AND NOT EXISTS (
       SELECT 1 FROM "public"."ContactedPhone" c WHERE c."phone" = b."phone"
     )
     AND (
       EXISTS (
         SELECT 1 FROM "public"."Message" m
          WHERE m."businessId" = b."id" AND m."direction" = 'OUT'
            AND m."kind" = 'TEMPLATE' AND m."status" IN ('SENT', 'SENDING')
            AND m."testSend" IS NOT TRUE
       )
       OR (
         b."contactedAt" IS NOT NULL
         AND NOT EXISTS (
           SELECT 1 FROM "public"."Message" m
            WHERE m."businessId" = b."id" AND m."testSend" IS TRUE
         )
       )
     )
   ORDER BY b."phone", b."seq"
`;

/**
 * Records of numbers whose business was deleted by code that did not know about
 * this table: deleting opts the number out and forgets it everywhere else.
 */
const FORGOTTEN = `
  SELECT c."phone" FROM "public"."ContactedPhone" c
   WHERE EXISTS (SELECT 1 FROM "public"."OptOut" o WHERE o."phone" = c."phone")
     AND NOT EXISTS (
       SELECT 1 FROM "public"."Business" b WHERE b."phone" = c."phone"
     )
`;

const tableExists = {
  description: 'the ContactedPhone table exists',
  sql: `SELECT to_regclass('public."ContactedPhone"') IS NOT NULL`,
};

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      // First, and it changes nothing: it only lets the rest run.
      rawSql({
        id: 'guard.new-code-is-live',
        label: 'Check that the new code is live',
        operationClass: 'additive',
        target: { id: 'postgres' },
        precheck: [
          {
            description:
              'the owner has signed in to the new code: deploy it and sign in first (see docs/multi-user-design.md)',
            sql: NEW_CODE_IS_LIVE,
          },
        ],
        execute: [{ description: 'change nothing', sql: 'SELECT 1' }],
        postcheck: [
          { description: 'the new code is live', sql: NEW_CODE_IS_LIVE },
        ],
      }),
      // Rows written since the first migration already have their user: the
      // column default gave it to them. What is left is this record. Raw SQL
      // because the query builder cannot insert from a select
      // (prisma/orm#30488).
      rawSql({
        id: 'data.ContactedPhone.refill',
        label: 'Record the numbers contacted since the first migration',
        operationClass: 'data',
        target: { id: 'postgres' },
        precheck: [tableExists],
        execute: [
          {
            description: 'insert the contacted numbers',
            sql: `INSERT INTO "public"."ContactedPhone" ("phone", "userId")
                  SELECT "phone", COALESCE("userId", 'owner')
                    FROM (${UNRECORDED}) AS unrecorded
                  ON CONFLICT ("phone") DO NOTHING`,
          },
        ],
        postcheck: [
          {
            description: 'no contacted number is left out',
            sql: `SELECT NOT EXISTS (SELECT 1 FROM (${UNRECORDED}) AS unrecorded)`,
          },
        ],
      }),
      rawSql({
        id: 'data.ContactedPhone.forget',
        label: 'Forget the numbers of businesses deleted in between',
        operationClass: 'data',
        target: { id: 'postgres' },
        precheck: [tableExists],
        execute: [
          {
            description: 'delete them',
            sql: `DELETE FROM "public"."ContactedPhone"
                   WHERE "phone" IN (${FORGOTTEN})`,
          },
        ],
        postcheck: [
          {
            description: 'no number of a deleted business is left',
            sql: `SELECT NOT EXISTS (SELECT 1 FROM (${FORGOTTEN}) AS forgotten)`,
          },
        ],
      }),
      this.dropConstraint({
        schema: 'public',
        table: 'Business',
        constraint: 'Business_placeId_key',
      }),
      this.dropConstraint({
        schema: 'public',
        table: 'Settings',
        constraint: 'Settings_userId_key',
      }),
      this.dropConstraint({
        schema: 'public',
        table: 'Settings',
        constraint: 'Settings_pkey',
        kind: 'primaryKey',
      }),
      this.dropDefault({ schema: 'public', table: 'Audit', column: 'userId' }),
      this.dropDefault({ schema: 'public', table: 'Business', column: 'userId' }),
      this.dropDefault({ schema: 'public', table: 'Message', column: 'userId' }),
      this.dropDefault({ schema: 'public', table: 'Order', column: 'userId' }),
      this.dropDefault({ schema: 'public', table: 'Preview', column: 'userId' }),
      this.dropDefault({ schema: 'public', table: 'SearchTarget', column: 'userId' }),
      this.dropColumn({ schema: 'public', table: 'Settings', column: 'id' }),
      this.dropDefault({ schema: 'public', table: 'Settings', column: 'userId' }),
      this.setNotNull({ schema: 'public', table: 'Audit', column: 'userId' }),
      this.setNotNull({ schema: 'public', table: 'Business', column: 'userId' }),
      this.setNotNull({ schema: 'public', table: 'Message', column: 'userId' }),
      this.setNotNull({ schema: 'public', table: 'Order', column: 'userId' }),
      this.setNotNull({ schema: 'public', table: 'Preview', column: 'userId' }),
      this.setNotNull({ schema: 'public', table: 'SearchTarget', column: 'userId' }),
      this.setNotNull({ schema: 'public', table: 'Settings', column: 'userId' }),
      this.addPrimaryKey({
        schema: 'public',
        table: 'Settings',
        constraint: 'Settings_pkey',
        columns: ['userId'],
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
