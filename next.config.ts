import type { NextConfig } from "next";

/**
 * The app is a static bundle: every screen reads and writes IndexedDB and talks
 * to Appwrite directly from the browser. That is what lets it run on GitHub
 * Pages, Appwrite Sites, or any static host without a Node server.
 *
 * Set NEXT_PUBLIC_BASE_PATH when the site is served from a sub-directory, e.g.
 * `/invoicesmaster` for a GitHub Pages project site.
 */
const basePath = process.env.NEXT_PUBLIC_BASE_PATH?.trim() || "";

const nextConfig: NextConfig = {
  output: "export",
  reactStrictMode: true,
  poweredByHeader: false,
  trailingSlash: true,
  basePath: basePath || undefined,
  assetPrefix: basePath || undefined,
  images: { unoptimized: true },
  eslint: {
    ignoreDuringBuilds: false,
  },
};

export default nextConfig;
