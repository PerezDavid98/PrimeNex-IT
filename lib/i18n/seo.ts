import { locales, localeMeta, type Locale } from "./config";
import { site } from "@/lib/content";
import { everyLocaleOf, pathFor, type PageKey } from "@/lib/routes";

export function localeUrl(locale: Locale): string {
  return `${site.url}/${locale}`;
}

/** The absolute address of one page in one language. */
export function pageUrl(page: PageKey | "home", locale: Locale): string {
  return `${site.url}${pathFor(page, locale)}`;
}

/**
 * hreflang map for Next's `alternates.languages`.
 *
 * Every locale lists every other locale plus itself — reciprocity is required
 * or Google ignores the whole cluster. `x-default` points at the bare root,
 * which negotiates, so a crawler with no language preference lands somewhere
 * sensible instead of being told English is canonical for everyone.
 */
export function alternateLanguages(page: PageKey | "home" = "home"): Record<string, string> {
  const map: Record<string, string> = {};
  const paths = new Map(everyLocaleOf(page).map((entry) => [entry.locale, entry.path]));
  for (const l of locales) map[l.hreflang] = `${site.url}${paths.get(l.code)}`;
  /* x-default points at the page itself at the root, which negotiates. The
     front door is the root; every other page has no language-free address,
     so English stands in for it. */
  map["x-default"] = page === "home" ? site.url : `${site.url}${pathFor(page, "en")}`;
  return map;
}

export function htmlLang(locale: Locale): string {
  return localeMeta(locale).htmlLang;
}
