import { localeCodes, type Locale } from "./i18n/config";

/**
 * The pages, and their address in each language.
 *
 * The site was one document with four anchors in it: pressing "Capacidades"
 * in the menu dropped you somewhere in the middle of the same endless scroll,
 * which is no more of a destination than scrolling there yourself. A menu
 * that names four things should lead to four places.
 *
 * Addresses are translated, because a Spanish reader is handed
 * /es/capacidades and not /es/capabilities, and the address bar is read. They
 * stay ASCII and hyphenated: a slug with an accent in it survives most of the
 * trip and then arrives percent-encoded in somebody's chat window.
 *
 * Chinese keeps the English slugs. A Han-character path is legal and it is
 * also 36 characters of %E5%9F%BA once it has been through a mail client.
 */

export const PAGE_KEYS = ["services", "capabilities", "about", "contact"] as const;
export type PageKey = (typeof PAGE_KEYS)[number];

const SLUGS: Record<PageKey, Record<Locale, string>> = {
  services: {
    en: "services",
    es: "servicios",
    de: "leistungen",
    fr: "services",
    pt: "servicos",
    zh: "services",
  },
  capabilities: {
    en: "capabilities",
    es: "capacidades",
    de: "kompetenzen",
    fr: "competences",
    pt: "capacidades",
    zh: "capabilities",
  },
  about: {
    en: "about",
    es: "nosotros",
    de: "ueber-uns",
    fr: "a-propos",
    pt: "sobre",
    zh: "about",
  },
  contact: {
    en: "contact",
    es: "contacto",
    de: "kontakt",
    fr: "contact",
    pt: "contato",
    zh: "contact",
  },
};

export function slugFor(page: PageKey, locale: Locale): string {
  return SLUGS[page][locale];
}

/** Where a page lives, as a path from the root. "home" is the locale itself. */
export function pathFor(page: PageKey | "home", locale: Locale): string {
  return page === "home" ? `/${locale}` : `/${locale}/${SLUGS[page][locale]}`;
}

/** Which page an address names, or null if that locale has no such page. */
export function pageOfSlug(locale: Locale, slug: string): PageKey | null {
  return PAGE_KEYS.find((key) => SLUGS[key][locale] === slug) ?? null;
}

/**
 * The same page in every language, for hreflang and for the language
 * switcher. A reader who changes language on the capabilities page wants the
 * capabilities page, not the front door.
 */
export function everyLocaleOf(page: PageKey | "home"): { locale: Locale; path: string }[] {
  return localeCodes.map((locale) => ({ locale, path: pathFor(page, locale) }));
}

/** Every address the site has, for the sitemap. */
export function everyPage(): { page: PageKey | "home"; locale: Locale; path: string }[] {
  const pages: (PageKey | "home")[] = ["home", ...PAGE_KEYS];
  return pages.flatMap((page) =>
    localeCodes.map((locale) => ({ page, locale, path: pathFor(page, locale) })),
  );
}
