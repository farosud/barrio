import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { configDefaults, defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@": fileURLToPath(new URL(".", import.meta.url)),
    },
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./vitest.setup.ts"],
    globals: true,
    // Integration tests need the local Supabase stack (pnpm db:start) and
    // run under pnpm test:db instead - see vitest.integration.config.ts.
    // e2e/**.spec.ts is Playwright, not Vitest - run under pnpm test:e2e.
    exclude: [...configDefaults.exclude, "**/*.integration.test.ts", "e2e/**"],
  },
});
