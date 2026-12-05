import { site } from "../lib/content";
import { isLocale } from "../lib/i18n/config";
import { LOCALE_COOKIE, negotiate, readCookie } from "../lib/i18n/negotiate";

type Env = { ASSETS: { fetch(request: Request): Promise<Response> } };

/* The one address the site answers at, and the bare domain that should
   hand its visitors to it. */
const canonical = new URL(site.url);
const bare = canonical.hostname.replace(/^www\./, "");

/**
 * The only code that runs on a request. Everything else (every page, script,
 * photograph) is a file in ./out, served by Cloudflare without invoking this.
 *
 * The Worker sees three kinds of request:
 *   - "/" (wrangler.jsonc runs it first there): there is no page at the bare
 *     root, so it sends the reader to their language: the one they chose
 *     before (the switcher's cookie), else the best match for the browser's
 *     languages. 307 and no-store, since the answer differs per reader.
 *   - anything on the bare domain that reaches it: sent on to www.
 *   - a path that matches no file: the assets' 404 page, with a 404 status.
 *
 * Deep links on the bare domain that do match a file are served as they are,
 * without reaching the Worker; their canonical link names the www address.
 */
export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const origin = url.hostname === bare && bare !== canonical.hostname ? canonical.origin : url.origin;

    if (url.pathname === "/") {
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
    }

    if (origin !== url.origin) {
      return Response.redirect(`${origin}${url.pathname}${url.search}`, 301);
    }

    if (request.method !== "GET" && request.method !== "HEAD") {
      return new Response("Not found", { status: 404 });
    }

    return env.ASSETS.fetch(request);
  },
};
