import type { NextConfig } from "next";

const nextConfig: NextConfig = {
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
