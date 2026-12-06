/**
 * Locale-independent facts. Everything a human reads lives in lib/i18n/*.json;
 * what stays here is what does not change with language — the company's
 * identity, its contact channels and its URLs.
 */

export const site = {
  name: "PrimeNex IT",
  domain: "primenexit.net",
  url: "https://www.primenexit.net",
  location: "Cartago, Costa Rica",
  phone: "+506 6485-7076",
  phoneHref: "+50664857076",
  email: "info@primenexit.net",
  linkedin: "https://www.linkedin.com/company/primenex-it",
  instagram: "https://www.instagram.com",
  facebook: "https://www.facebook.com",
} as const;

/**
 * Click-to-chat. No API, no Meta account, no per-message cost: wa.me opens the
 * visitor's own WhatsApp with the conversation already addressed to us.
 *
 * Digits only, country code first, no plus sign or spaces.
 */
export const whatsappNumber = "50664857076";

/** The prefilled message is translated, so the link is built per locale. */
export function whatsappHref(prefill: string): string {
  return `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(prefill)}`;
}

/** Section indices, shared by the nav, the headings and the service tabs. */
export const SECTION_IDS = ["services", "capabilities", "about", "contact"] as const;
export type SectionId = (typeof SECTION_IDS)[number];

/**
 * The share card's address, with a stamp on it.
 *
 * WhatsApp, LinkedIn and the rest keep a copy of whatever they fetched the
 * first time somebody sent the link, and none of them offers a way to clear
 * it. So when the card is redrawn, the old one goes on being shown for as
 * long as that copy lives, and the only thing that reliably reaches a reader
 * is a URL the service has never seen.
 *
 * The stamp is the card's own contents, folded into six characters: it
 * changes when the card changes and not when anything else does, so a
 * redeploy that touches nothing here keeps the copy that is already out
 * there. OG_DESIGN is for when the drawing changes but the words do not.
 */
const OG_DESIGN = "2";

function stamp(...parts: string[]): string {
  /* FNV-1a. Not a security hash: a short, stable fingerprint of the words
     the card prints, and it has to agree between the build and the page. */
  let h = 0x811c9dc5;
  for (const char of parts.join("\u0000")) {
    h ^= char.codePointAt(0)!;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(36).padStart(6, "0").slice(-6);
}

export function ogImageUrl(
  locale: string,
  card: { headline: string; kicker: string; tagline: string; practices: readonly string[] },
): string {
  const rev = stamp(OG_DESIGN, card.headline, card.kicker, card.tagline, ...card.practices);
  return `/${locale}/og.png?v=${rev}`;
}
