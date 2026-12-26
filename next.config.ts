import type { NextConfig } from "next";

const config: NextConfig = {
  poweredByHeader: false,
  // Add .md to any guide's address to get the plain text version.
  rewrites: async () => [{ source: "/g/:slug.md", destination: "/g/:slug/md" }, { source: "/s/:pack.md", destination: "/s/:pack/md" }],
  outputFileTracingIncludes: { "/*": ["./data/guides/*.json", "./assets/*.ttf"] },
  headers: async () => [{ source: "/(.*)", headers: [{ key: "X-Content-Type-Options", value: "nosniff" }, { key: "X-Frame-Options", value: "DENY" }, { key: "Referrer-Policy", value: "strict-origin" }] }],
};
export default config;
