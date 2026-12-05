import type { MetadataRoute } from "next";
import { site } from "@/lib/content";
import { getDictionary } from "@/lib/i18n/dictionaries";
import { defaultLocale } from "@/lib/i18n/config";

/* Written once at build time: the site is a static export. */
export const dynamic = "force-static";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: `${site.name}: ${getDictionary(defaultLocale).meta.tagline}`,
    short_name: site.name,
    description: getDictionary(defaultLocale).meta.ogDescription,
    start_url: `/${defaultLocale}`,
    display: "standalone",
    // The page's own ground (layout.tsx's themeColor), so an installed copy
    // opens dark like the site rather than on a white flash.
    background_color: "#141518",
    theme_color: "#141518",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
