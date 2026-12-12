import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Integration tests hit the real local Supabase stack (Auth API, Postgres,
// Mailpit) over HTTP - no jsdom, no component testing setup. Run via
// `pnpm test:db`, which starts the stack first; see scripts/test-integration.mjs.
export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL(".", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    globals: true,
    include: ["**/*.integration.test.ts"],
    testTimeout: 20_000,
    hookTimeout: 20_000,
  },
});
