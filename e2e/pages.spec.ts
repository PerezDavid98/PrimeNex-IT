import { test, expect } from "@playwright/test";
import { PAGE_KEYS, pathFor, slugFor } from "../lib/routes";
import { localeCodes } from "../lib/i18n/config";
import en from "../lib/i18n/en.json";

/**
 * The site is five pages now, not one scroll with four anchors in it. What
 * these tests hold to is the part a reader can feel: every address the menu
 * offers exists, it says where you are, changing language keeps you there,
 * and the front door leads on rather than holding everything itself.
 */

test("every page exists in every language, with one heading and its own title", async ({
  request,
}) => {
  for (const locale of localeCodes) {
    for (const key of ["home", ...PAGE_KEYS] as const) {
      const path = pathFor(key, locale);
      const response = await request.get(path);
      expect(response.status(), `${path} did not answer`).toBe(200);

      const html = await response.text();
      expect(html.match(/<h1[\s>]/g) ?? [], `${path} headings`).toHaveLength(1);
      // A page of its own is a page with a title of its own.
      const title = /<title>([^<]*)<\/title>/.exec(html)?.[1] ?? "";
      expect(title, `${path} title`).toContain("PrimeNex IT");
      if (key !== "home") expect(title.length, `${path} title`).toBeGreaterThan("PrimeNex IT".length);
    }
  }
});

test("the address is translated with the page", async ({ request }) => {
  // The Spanish reader is handed /es/capacidades, and the English slug is
  // not quietly served under it as well.
  expect((await request.get("/es/capacidades")).status()).toBe(200);
  expect((await request.get("/es/capabilities")).status()).toBe(404);
  expect((await request.get("/en/capacidades")).status()).toBe(404);
});

test("the menu says which page you are on", async ({ page }, testInfo) => {
  test.skip(!testInfo.project.name.startsWith("desktop"), "the bar menu is the wide one");

  for (const key of PAGE_KEYS) {
    await page.goto(pathFor(key, "en"));
    const current = page.locator('header nav a[aria-current="page"]');
    await expect(current).toHaveCount(1);
    await expect(current).toHaveText(en.nav[key]);
    await expect(current).toHaveAttribute("href", pathFor(key, "en"));
  }
});

test("the front door leads on, and carries none of the four pages itself", async ({ page }) => {
  await page.goto("/en");

  // Hero, symptoms, and the three ways on. The sections that moved are not
  // hiding on this page under another name.
  const cards = page.locator(".wf__card");
  await expect(cards).toHaveCount(3);
  for (const [index, key] of (["services", "capabilities", "about"] as const).entries()) {
    await expect(cards.nth(index)).toHaveAttribute("href", pathFor(key, "en"));
  }
  for (const id of ["#services", "#capabilities", "#about", "#contact"]) {
    await expect(page.locator(id)).toHaveCount(0);
  }

  // And the way on actually goes there.
  await cards.first().click();
  await expect(page).toHaveURL(new RegExp(`${pathFor("services", "en")}/?$`));
  await expect(page.locator("#services")).toHaveCount(1);
});

test("changing language keeps the page you are reading", async ({ page }) => {
  await page.goto(pathFor("capabilities", "en"));
  await page.locator(".lang__trigger").click();

  const option = page.locator(`.lang__option[href="${pathFor("capabilities", "de")}"]`);
  await expect(option).toHaveCount(1);
  await option.click();

  await expect(page).toHaveURL(new RegExp(`/de/${slugFor("capabilities", "de")}/?$`));
  await expect(page.locator("html")).toHaveAttribute("lang", "de");
  await expect(page.locator("#capabilities")).toHaveCount(1);
});

test("each page points at itself, and at its twin in every other language", async ({ page }) => {
  await page.goto(pathFor("about", "es"));

  const canonical = page.locator('link[rel="canonical"]');
  await expect(canonical).toHaveAttribute("href", `https://www.primenexit.net${pathFor("about", "es")}`);

  // Six languages and x-default, every one of them the same page.
  await expect(page.locator('link[rel="alternate"]')).toHaveCount(7);
  for (const locale of localeCodes) {
    await expect(
      page.locator(`link[rel="alternate"][href$="${pathFor("about", locale)}"]`),
    ).not.toHaveCount(0);
  }
});

