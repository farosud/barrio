import { defineConfig } from "@playwright/test";
import { PUSH_OFF_BASE_URL, PUSH_OFF_PORT } from "./e2e/push-off-server";

// Drives a real browser against the local Supabase stack (Auth API,
// Postgres, Mailpit) and a `next dev` server - run via `pnpm test:e2e`
// (scripts/test-e2e.mjs), which starts the stack and reads its URL/keys at
// runtime, same pattern as scripts/test-integration.mjs. Never run
// directly: the app needs NEXT_PUBLIC_SUPABASE_* env vars the wrapper sets.
//
// Ticket 024: two servers. The main one (3100) runs with web push ON -
// scripts/test-e2e.mjs sets WEB_PUSH_ENABLED=true and a throwaway VAPID
// PUBLIC key for this run only (no private key, so nothing can be sent).
// The second one (3101) is the same app with web push OFF, the default,
// so e2e/push.spec.ts can check the "not enabled in this environment"
// state. It needs its own build directory (NEXT_DIST_DIR, see
// next.config.ts) because two dev servers cannot share one. Both listen on
// 127.0.0.1, so a session from one is valid on the other.
export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  fullyParallel: false,
  workers: 1,
  reporter: "list",
  use: {
    baseURL: "http://127.0.0.1:3100",
  },
  webServer: [
    {
      command: "pnpm exec next dev --port 3100",
      url: "http://127.0.0.1:3100",
      reuseExistingServer: false,
      timeout: 120_000,
    },
    {
      command: `pnpm exec next dev --port ${PUSH_OFF_PORT}`,
      url: PUSH_OFF_BASE_URL,
      reuseExistingServer: false,
      timeout: 120_000,
      env: {
        WEB_PUSH_ENABLED: "false",
        // "necesito ayuda" stays at its default (hidden) on this server.
        HELP_BUTTON_ENABLED: "",
        WEB_PUSH_VAPID_PUBLIC_KEY: "",
        NEXT_DIST_DIR: ".next-e2e-push-off",
      },
    },
  ],
});
