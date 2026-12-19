import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Lets a second build/dev run use its own output folder without touching
  // the .next cache of a dev server that is already running.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  images: {
    unoptimized: true,
    remotePatterns: [
      {
        protocol: "https",
        hostname: "files.hustlyspace.com",
      },
      {
        protocol: "https",
        hostname: "www.hustlyspace.com",
      },
    ],
  },
  webpack: (config, { isServer }) => {
    if (isServer) {
      config.resolve.alias = {
        ...config.resolve.alias,
        "msw/browser": false,
      };
    }
    return config;
  },
};

export default nextConfig;
