import type { NextConfig } from "next";
import path from "path";

const nextConfig: NextConfig = {
  turbopack: {
    root: path.resolve(__dirname),
  },
  // The admin page must never be indexed or used by crawlers / LLMs
  async headers() {
    const noIndex = [{ key: "X-Robots-Tag", value: "noindex, nofollow, noarchive, nosnippet" }];
    // Cross-origin isolation lets the "Tokenize" tool (public/admin/translate-worker.js)
    // run WebAssembly multi-threaded. "credentialless" still loads cross-origin images.
    const isolated = [
      ...noIndex,
      { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
      { key: "Cross-Origin-Embedder-Policy", value: "credentialless" },
    ];
    return [
      { source: "/admin", headers: isolated },
      { source: "/admin/:path*", headers: isolated },
      { source: "/api/admin/:path*", headers: noIndex },
    ];
  },
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "**",
      },
      {
        protocol: "http",
        hostname: "**",
      },
    ],
  },
};

export default nextConfig;
