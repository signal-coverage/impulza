// Starts the app in demo mode for the smoke test, from a copy of the sources.
// The copy holds no .env file and has its own port, lock and build folder, so
// the test cannot reach real services or disturb a dev server you have running.
import { spawn } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
// Inside the project, so the copy resolves the same node_modules.
const copy = join(root, ".e2e-app");

rmSync(copy, { recursive: true, force: true });
mkdirSync(copy);
for (const path of [
  "app",
  "src",
  "public",
  "proxy.ts",
  "next.config.ts",
  "tsconfig.json",
  "package.json",
]) {
  // Git keeps no empty folder, so a fresh checkout may have no public/.
  if (path === "public" && !existsSync(join(root, path))) continue;
  cpSync(join(root, path), join(copy, path), {
    recursive: true,
    // The original photos are large and the app does not use them.
    filter: (from) => from !== join(root, "src", "images"),
  });
}

// The panel needs a Clerk session and the test has no keys: in the copy only,
// replace the module that decides who is the owner.
const auth = join(copy, "src/server/auth.ts");
if (!existsSync(auth)) {
  throw new Error("src/server/auth.ts moved: update the smoke test stand-in");
}
cpSync(join(root, "e2e/auth.fake.ts"), auth);

// Blank every variable the app reads, whatever the shell has set.
const source = readFileSync(join(root, "src/server/env.ts"), "utf8");
const block = source.match(/const VARIABLES = \{([\s\S]*?)\}/)?.[1] ?? "";
const names = [...block.matchAll(/"([A-Z0-9_]+)"/g)].map((match) => match[1]);
if (names.length === 0) {
  throw new Error("Could not read the variable names from src/server/env.ts");
}
const env = { ...process.env, NEXT_TELEMETRY_DISABLED: "1" };
for (const name of names) env[name] = "";

const next = createRequire(import.meta.url).resolve("next/dist/bin/next");
const server = spawn(
  process.execPath,
  [next, "dev", copy, "--port", process.env.E2E_PORT ?? "3210"],
  { cwd: copy, env, stdio: "inherit" },
);
server.on("exit", (code) => process.exit(code ?? 1));
for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => server.kill(signal));
}
