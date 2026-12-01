import { defineConfig, devices } from "@playwright/test";

const TEST_DB_URL =
  process.env.DATABASE_URL ??
  "postgres://postgres:postgres@localhost:5433/bible_adventure_test";

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: false,
  retries: 0,
  timeout: 60_000,
  use: {
    baseURL: "http://127.0.0.1:3005",
    trace: "on-first-retry",
  },
  webServer: {
    command:
      "node -e \"const fs=require('fs');if(fs.existsSync('public'))fs.cpSync('public','.next/standalone/public',{recursive:true,force:true});fs.cpSync('.next/static','.next/standalone/.next/static',{recursive:true,force:true});require('./.next/standalone/server.js')\"",
    url: "http://127.0.0.1:3005/login",
    reuseExistingServer: false,
    timeout: 60_000,
    env: {
      HOSTNAME: "127.0.0.1",
      PORT: "3005",
      DATABASE_URL: TEST_DB_URL,
      SESSION_SECRET: "e2e-test-session-secret-minimum-32-bytes",
      CHURCH_QR_DEFAULT_SECRET: "e2e-church-qr-secret-minimum-32b",
      APP_ORIGIN: "http://127.0.0.1:3005",
    },
  },
  projects: [
    {
      name: "mobile-chromium",
      use: { ...devices["Pixel 7"] },
    },
  ],
});
