import type { NextConfig } from "next";

const engine = process.env.GENESIS_ENGINE ?? "http://127.0.0.1:8757";

const nextConfig: NextConfig = {
  rewrites: async () => [
    { source: "/api/:path*", destination: `${engine}/:path*` },
    { source: "/favicon.ico", destination: "/icon.svg" }, // browsers sometimes ask for the old address
  ],
  // Designing a voice or loading a model can take longer than the default 30 seconds.
  experimental: { proxyTimeout: 300_000 },
  turbopack: { rules: { "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" } } },
};

export default nextConfig;
