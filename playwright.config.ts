import { defineConfig } from "@playwright/test";

// Drives a real browser against the local Supabase stack (Auth API,
// Postgres, Mailpit) and a `next dev` server - run via `pnpm test:e2e`
// (scripts/test-e2e.mjs), which starts the stack and reads its URL/keys at
// runtime, same pattern as scripts/test-integration.mjs. Never run
// directly: the app needs NEXT_PUBLIC_SUPABASE_* env vars the wrapper sets.
export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  fullyParallel: false,
  workers: 1,
  reporter: "list",
  use: {
    baseURL: "http://127.0.0.1:3100",
  },
  webServer: {
    command: "pnpm exec next dev --port 3100",
    url: "http://127.0.0.1:3100",
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
