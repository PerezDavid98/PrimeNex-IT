import type { MetadataRoute } from "next";
import { alternateLanguages, pageUrl } from "@/lib/i18n/seo";
import { everyPage } from "@/lib/routes";

/**
 * Every page in every locale, and every entry carrying the full alternates
 * map for that page. hreflang has to be reciprocal, and it has to point at
 * the same page in each language: the capabilities page in Spanish is an
 * alternate of the capabilities page in German, not of the German home page.
 */
/* Written once at build time: the site is a static export. */
export const dynamic = "force-static";

export default function sitemap(): MetadataRoute.Sitemap {
  const lastModified = new Date();

  return everyPage().map(({ page, locale }) => ({
    url: pageUrl(page, locale),
    lastModified,
    changeFrequency: "monthly" as const,
    priority: page === "home" ? 1 : 0.8,
    alternates: { languages: alternateLanguages(page) },
  }));
}
