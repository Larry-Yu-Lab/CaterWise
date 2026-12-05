import os from "node:os";

import isInsideContainer from "is-inside-container";

const isWindowsDevContainer = () =>
  os.release().toLowerCase().includes("microsoft") && isInsideContainer();

const backendOrigin =
  process.env.BACKEND_ORIGIN || "http://127.0.0.1:8000";

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Avoid Next↔Django trailing-slash redirect loops on /api/*
  skipTrailingSlashRedirect: true,
  // Proxy /api to Django so the browser only needs the frontend port
  // (works when Cursor remaps 3000/8000 on the host).
  async rewrites() {
    return {
      beforeFiles: [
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
