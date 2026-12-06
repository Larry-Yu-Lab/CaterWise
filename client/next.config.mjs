import os from "node:os";

import isInsideContainer from "is-inside-container";

const isWindowsDevContainer = () =>
  os.release().toLowerCase().includes("microsoft") && isInsideContainer();

const backendOrigin =
  process.env.BACKEND_ORIGIN || "http://127.0.0.1:8000";

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  devIndicators: false,
  // MVP: expose AI_NAME / AI_API_KEY to the client so Setup AI can prefill from .env.
  // Prefer a server-side proxy before production; do not commit real keys.
  env: {
    AI_NAME: process.env.AI_NAME ?? "",
    AI_API_KEY: process.env.AI_API_KEY ?? "",
  },
  // Avoid Next↔Django trailing-slash redirect loops on /api/*
  skipTrailingSlashRedirect: true,
  // Proxy /api to Django after Next.js routes (so pages/api/* can exist).
  // Browser only needs the frontend port (Cursor remaps 3000/8000 on the host).
  async rewrites() {
    return {
      afterFiles: [
        {
          source: "/api/:path*/",
          destination: `${backendOrigin}/api/:path*/`,
        },
        {
          source: "/api/:path*",
          destination: `${backendOrigin}/api/:path*`,
        },
      ],
    };
  },
  // dumb fix for windows docker
  webpack: isWindowsDevContainer()
    ? (config) => {
        config.watchOptions = {
          poll: 1000,
          aggregateTimeout: 300,
        };
        return config;
      }
    : undefined,
};

export default nextConfig;
