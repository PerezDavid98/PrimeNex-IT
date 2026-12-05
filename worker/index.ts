import { site } from "../lib/content";
import { isLocale } from "../lib/i18n/config";
import { LOCALE_COOKIE, negotiate, readCookie } from "../lib/i18n/negotiate";

type Env = { ASSETS: { fetch(request: Request): Promise<Response> } };

/* The one address the site answers at, and the bare domain that should
   hand its visitors to it. */
const canonical = new URL(site.url);
const bare = canonical.hostname.replace(/^www\./, "");

/**
 * The only code that runs on a request, and only for the bare root:
 * wrangler.jsonc runs it first for "/" and nowhere else. Every page, script
 * and photograph is a file in ./out that Cloudflare serves without invoking
 * it, and a path that matches no file gets out/404.html with a 404 status.
 *
 * There is no page at "/", so it sends the reader to their language: the one
 * they chose before (the switcher's cookie), else the best match for the
 * browser's languages. 307 and no-store, since the answer differs per reader.
 * On the bare domain it moves them to www in the same step. (Deep links on
 * the bare domain are served as they are; their canonical link names www.)
 */
export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname !== "/") return env.ASSETS.fetch(request);

    const origin = url.hostname === bare && bare !== canonical.hostname ? canonical.origin : url.origin;
    const cookie = readCookie(request.headers.get("cookie"), LOCALE_COOKIE);
    const chosen = cookie && isLocale(cookie) ? cookie : negotiate(request.headers.get("accept-language"));
    const target = `/${chosen}${url.search}`;

    return new Response(null, {
      status: 307,
      headers: {
        // Relative unless it changes host, so it holds wherever this runs.
        Location: origin === url.origin ? target : `${origin}${target}`,
        "Cache-Control": "no-store",
        Vary: "Accept-Language, Cookie",
      },
    });
  },
};
