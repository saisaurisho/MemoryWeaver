// @ts-check
import { defineConfig, devices } from "@playwright/test";

/**
 * Playwright config for MemoryWeaver UI acceptance tests.
 * Frontend: http://localhost:5174  (Vite on 5174 because 5173 was in use)
 * Backend:  http://localhost:5000
 * Auth:     saisaurish9@gmail.com (stored session via auth.setup.js)
 */
export default defineConfig({
  testDir: "./tests/ui",
  timeout: 60000,
  expect: { timeout: 15000 },
  fullyParallel: false,
  retries: 0,
  workers: 1,
  reporter: [
    ["list"],
    ["json", { outputFile: "tests/ui/results.json" }],
    ["html",  { outputFolder: "tests/ui/playwright-report", open: "never" }],
  ],
  use: {
    baseURL: "http://localhost:5174",
    headless: true,
    screenshot: "only-on-failure",
    video: "retain-on-failure",
    trace: "retain-on-failure",
  },
  projects: [
    {
      name: "setup",
      testMatch: "**/auth.setup.js",
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        storageState: "tests/ui/.auth/session.json",
      },
      dependencies: ["setup"],
    },
  ],
});
