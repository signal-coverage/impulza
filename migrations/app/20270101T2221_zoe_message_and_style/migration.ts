#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/2034c5025abab6860fa55f1016092b2b5840634c8ad291f0f049dc6567bdd415/contract';
import endContract from '../../snapshots/2034c5025abab6860fa55f1016092b2b5840634c8ad291f0f049dc6567bdd415/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/8fe4339f0fa10f7659183ebf614853095b65ab33a8be44814e5606e6ec86e368/contract';
import startContract from '../../snapshots/8fe4339f0fa10f7659183ebf614853095b65ab33a8be44814e5606e6ec86e368/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.addColumn({
        schema: 'public',
        table: 'Settings',
        column: col('quoteMessage', 'text', { codecRef: { codecId: 'pg/text@1' } }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'Settings',
        column: col('replyStyle', 'text', { codecRef: { codecId: 'pg/text@1' } }),
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
