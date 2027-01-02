#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/05ed34d1ea5577741bd6acf09c4f5021ea1aebbfa184b5a427b75af3fbad4a24/contract';
import endContract from '../../snapshots/05ed34d1ea5577741bd6acf09c4f5021ea1aebbfa184b5a427b75af3fbad4a24/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/2034c5025abab6860fa55f1016092b2b5840634c8ad291f0f049dc6567bdd415/contract';
import startContract from '../../snapshots/2034c5025abab6860fa55f1016092b2b5840634c8ad291f0f049dc6567bdd415/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.addColumn({
        schema: 'public',
        table: 'SearchTarget',
        column: col('radiusKm', 'int4', { codecRef: { codecId: 'pg/int4@1' } }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'SearchTarget',
        column: col('zonePlaceId', 'text', { codecRef: { codecId: 'pg/text@1' } }),
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
