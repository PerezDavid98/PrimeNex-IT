import { site, whatsappHref } from "./content";
import { getDictionary } from "./i18n/dictionaries";
import { localeCodes, localeMeta, type Locale } from "./i18n/config";
import { localeUrl, pageUrl } from "./i18n/seo";
import type { PageKey } from "./routes";

/**
 * Who we are and what site this is, per locale. One graph, so the
 * organization, the site and the service catalog reference each other instead
 * of being three disconnected blobs, and so the description Google reads is in
 * the language of the page it read it on.
 *
 * This part is the same on every page, so the layout writes it. What differs
 * page by page is below, in buildPageSchema.
 */
export function buildSiteSchema(locale: Locale) {
  const dict = getDictionary(locale);
  const url = localeUrl(locale);
  const orgId = `${site.url}/#organization`;
  const siteId = `${site.url}/#website`;

  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": ["Organization", "ProfessionalService"],
        "@id": orgId,
        name: site.name,
        alternateName: "PrimeNex",
        url: site.url,
        logo: {
          "@type": "ImageObject",
          url: `${site.url}/logo.png`,
          width: 943,
          height: 392,
        },
        image: `${url}/og.png`,
        telephone: site.phone,
        email: site.email,
        /* WhatsApp is the way in: the same number, with the link a search
           engine can offer as the contact action. */
        contactPoint: {
          "@type": "ContactPoint",
          contactType: "sales",
          telephone: site.phone,
          email: site.email,
          url: whatsappHref(dict.whatsapp.prefill),
        },
        description: dict.about.mission,
        slogan: dict.meta.tagline,
        sameAs: [site.linkedin],
        address: {
          "@type": "PostalAddress",
          addressLocality: "Cartago",
          addressRegion: "Cartago",
          addressCountry: "CR",
        },
        areaServed: [
          { "@type": "Country", name: "Costa Rica" },
          { "@type": "Place", name: "Latin America" },
          { "@type": "Country", name: "United States" },
        ],
        /* Every platform, language and practice the page names, once each. */
        knowsAbout: [
          ...new Set([
            ...dict.services.groups.map((group) => group.tab),
            ...dict.techStrip.groups.flatMap((group) => group.items),
            ...dict.capabilities.items.flatMap((item) => item.groups.flatMap((group) => group.items)),
          ]),
        ],
        hasOfferCatalog: {
          "@type": "OfferCatalog",
          name: dict.services.label,
          itemListElement: dict.services.groups.map((group) => ({
            "@type": "OfferCatalog",
            name: group.tab,
            itemListElement: group.items.map((item) => ({
              "@type": "Offer",
              itemOffered: {
                "@type": "Service",
                name: item.title,
                description: item.body,
                provider: { "@id": orgId },
              },
            })),
          })),
        },
      },
      {
        "@type": "WebSite",
        "@id": siteId,
        url: site.url,
        name: site.name,
        /* The site as a whole is in all six; each page says its own below. */
        inLanguage: localeCodes.map((code) => localeMeta(code).htmlLang),
        publisher: { "@id": orgId },
      },
    ],
  };
}

/**
 * The page the reader is on, and the trail back to the front door.
 *
 * A WebPage node that said "this is the home page" was being written into
 * every page of the locale, because the layout is what wrote it and the
 * layout does not know which page it is wrapping. Each page writes its own
 * now, with its own address, title and description, and the four inner pages
 * add the breadcrumb that a result can show in place of a bare URL.
 */
export function buildPageSchema(locale: Locale, page: PageKey | "home") {
  const dict = getDictionary(locale);
  const url = pageUrl(page, locale);
  const home = localeUrl(locale);
  const meta = page === "home" ? dict.meta : dict.meta.pages[page];

  const webPage = {
    "@type": "WebPage",
    "@id": `${url}#webpage`,
    url,
    name: meta.title,
    description: meta.description,
    isPartOf: { "@id": `${site.url}/#website` },
    about: { "@id": `${site.url}/#organization` },
    inLanguage: localeMeta(locale).htmlLang,
    primaryImageOfPage: {
      "@type": "ImageObject",
      url: `${home}/og.png`,
      width: 1200,
      height: 630,
    },
  };

  /* Two steps is the whole site: the front door and the page. A trail with
     one step in it is not a trail, so the home page has none. */
  const breadcrumb =
    page === "home"
      ? []
      : [
          {
            "@type": "BreadcrumbList",
            "@id": `${url}#breadcrumb`,
            itemListElement: [
              { "@type": "ListItem", position: 1, name: site.name, item: home },
              { "@type": "ListItem", position: 2, name: dict.nav[page], item: url },
            ],
          },
        ];

  return { "@context": "https://schema.org", "@graph": [webPage, ...breadcrumb] };
}
