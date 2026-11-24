import "dotenv/config";
import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end tests (`npm run test:e2e`). They need a seeded development or test database
 * (`npm run db:seed`) and an app to talk to:
 * - by default Playwright starts `npm run start` on port 3100 (run `npm run build` first);
 * - or point E2E_BASE_URL at a running server, e.g. E2E_BASE_URL=http://localhost:3000.
 * Browsers: `npx playwright install chromium`, or PW_CHANNEL=chrome / msedge to use an
 * installed browser instead.
 */
const port = 3100;
const baseURL = process.env.E2E_BASE_URL ?? `http://localhost:${port}`;
const channel = process.env.PW_CHANNEL || undefined;

export default defineConfig({
  testDir: "e2e",
  globalSetup: "./e2e/global-setup.ts",
  // One database, one exam: run serially so tests never race each other.
  fullyParallel: false,
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : [["list"]],
  use: {
    baseURL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "setup", testMatch: /auth\.setup\.ts/, use: { channel } },
    {
      name: "chromium",
      dependencies: ["setup"],
      testIgnore: /auth\.setup\.ts/,
      use: { ...devices["Desktop Chrome"], channel },
    },
  ],
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        command: `npm run start -- --port ${port}`,
        url: `${baseURL}/api/health`,
        reuseExistingServer: !process.env.CI,
        timeout: 120_000,
        env: { APP_URL: baseURL, AUTH_URL: baseURL },
      },
});