test("the footer leads to the four pages, not to four anchors", async ({ page }) => {
  await page.goto(pathFor("contact", "es"));

  for (const key of PAGE_KEYS) {
    await expect(
      page.locator(`footer a[href="${pathFor(key, "es")}"]`).first(),
    ).toHaveCount(1);
  }
  await expect(page.locator('footer a[href^="#"]')).toHaveCount(0);
});

test("the WhatsApp button is one line in every language, and says it alone", async ({ page }) => {
  for (const locale of localeCodes) {
    await page.goto(pathFor("contact", locale));
    await page.evaluate(() => document.fonts.ready);

    // As tall as one line of itself, which is what one line means. Asked
    // of the box rather than of the line count, because WebKit hands back
    // no line boxes at all for a flex item.
    const label = page.locator(".wa-cta__label");
    const lines = await label.evaluate((el) => {
      const style = getComputedStyle(el);
      const line = parseFloat(style.lineHeight) || parseFloat(style.fontSize) * 1.3;
      return el.getBoundingClientRect().height / line;
    });
    expect(lines, `${locale}: the label broke across lines`).toBeLessThan(1.5);

    // And it is one line because it fits, not because the end was cut off.
    const fits = await page
      .locator(".wa-cta")
      .evaluate((el) => el.scrollWidth <= Math.ceil(el.clientWidth) + 1);
    expect(fits, `${locale}: the label overflows the button`).toBe(true);

    // Nothing under it explaining what a green WhatsApp button does.
    await expect(page.locator(".wa-cta").locator("xpath=../following-sibling::p")).toHaveCount(0);
  }
});

test("the share card is stamped, so a new card is a new address", async ({ page, request }) => {
  // WhatsApp and the rest keep the first copy they fetched and offer no way
  // to clear it. The stamp is the card's own contents, so a redrawn card
  // arrives at an address none of them has seen.
  const stamps = new Set<string>();

  for (const locale of localeCodes) {
    await page.goto(pathFor("home", locale));
    const card = await page
      .locator('meta[property="og:image"]')
      .getAttribute("content");

    expect(card, `${locale}: no card`).toMatch(
      new RegExp(`^https://www\\.primenexit\\.net/${locale}/og\\.png\\?v=[a-z0-9]{6}$`),
    );
    stamps.add(card!.split("=")[1]);

    // Every page of a locale points at the same card, or the stamp means
    // nothing.
    await page.goto(pathFor("contact", locale));
    expect(await page.locator('meta[property="og:image"]').getAttribute("content")).toBe(card);

    // And the address answers with the card itself.
    const image = await request.get(card!.replace("https://www.primenexit.net", ""));
    expect(image.status(), `${locale}: the card did not answer`).toBe(200);
    expect(image.headers()["content-type"]).toContain("image/png");
  }

  // Six languages, six cards, six stamps: a shared stamp would mean one
  // language's card quietly replacing another's in a cache.
  expect(stamps.size).toBe(localeCodes.length);
});

test("the city is in the data for search engines and nowhere a reader looks", async ({ page }) => {
  // The client's instruction, and it is easy to undo by accident: a meta
  // description reads like something only a crawler sees, and then it is
  // the first thing in a Google result and in a WhatsApp card.
  const place = /Cartago|Costa Rica|哥斯达黎加|卡塔戈/;

  for (const locale of localeCodes) {
    for (const key of ["home", ...PAGE_KEYS] as const) {
      await page.goto(pathFor(key, locale));
      const where = `${locale}/${key}`;

      expect(await page.title(), `${where}: title`).not.toMatch(place);
      for (const selector of [
        'meta[name="description"]',
        'meta[property="og:title"]',
        'meta[property="og:description"]',
        'meta[name="twitter:title"]',
        'meta[name="twitter:description"]',
      ]) {
        const content = (await page.locator(selector).getAttribute("content")) ?? "";
        expect(content, `${where}: ${selector}`).not.toMatch(place);
      }

      expect(await page.locator("body").innerText(), `${where}: the page itself`).not.toMatch(place);
    }
  }

  // And it is still there for the search engine, which is the whole point.
  await page.goto(pathFor("home", "es"));
  const address = await page.evaluate(() =>
    [...document.querySelectorAll('script[type="application/ld+json"]')]
      .flatMap((el) => {
        const parsed = JSON.parse(el.textContent ?? "{}");
        return parsed["@graph"] ?? [parsed];
      })
      .map((node) => node.address)
      .find(Boolean),
  );
  expect(address.addressLocality).toBe("Cartago");
  expect(address.addressCountry).toBe("CR");
});
