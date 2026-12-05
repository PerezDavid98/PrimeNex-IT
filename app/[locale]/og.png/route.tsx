import { ImageResponse } from "next/og";
import { isLocale, localeCodes, type Locale } from "@/lib/i18n/config";
import { getDictionary } from "@/lib/i18n/dictionaries";
import { site } from "@/lib/content";

const size = { width: 1200, height: 630 };

/* A file of its own, at /<locale>/og.png, rather than the opengraph-image
   convention: the site is a static export, and a static host types what it
   serves by extension. Crawlers that are strict about Content-Type (Facebook's
   is) reject an image served without one. */
export const dynamic = "force-static";
export const dynamicParams = false;

export function generateStaticParams() {
  return localeCodes.map((locale) => ({ locale }));
}

/**
 * Share card, generated rather than drawn, so it always carries the headline in
 * the language of the page that was shared.
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ locale: string }> },
) {
  const { locale: raw } = await params;
  const locale: Locale = isLocale(raw) ? raw : "en";
  const dict = getDictionary(locale);

  return new ImageResponse(
    (
      <div
        style={{
          height: "100%",
          width: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: "#0b0b0c",
          color: "#ffffff",
          padding: "72px 80px",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <div
            style={{
              width: 18,
              height: 20,
              background: "#00a8cc",
              clipPath: "polygon(50% 0%, 93.3% 25%, 93.3% 75%, 50% 100%, 6.7% 75%, 6.7% 25%)",
            }}
          />
          <div style={{ fontSize: 26, letterSpacing: 4, fontWeight: 600 }}>PRIMENEX IT</div>
        </div>

        <div
          style={{
            fontSize: dict.hero.headline.length > 55 ? 62 : 74,
            lineHeight: 1.05,
            letterSpacing: -2.2,
            fontWeight: 500,
            maxWidth: 960,
          }}
        >
          {dict.hero.headline}
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 22 }}>
          <div style={{ height: 1, background: "#00a8cc", width: "100%" }} />
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              fontSize: 20,
              letterSpacing: 2,
              color: "#9aa4ad",
            }}
          >
            <div>{dict.practiceIndex.join("  ·  ")}</div>
            <div>{site.location}</div>
          </div>
        </div>
      </div>
    ),
    size,
  );
}
