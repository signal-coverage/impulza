import { defineConfig, devices } from "@playwright/test";

// Not 3000: the smoke test must never talk to a dev server you have running.
const port = process.env.E2E_PORT ?? "3210";

export default defineConfig({
  testDir: "./e2e",
  // The dev server compiles each route the first time it is visited.
  timeout: 240_000,
  expect: { timeout: 60_000 },
  workers: 1,
  reporter: "list",
  use: {
    baseURL: `http://localhost:${port}`,
    trace: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: devices["Desktop Chrome"] }],
  webServer: {
    command: "node e2e/serve.mjs",
    url: `http://localhost:${port}`,
    reuseExistingServer: false,
    timeout: 240_000,
  },
});
