import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  experimental: {
    agentFeedback: true,
  },
  cacheComponents: true,
  partialPrefetching: true,
  reactCompiler: true,
  cacheLife: {
    /**
     * Election results. The scraper and /api/revalidate refresh the "results"
     * tag as soon as new data lands, and every deploy starts with an empty
     * cache, so this is only a safety net:
     *  - stale: browsers reuse a prefetched page for 30s
     *  - revalidate: refresh in the background at most daily. Each refresh
     *    re-reads the database, which counts against Neon's monthly network
     *    transfer, so keep this long and let the tag do the work
     *  - expire: after a week with no traffic, refresh before serving
     */
    results: { stale: 30, revalidate: 86_400, expire: 7 * 86_400 },
    /**
     * Booth results. They only change when scripts/import-booths.ts runs,
     * and an import is followed by /api/revalidate or a deploy, so there's
     * nothing for a timer to pick up. Every refresh re-reads every voting
     * place in the country (the home page's standouts), the biggest read
     * the site makes.
     */
    booths: { stale: 300, revalidate: 30 * 86_400, expire: 365 * 86_400 },
  },
  async headers() {
    return [
      {
        // Content-hashed map sprite (scripts/build-map.ts): cache forever.
        source: "/map/:file*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=31536000, immutable",
          },
        ],
      },
    ];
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
