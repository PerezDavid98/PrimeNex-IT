/**
 * Locale configuration.
 *
 * `label` is the endonym — the language's name in its own language. Never
 * translate these: someone who only reads German has to find "Deutsch", and
 * "German" in a Chinese interface is useless to them. This is why the selector
 * shows the same six words no matter which locale is active.
 *
 * `hreflang` is deliberately not always equal to the URL segment. The Chinese
 * copy is Simplified, so `zh-Hans` targets script rather than region and
 * reaches readers in the mainland, Singapore and Malaysia alike.
 */
export const locales = [
  { code: "en", label: "English", htmlLang: "en", hreflang: "en", og: "en_US", dir: "ltr" },
  { code: "es", label: "Español", htmlLang: "es", hreflang: "es", og: "es_LA", dir: "ltr" },
  { code: "de", label: "Deutsch", htmlLang: "de", hreflang: "de", og: "de_DE", dir: "ltr" },
  { code: "fr", label: "Français", htmlLang: "fr", hreflang: "fr", og: "fr_FR", dir: "ltr" },
  { code: "pt", label: "Português", htmlLang: "pt-BR", hreflang: "pt", og: "pt_BR", dir: "ltr" },
  { code: "zh", label: "中文", htmlLang: "zh-Hans", hreflang: "zh-Hans", og: "zh_CN", dir: "ltr" },
] as const;

export type Locale = (typeof locales)[number]["code"];

export const localeCodes = locales.map((l) => l.code) as readonly Locale[];

export const defaultLocale: Locale = "en";

export function isLocale(value: string): value is Locale {
  return (localeCodes as readonly string[]).includes(value);
}

export function localeMeta(code: Locale) {
  return locales.find((l) => l.code === code) ?? locales[0];
}
