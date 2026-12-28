#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/4fa1ebf9fd1f0d7f4b573ad54b06abb9035596663e9c65ef93a71221a63acfbe/contract';
import endContract from '../../snapshots/4fa1ebf9fd1f0d7f4b573ad54b06abb9035596663e9c65ef93a71221a63acfbe/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/dd5aaa4c44d390ceab3f7d5d1b40cd7f1c67c7a0d1ed8313ba7f4be503f55113/contract';
import startContract from '../../snapshots/dd5aaa4c44d390ceab3f7d5d1b40cd7f1c67c7a0d1ed8313ba7f4be503f55113/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.addColumn({
        schema: 'public',
        table: 'Business',
        column: col('design', 'text', { codecRef: { codecId: 'pg/text@1' } }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'Business',
        column: col('payerEmail', 'text', { codecRef: { codecId: 'pg/text@1' } }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'Order',
        column: col('reversal', 'text', { codecRef: { codecId: 'pg/text@1' } }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'Order',
        column: col('reversedArs', 'int8', { codecRef: { codecId: 'pg/int8number@1' } }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'Order',
        column: col('reversedAt', 'timestamptz(3)', {
          codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
        }),
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
