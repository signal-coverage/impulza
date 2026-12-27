import { config } from 'dotenv';
import { defineConfig as ormConfig } from '@prisma/orm-postgres/config';
import { definePrismaConfig } from 'prisma/config';

// Same precedence as Next.js: `.env.local` (where `neon env pull` writes) wins.
config({
  path: process.env['DOTENV_CONFIG_PATH'] ?? ['.env.local', '.env'],
  quiet: true,
});

export default definePrismaConfig({
  orm: ormConfig({
    contract: "./src/prisma/contract.prisma",
    db: {
      // Schema changes go over a direct connection; the app uses the pooled one.
      connection:
        process.env['DATABASE_URL_UNPOOLED'] ?? process.env['DATABASE_URL']!,
    },
  }),
});
