import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/e2e",
  timeout: 90_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL: "http://127.0.0.1:3200",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"], permissions: [] },
    },
  ],
  webServer: {
    // The end-to-end flows exercise the offline-first workspace, so the build
    // intentionally runs without Appwrite credentials (local mode). Playwright
    // passes this env block to the build as well, so the public keys are not
    // baked into the bundle.
    command: "npm run build && node scripts/serve-static.mjs 3200 out",
    url: "http://127.0.0.1:3200/login/",
    reuseExistingServer: true,
    timeout: 300_000,
    env: {
      NEXT_PUBLIC_APPWRITE_ENDPOINT: "",
      NEXT_PUBLIC_APPWRITE_PROJECT_ID: "",
      NEXT_PUBLIC_BASE_PATH: "",
    },
  },
});
