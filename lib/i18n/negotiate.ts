import { localeCodes, defaultLocale, type Locale } from "./config";

/** Written by the switcher on an explicit choice; read at the bare root. */
export const LOCALE_COOKIE = "pnx_locale";

/**
 * Accept-Language negotiation.
 *
 * Walks the header by descending q-value and truncates subtags, so `es-CR`
 * matches `es` and `zh-Hans-CN` matches `zh`. A hint, never a cage: the cookie
 * set by an explicit choice in the switcher always wins over the header.
 *
 * Relative imports only: the Cloudflare Worker at the root bundles this file
 * too, outside Next's path aliases.
 */
export function negotiate(header: string | null): Locale {
  if (!header) return defaultLocale;

  const ranked = header
    .split(",")
    .map((part) => {
      const [tag, ...params] = part.trim().split(";");
      const q = params.find((p) => p.trim().startsWith("q="));
      return { tag: tag.trim().toLowerCase(), q: q ? Number(q.split("=")[1]) || 0 : 1 };
    })
    .filter((entry) => entry.tag && entry.q > 0)
    .sort((a, b) => b.q - a.q);

  for (const { tag } of ranked) {
    if (tag === "*") break;
    let candidate = tag;
    while (candidate) {
      const hit = localeCodes.find((code) => code === candidate);
      if (hit) return hit;
      const cut = candidate.lastIndexOf("-");
      if (cut === -1) break;
      candidate = candidate.slice(0, cut);
    }
  }

  return defaultLocale;
}

/** The value of one cookie in a Cookie header, or null. */
export function readCookie(header: string | null, name: string): string | null {
  if (!header) return null;
  for (const part of header.split(";")) {
    const [key, ...value] = part.trim().split("=");
    if (key === name) return decodeURIComponent(value.join("="));
  }
  return null;
}
