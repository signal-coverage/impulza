#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/4fa1ebf9fd1f0d7f4b573ad54b06abb9035596663e9c65ef93a71221a63acfbe/contract';
import startContract from '../../snapshots/4fa1ebf9fd1f0d7f4b573ad54b06abb9035596663e9c65ef93a71221a63acfbe/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/4ff0e837a4e8e8b04120fb13ff8498bc5faa3d4b159f60ec368c150e08105923/contract';
import endContract from '../../snapshots/4ff0e837a4e8e8b04120fb13ff8498bc5faa3d4b159f60ec368c150e08105923/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col, lit, primaryKey, rawSql } from '@prisma/orm-postgres/migration';
import postgres from '@prisma/orm-postgres/runtime';
import { contractFromJson } from '@prisma/orm-postgres/static';

const { sql } = postgres({ contract: contractFromJson<End>(endContract) });

/** Numbers that already got a first message, as far as the rows can tell. */
const CONTACTED = `
  SELECT DISTINCT b."phone" FROM "public"."Business" b
   WHERE b."phone" IS NOT NULL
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
`;

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createTable({
        schema: 'public',
        table: 'ContactedPhone',
        columns: [
          col('phone', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('userId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [primaryKey(['phone'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'User',
        columns: [
          col('assistantGender', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('assistantName', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('clerkUserId', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('dailyCapCeiling', 'int4', { codecRef: { codecId: 'pg/int4@1' } }),
          col('disabledAt', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('role', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('webhookKey', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('whatsappPhoneNumberId', 'text', { codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.addColumn({
        schema: 'public',
        table: 'Audit',
        column: col('userId', 'text', {
          default: lit('owner'),
          codecRef: { codecId: 'pg/text@1' },
        }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'Business',
        column: col('userId', 'text', {
          default: lit('owner'),
          codecRef: { codecId: 'pg/text@1' },
        }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'Message',
        column: col('userId', 'text', {
          default: lit('owner'),
          codecRef: { codecId: 'pg/text@1' },
        }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'Order',
        column: col('userId', 'text', {
          default: lit('owner'),
          codecRef: { codecId: 'pg/text@1' },
        }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'Preview',
        column: col('userId', 'text', {
          default: lit('owner'),
          codecRef: { codecId: 'pg/text@1' },
        }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'SearchTarget',
        column: col('userId', 'text', {
          default: lit('owner'),
          codecRef: { codecId: 'pg/text@1' },
        }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'Settings',
        column: col('userId', 'text', {
          default: lit('owner'),
          codecRef: { codecId: 'pg/text@1' },
        }),
      }),
      this.setDefault({
        schema: 'public',
        table: 'Settings',
        column: col('id', 'int4', { default: lit(1), codecRef: { codecId: 'pg/int4@1' } }),
      }),
      this.addUnique({
        schema: 'public',
        table: 'Business',
        constraint: 'Business_userId_placeId_key',
        columns: ['userId', 'placeId'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'Settings',
        constraint: 'Settings_userId_key',
        columns: ['userId'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'User',
        constraint: 'User_clerkUserId_key',
        columns: ['clerkUserId'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'User',
        constraint: 'User_webhookKey_key',
        columns: ['webhookKey'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'User',
        constraint: 'User_whatsappPhoneNumberId_key',
        columns: ['whatsappPhoneNumberId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Message',
        index: 'Message_userId_idx_a489d58a',
        columns: ['userId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Order',
        index: 'Order_userId_idx_a489d58a',
        columns: ['userId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'SearchTarget',
        index: 'SearchTarget_userId_idx_a489d58a',
        columns: ['userId'],
      }),
      // Existing rows are already the owner's: the column default filled them.
      // The table was created above, so the row cannot be there yet.
      this.dataTransform(this.endContract, 'create-owner', {
        run: () => sql.public.User.insert([{ id: 'owner', role: 'ADMIN' }]),
      }),
      // Raw SQL because the query builder cannot insert from a select
      // (prisma/orm#30488).
      rawSql({
        id: 'data.ContactedPhone.fill',
        label: 'Record the numbers already contacted as the owner\'s',
        operationClass: 'data',
        target: { id: 'postgres' },
        precheck: [
          {
            description: 'the ContactedPhone table exists',
            sql: `SELECT to_regclass('public."ContactedPhone"') IS NOT NULL`,
          },
        ],
        execute: [
          {
            description: 'insert the contacted numbers',
            sql: `INSERT INTO "public"."ContactedPhone" ("phone", "userId")
                  SELECT "phone", 'owner' FROM (${CONTACTED}) AS contacted
                  ON CONFLICT ("phone") DO NOTHING`,
          },
        ],
        postcheck: [
          {
            description: 'no contacted number is left out',
            sql: `SELECT NOT EXISTS (
                    SELECT 1 FROM (${CONTACTED}) AS contacted
                     WHERE "phone" NOT IN (SELECT "phone" FROM "public"."ContactedPhone")
                  )`,
          },
        ],
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
