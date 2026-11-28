import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false,
  redirects: async () => [
    { source: "/doom-pixels", destination: "/doom-grid", permanent: true },
  ],
};

export default nextConfig;
