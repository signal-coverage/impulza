/** Shared by the database tests only. */
import { execFile } from "node:child_process";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { promisify } from "node:util";
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";

/** An in-process PostgreSQL (PGlite) served over a local socket. */
export async function startPostgres() {
  const pglite = await PGlite.create();
  const server = new PGLiteSocketServer({
    db: pglite,
    port: 0,
    maxConnections: 20,
  });
  await server.start();
  return {
    pglite,
    url: `postgresql://postgres:postgres@${server.getServerConn()}/postgres`,
    async stop() {
      await server.stop();
      await pglite.close();
    },
  };
}

export type TestPostgres = Awaited<ReturnType<typeof startPostgres>>;

/** Runs the Prisma CLI, e.g. `db init` or `db migrate`, against `url`. */
export async function prisma(url: string, ...args: string[]): Promise<void> {
  const require = createRequire(import.meta.url);
  const cli = join(
    dirname(require.resolve("prisma/package.json")),
    "dist/prisma.js",
  );
  await promisify(execFile)(process.execPath, [cli, ...args, "--db", url], {
    env: {
      ...process.env,
      // The tests must not depend on, or read, the developer's .env file,
      // nor reach the database that file or the shell points at.
      DOTENV_CONFIG_PATH: "no-env-file",
      DATABASE_URL: url,
      DATABASE_URL_UNPOOLED: url,
      CHECKPOINT_DISABLE: "1",
      DO_NOT_TRACK: "1",
      PRISMA_DISABLE_TELEMETRY: "1",
      CI: "true",
    },
  });
}

/** Every table of the schema. */
export const TABLES = [
  "User",
  "Business",
  "Audit",
  "Message",
  "Preview",
  "Order",
  "OptOut",
  "ContactedPhone",
  "SearchTarget",
  "Settings",
  "UserSecret",
];

export async function truncate(pglite: PGlite): Promise<void> {
  const names = TABLES.map((table) => `"${table}"`).join(", ");
  await pglite.exec(`TRUNCATE ${names} RESTART IDENTITY`);
}
