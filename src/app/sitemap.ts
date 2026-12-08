import type { MetadataRoute } from "next";

const SITE = process.env.NEXT_PUBLIC_SITE_URL ?? "https://rideh4.vercel.app";

/** Public pages for search engines. */
export default function sitemap(): MetadataRoute.Sitemap {
  return ["", "/find", "/publish", "/login", "/register", "/safety", "/privacy", "/terms", "/contact"].map((path) => ({
    url: `${SITE}${path}`,
    changeFrequency: path === "" || path === "/find" ? "daily" : "monthly",
    priority: path === "" ? 1 : 0.6,
  }));
}
