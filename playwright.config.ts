import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "tests",
  use: { baseURL: "http://localhost:4173", trace: "retain-on-failure" },
  webServer: {
    command: "node tests/static.mjs",
    url: "http://localhost:4173/Guitarbek/",
    reuseExistingServer: !process.env.CI,
  },
});
