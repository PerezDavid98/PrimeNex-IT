import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import { Manrope } from "next/font/google";
import { localeCodes, isLocale, localeMeta, type Locale } from "@/lib/i18n/config";
import { getDictionary } from "@/lib/i18n/dictionaries";
import { alternateLanguages, localeUrl } from "@/lib/i18n/seo";
import { buildSiteSchema } from "@/lib/schema";
import { ogImageUrl, site, whatsappHref } from "@/lib/content";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { ChannelDock } from "@/components/ui/channels";
import { TechField } from "@/components/ui/tech-field";
import "../globals.css";

/**
 * One family across the whole page, with weight doing the work a second
 * typeface would otherwise be hired for. Manrope is geometric and a little
 * idiosyncratic in its terminals — not the family anyone reaches for by
 * default, and it holds up at display sizes and at 15px alike.
 */
const manrope = Manrope({
  variable: "--font-manrope",
  subsets: ["latin"],
  /* Only the weights the page actually sets. 800 was being downloaded and
     never used by a single element. */
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

/** Six locales, six prerendered documents. */
export function generateStaticParams() {
  return localeCodes.map((locale) => ({ locale }));
}

/** Anything outside the six is a 404, not an on-demand render. */
export const dynamicParams = false;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};

  const dict = getDictionary(locale);
  const url = localeUrl(locale);
  const card = {
    url: ogImageUrl(locale, {
      headline: dict.hero.headline,
      kicker: dict.hero.kicker,
      tagline: dict.meta.tagline,
      practices: dict.practiceIndex,
    }),
    width: 1200,
    height: 630,
    type: "image/png",
    alt: dict.meta.title,
  };

  return {
    metadataBase: new URL(site.url),
    title: dict.meta.title,
    description: dict.meta.description,
    authors: [{ name: site.name, url: site.url }],
    openGraph: {
      type: "website",
      locale: localeMeta(locale).og,
      alternateLocale: localeCodes.filter((code) => code !== locale).map((code) => localeMeta(code).og),
      url,
      siteName: site.name,
      title: dict.meta.title,
      description: dict.meta.ogDescription,
      images: [card],
    },
    twitter: {
      card: "summary_large_image",
      title: dict.meta.title,
      description: dict.meta.ogDescription,
      images: [card],
    },
    // The real mark, made from the logo by scripts/make-icons.mjs: the .ico
    // carries 16, 32 and 48 for tabs and for Google, which asks for a
    // multiple of 48; iOS takes its own, on the page's ground.
    icons: {
      icon: [
        { url: "/favicon.ico", sizes: "16x16 32x32 48x48" },
        { url: "/icon-192.png", type: "image/png", sizes: "192x192" },
      ],
      apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
    },
    alternates: {
      canonical: url,
      languages: alternateLanguages(),
    },
    robots: {
      index: true,
      follow: true,
      googleBot: {
        index: true,
        follow: true,
        "max-image-preview": "large",
        "max-snippet": -1,
        "max-video-preview": -1,
      },
    },
    category: "technology",
  };
}

export const viewport: Viewport = {
  themeColor: "#141518",
  colorScheme: "dark",
};

export default async function LocaleLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();

  const meta = localeMeta(locale as Locale);
  const dict = getDictionary(locale as Locale);
  const waHref = whatsappHref(dict.whatsapp.prefill);

  return (
    <html
      lang={meta.htmlLang}
      dir={meta.dir}
      className={`${manrope.variable} antialiased`}
    >
      <body>
        <a
          href="#main"
          className="btn btn-solid sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-[100]"
        >
          {dict.a11y.skipToContent}
        </a>

        {/* The live field behind everything. First in the document so it is
            painted first; fixed, so it takes no space. */}
        <TechField />

        {/* The chrome belongs to the whole locale, not to any one page: the
            header, the footer and the dock are the same on all five, and a
            page that had to assemble its own would be a page that could get
            one of them wrong. */}
        <SiteHeader
          locale={locale as Locale}
          nav={dict.nav}
          cta={dict.cta}
          a11y={dict.a11y}
          phone={site.phone}
        />

        {children}

        <SiteFooter
          locale={locale as Locale}
          footer={dict.footer}
          nav={dict.nav}
          serviceTabs={dict.services.groups.map((g) => g.tab)}
          whatsappHref={waHref}
          whatsappLabel={dict.whatsapp.label}
        />

        <ChannelDock whatsappHref={waHref} whatsappLabel={dict.whatsapp.label} a11y={dict.a11y} />

        {/* Who we are and what site this is. The page the reader is on says
            so itself, in its own file. */}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(buildSiteSchema(locale as Locale)),
          }}
        />
      </body>
    </html>
  );
}
