import { defineConfig, devices } from "@playwright/test";

const PORT = 3100;

// Tests run against the static export, which is what gets published.
export default defineConfig({
  testDir: "./tests",
  fullyParallel: true,
  workers: 4,
  forbidOnly: !!process.env.CI,
  reporter: [["list"]],
  use: { baseURL: `http://localhost:${PORT}`, trace: "retain-on-failure" },
  projects: [
    { name: "unit", testMatch: /parity\.spec\.ts/ },
    { name: "desktop", testIgnore: /parity\.spec\.ts/, use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } },
    { name: "mobile", testIgnore: /parity\.spec\.ts/, use: { ...devices["Pixel 7"] } },
  ],
  webServer: {
    command: `npm run build && python3 -m http.server ${PORT} --directory out`,
    url: `http://localhost:${PORT}`,
    timeout: 120_000,
  },
});
