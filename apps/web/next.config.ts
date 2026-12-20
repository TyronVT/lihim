import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // The vote path must not leak where the voter came from; the relay is on another origin.
  // The landing page lived at /welcome before it became "/".
  async redirects() {
    return [
      { source: "/welcome", destination: "/", permanent: false },
      // The pages that only explain are all below /info.
      { source: "/privacy", destination: "/info/privacy", permanent: false },
      { source: "/treasury/limits", destination: "/info/limits", permanent: false },
    ];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
};

export default nextConfig;
