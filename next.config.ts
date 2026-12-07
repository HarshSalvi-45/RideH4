import type { NextConfig } from "next";

/**
 * Browser security headers for every page (Part 19 audit).
 * A full Content-Security-Policy is not set: Next.js development mode needs inline scripts,
 * and a wrong policy would break the site. See documentation/18-testing-report.md.
 */
const securityHeaders = [
  { key: "X-Frame-Options", value: "SAMEORIGIN" }, // other sites cannot embed RideH4 (clickjacking)
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: 'camera=(), microphone=(), geolocation=(self), payment=(self "https://api.razorpay.com" "https://checkout.razorpay.com")' },
];

const nextConfig: NextConfig = {
  // Pin the project root so a stray package-lock.json in a parent folder is ignored
  outputFileTracingRoot: process.cwd(),
  reactStrictMode: true,
  poweredByHeader: false,
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
