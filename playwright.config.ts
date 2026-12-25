import { defineConfig } from "@playwright/test";
const env = (
  globalThis as unknown as {
    process: { env: Record<string, string | undefined> };
  }
).process.env;
export default defineConfig({
  testDir: "tests/e2e",
  workers: 1,
  timeout: 90000,
  expect: { timeout: 15000 },
  use: {
    baseURL: "http://127.0.0.1:4179",
    headless: true,
    launchOptions: env.CHROMIUM_PATH
      ? { executablePath: env.CHROMIUM_PATH, args: ["--no-sandbox"] }
      : {},
    trace: "retain-on-failure",
  },
  webServer: {
    command: "npm run preview -- --host 127.0.0.1 --port 4179 --strictPort",
    url: "http://127.0.0.1:4179",
    reuseExistingServer: false,
  },
  reporter: "list",
});
