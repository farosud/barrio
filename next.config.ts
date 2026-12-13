import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Ticket 024: the e2e run starts a second dev server with web push off
  // (playwright.config.ts). Two dev servers cannot share one build
  // directory, so that one sets NEXT_DIST_DIR. Unset everywhere else.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  cacheComponents: true,
  partialPrefetching: true,
  // The e2e stack (scripts/test-e2e.mjs, playwright.config.ts) drives the
  // browser at 127.0.0.1, which Next dev's cross-origin check treats as a
  // different origin than localhost and refuses the HMR websocket for -
  // without this, client components silently never finish hydrating in
  // the e2e browser (no console error, no page crash, just dead event
  // handlers), which is a lot more confusing than the one-line fix.
  allowedDevOrigins: ["127.0.0.1", "localhost"],
  experimental: {
    agentUpgrade: false,
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
