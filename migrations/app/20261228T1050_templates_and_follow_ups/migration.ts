#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/b5d103f2fe141f0aee6be3ab76557cfa98265b1c38a2c93e2291ddea918f1c3f/contract';
import startContract from '../../snapshots/b5d103f2fe141f0aee6be3ab76557cfa98265b1c38a2c93e2291ddea918f1c3f/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/dd5aaa4c44d390ceab3f7d5d1b40cd7f1c67c7a0d1ed8313ba7f4be503f55113/contract';
import endContract from '../../snapshots/dd5aaa4c44d390ceab3f7d5d1b40cd7f1c67c7a0d1ed8313ba7f4be503f55113/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.addColumn({
        schema: 'public',
        table: 'Message',
        column: col('purpose', 'text', { codecRef: { codecId: 'pg/text@1' } }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'Message',
        column: col('testSend', 'bool', { codecRef: { codecId: 'pg/bool@1' } }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'Settings',
        column: col('followUpEnabled', 'bool', { codecRef: { codecId: 'pg/bool@1' } }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'Settings',
        column: col('templates', 'jsonb', { codecRef: { codecId: 'pg/jsonb@1' } }),
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
