import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isLocale, localeCodes, localeMeta, type Locale } from "@/lib/i18n/config";
import { getDictionary } from "@/lib/i18n/dictionaries";
import { alternateLanguages, pageUrl } from "@/lib/i18n/seo";
import { PAGE_KEYS, pageOfSlug, pathFor, slugFor } from "@/lib/routes";
import { ogImageUrl, site, whatsappHref } from "@/lib/content";
import { buildPageSchema } from "@/lib/schema";
import { Services } from "@/components/services";
import { Outcomes } from "@/components/outcomes";
import { Capabilities } from "@/components/capabilities";
import { TechStrip } from "@/components/tech-strip";
import { About } from "@/components/about";
import { Contact } from "@/components/contact";

/**
 * The four pages the menu names.
 *
 * One route, because they differ in what they hold and in nothing else: the
 * address says which, and the address is translated, so /es/capacidades and
 * /de/kompetenzen are the same page. Anything else is a 404 rather than a
 * render on demand; the site is a static export and there is nothing to
 * render it with.
 */
export const dynamicParams = false;

export function generateStaticParams({ params }: { params: { locale: string } }) {
  const locale = (isLocale(params.locale) ? params.locale : "en") as Locale;
  return PAGE_KEYS.map((key) => ({ page: slugFor(key, locale) }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; page: string }>;
}): Promise<Metadata> {
  const { locale: raw, page: slug } = await params;
  if (!isLocale(raw)) return {};
  const locale = raw as Locale;
  const key = pageOfSlug(locale, slug);
  if (!key) return {};

  const dict = getDictionary(locale);
  /* The heading on the page is one or two words, because the reader already
     knows where they are. A search result is read cold: the title has to say
     what the page is about and the description has to give a reason to open
     it, so both are written for that, per page and per language. */
  const { title, description } = dict.meta.pages[key];
  const url = pageUrl(key, locale);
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
    alt: title,
  };

  return {
    title,
    description,
    openGraph: {
      type: "website",
      locale: localeMeta(locale).og,
      alternateLocale: localeCodes
        .filter((code) => code !== locale)
        .map((code) => localeMeta(code).og),
      url,
      siteName: site.name,
      title,
      description,
      images: [card],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [card],
    },
    alternates: {
      canonical: url,
      languages: alternateLanguages(key),
    },
  };
}

export default async function SitePage({
  params,
}: {
  params: Promise<{ locale: string; page: string }>;
}) {
  const { locale: raw, page: slug } = await params;
  if (!isLocale(raw)) notFound();
  const locale = raw as Locale;
  const key = pageOfSlug(locale, slug);
  if (!key) notFound();

  const dict = getDictionary(locale);
  const waHref = whatsappHref(dict.whatsapp.prefill);
  const contactHref = pathFor("contact", locale);

  return (
    /* Each page opens with its own section, and that section's title is
       the page's heading: `lead` is what says so, and it is set once here
       rather than guessed inside four components. */
    <main id="main" className="page-top">
      {key === "services" && (
        <>
          <Services services={dict.services} moreHref={pathFor("capabilities", locale)} lead />
          {/* What the work is for, on the page about the work. */}
          <Outcomes
            outcomes={dict.outcomes}
            counts={{
              services: dict.services.groups.length,
              capabilities: dict.capabilities.items.length,
              companies: dict.partners.companies.length,
              certifications: dict.partners.certs.length,
            }}
          />
        </>
      )}

      {key === "capabilities" && (
        <>
          <Capabilities capabilities={dict.capabilities} ctaHref={contactHref} lead />
          {/* Every platform and tool, under the areas that use them. */}
          <TechStrip tech={dict.techStrip} />
        </>
      )}

      {key === "about" && <About about={dict.about} partners={dict.partners} lead />}

      {key === "contact" && (
        <Contact
          contact={dict.contact}
          whatsappHref={waHref}
          whatsappLabel={dict.whatsapp.label}
          lead
        />
      )}

      {/* This page, named and placed: the trail a result can show in place
          of the address. */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(buildPageSchema(locale, key)) }}
      />
    </main>
  );
}
