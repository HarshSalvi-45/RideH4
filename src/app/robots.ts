import type { MetadataRoute } from "next";

const SITE = process.env.NEXT_PUBLIC_SITE_URL ?? "https://rideh4.vercel.app";

/** Lets search engines list the public pages; private pages are left out. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/admin", "/dashboard", "/requests", "/history", "/notifications", "/profile", "/api/"] },
    sitemap: `${SITE}/sitemap.xml`,
  };
}
