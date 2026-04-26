import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["better-sqlite3"],
  turbopack: {}, // Empty turbopack config added to silence error from having a webpack config in next16
  webpack: (config, { isServer }) => {
    if (!isServer) {
      // Don't bundle better-sqlite3 for the client
      config.resolve = config.resolve ?? {};
      config.resolve.fallback = {
        ...config.resolve.fallback,
        "better-sqlite3": false,
        fs: false,
        path: false,
      };
    }
    return config;
  },
};

export default nextConfig;
