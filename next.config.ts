import type { NextConfig } from "next";

/**
 * Browser security headers for every page (Part 19 audit, CSP added in Part 22).
 * The Content-Security-Policy lists every outside service the site uses: Supabase, OpenStreetMap
 * (map tiles, place search, road routes), the Leaflet files on unpkg and Razorpay Checkout.
 * It is sent only in production: development mode needs eval and a websocket for hot reload.
 */
const supabase = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const supabaseWs = supabase.replace(/^https:/, "wss:");
const csp = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' https://unpkg.com https://checkout.razorpay.com https://*.razorpay.com",
  "style-src 'self' 'unsafe-inline' https://unpkg.com",
  "img-src 'self' data: blob: https://tile.openstreetmap.org https://*.tile.openstreetmap.org https://unpkg.com https://*.razorpay.com",
  `connect-src 'self' ${supabase} ${supabaseWs} https://router.project-osrm.org https://nominatim.openstreetmap.org https://*.razorpay.com`,
  "frame-src https://api.razorpay.com https://checkout.razorpay.com https://*.razorpay.com",
  "font-src 'self' data:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self' https://*.razorpay.com",
  "frame-ancestors 'self'",
].join("; ");

const securityHeaders = [
  { key: "X-Frame-Options", value: "SAMEORIGIN" }, // other sites cannot embed RideH4 (clickjacking)
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: 'camera=(), microphone=(), geolocation=(self), payment=(self "https://api.razorpay.com" "https://checkout.razorpay.com")' },
  ...(process.env.NODE_ENV === "production" ? [{ key: "Content-Security-Policy", value: csp }] : []),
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
