import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  { key: "X-DNS-Prefetch-Control", value: "off" },
];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: securityHeaders,
      },
    ];
  },
  async redirects() {
    // blueprint §2.3 route aliases -> canonical routes
    return [
      { source: "/climate/projects", destination: "/projects?mission=climate", permanent: true },
      { source: "/climate/report", destination: "/concerns", permanent: true },
      { source: "/our-work", destination: "/programmes", permanent: true },
      { source: "/volunteer", destination: "/get-involved/volunteer", permanent: true },
    ];
  },
};

export default nextConfig;
