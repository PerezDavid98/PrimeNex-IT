// Tells the IndexNow search engines (Bing, Yandex, Naver, Seznam, Yep and
// the others that share submissions) that the site's pages changed, right
// after a deploy, instead of waiting for them to crawl. Run by `npm run
// deploy` once Wrangler has published, and by the Deploy workflow on every
// push to main once the live site serves the key file.
//
// The URLs come from the sitemap the build wrote; the key is the one file in
// public/ named <32 hex characters>.txt whose content is that same name,
// which is how IndexNow checks the site is ours.
import { readdirSync, readFileSync } from "node:fs";

const keyFile = readdirSync("public").find((name) => /^[0-9a-f]{32}\.txt$/.test(name));
if (!keyFile) {
  console.log("IndexNow: no key file in public/, skipped");
  process.exit(0);
}
const key = keyFile.slice(0, -4);

const sitemap = readFileSync("out/sitemap.xml", "utf8");
const urlList = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);
const host = new URL(urlList[0]).host;

const response = await fetch("https://api.indexnow.org/indexnow", {
  method: "POST",
  headers: { "Content-Type": "application/json; charset=utf-8" },
  body: JSON.stringify({ host, key, keyLocation: `https://${host}/${keyFile}`, urlList }),
});

// 200 and 202 both mean accepted. A failure here never fails the deploy:
// the site is already live, and the engines will crawl it anyway.
console.log(`IndexNow: ${response.status} ${response.statusText} for ${urlList.length} pages on ${host}`);
if (!response.ok) console.log(await response.text());
