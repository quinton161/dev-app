import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Compute runs the standalone build output.
  output: "standalone",
  // pdf.js loads its own worker file at runtime. Bundling it into the server
  // output loses that file, so the packages stay external and are required
  // from node_modules instead.
  serverExternalPackages: ["pdf-parse", "pdfjs-dist"],
  experimental: {
    agentFeedback: true,
  },
  cacheComponents: false,
  partialPrefetching: false,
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
