#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/31cddcdfab9e8354d409efe8d0b4a367564c78a1499799adb54cbc7381dcb1c5/contract';
import startContract from '../../snapshots/31cddcdfab9e8354d409efe8d0b4a367564c78a1499799adb54cbc7381dcb1c5/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/41626950193cecf23f740782157865bc2d5030652e70ebfe23220fb3312d0153/contract';
import endContract from '../../snapshots/41626950193cecf23f740782157865bc2d5030652e70ebfe23220fb3312d0153/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col, primaryKey } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createTable({
        schema: 'public',
        table: 'UserSecret',
        columns: [
          col('keyVersion', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('name', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('userId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('value', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [primaryKey(['userId', 'name'])],
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
