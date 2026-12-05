import { test, expect } from "@playwright/test";
import en from "../lib/i18n/en.json";

/**
 * The practices are a story now: the section pins and the scroll turns one
 * practice at a time. Every practice is still in the document at once, so
 * nothing is hidden behind a control: the assertions are that all four and
 * their twelve services are there, and that the scroll really turns them.
 */
test("all four practices are on the page, not hidden behind a control", async ({ page }) => {
  await page.goto("/en");

  await expect(page.locator('#services [role="tab"]')).toHaveCount(0);

  const practices = page.locator("#services article");
  await expect(practices).toHaveCount(4);

  // Three items under each, twelve services stated outright.
  await expect(page.locator("#services article li")).toHaveCount(12);

  for (const tab of ["Dynamics 365", "Salesforce", "ERP & supply chain", "Data & integrations"]) {
    await expect(page.locator(`#services h3:has-text("${tab}")`)).toHaveCount(1);
  }

  // The rail is one real link per practice.
  await expect(page.locator("#services .story__rail a")).toHaveCount(4);
});

test("the scroll turns the practices one at a time", async ({ page }) => {
  await page.goto("/en");
  await page.waitForLoadState("networkidle");
  await page.evaluate(() => (document.documentElement.style.scrollBehavior = "auto"));

  for (const [step, title] of [[1, "Dynamics 365"], [3, "ERP & supply chain"]] as const) {
    await page.evaluate((n) => document.getElementById(`services-${n}`)!.scrollIntoView(), step);
    await expect(page.locator('#services article[data-on="true"] h3')).toHaveText(title);
    await expect(page.locator('#services .story__rail a[aria-current="step"]')).toHaveCount(1);
  }
});

test("the technology section names every tool, and says the team is senior in them", async ({
  page,
}) => {
  await page.goto("/en");

  await expect(page.locator(".stack")).toContainText(en.techStrip.lede);

  // The orbit is the list: every entry the CV declares is in it as text,
  // a language that shares its platform's mark included.
  const text = (await page.locator(".orbit__nodes").allTextContents()).join(" ");
  for (const item of ["Dynamics 365", "Salesforce", "Oracle NetSuite", "HubSpot", "Alegra",
                      "WooCommerce", "X++", "AL", "Apex", "Power BI", "Docker", "Jenkins"]) {
    expect(text).toContain(item);
  }
});

test("every technology carries its real mark, and the orbit can be heard", async ({ page }) => {
  await page.goto("/en");

  const nodes = page.locator(".orbit__nodes li");
  expect(await nodes.count()).toBeGreaterThanOrEqual(40);
  expect(await nodes.locator("img").count()).toBe(await nodes.count());

  // Every mark file actually loads.
  const broken = await page.evaluate(async () => {
    const imgs = [...document.querySelectorAll<HTMLImageElement>(".stack img")];
    imgs.forEach((img) => (img.loading = "eager"));
    await Promise.all(imgs.map((img) => img.decode().catch(() => undefined)));
    return imgs.filter((img) => !img.naturalWidth).map((img) => img.getAttribute("src"));
  });
  expect(broken).toEqual([]);

  // With the chip lists gone the orbit carries the names, so it is a named
  // list a screen reader can walk, not decoration.
  await expect(page.locator(".orbit")).not.toHaveAttribute("aria-hidden", "true");
  await expect(page.locator(".orbit__nodes")).toHaveAttribute("aria-label", /\S/);
});

test("the symptom line rotates, and can be driven and paused by hand", async ({
  page,
}) => {
  await page.goto("/en");
  await page.waitForLoadState("networkidle");

  // All six are in the DOM at once, so a screen reader gets the whole list and
  // the rotation is only a visual affordance.
  const lines = page.locator("section:has(button[aria-current]) ul li");
  await expect(lines).toHaveCount(6);

  const dots = page.locator("button[aria-current]");
  await expect(dots).toHaveCount(1);

  const controls = page.locator("section:has(button[aria-label]) button[aria-label]");
  expect(await controls.count()).toBeGreaterThanOrEqual(6);

  // Hover first: that is what pauses it, and it is what a real pointer does on
  // the way to a dot. Without it the timer can advance between the click and
  // the assertion, which is the test flapping rather than the site failing.
  await controls.first().hover();
  await controls.nth(3).click();
  await expect(controls.nth(3)).toHaveAttribute("aria-current", "true");

  // Every symptom names a problem, so every dot carries it as its label.
  const label = await controls.nth(3).getAttribute("aria-label");
  expect(label && label.length).toBeGreaterThan(20);
});

test("under reduced motion the symptoms are a list, not a rotation", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/en");
  await page.waitForLoadState("networkidle");

  // No controls at all: there is nothing rotating to control.
  await expect(page.locator("button[aria-current]")).toHaveCount(0);

  // And all six are visible rather than stacked at opacity zero.
  const visible = await page.evaluate(
    () =>
      [...document.querySelectorAll("section li")].filter(
        (el) => getComputedStyle(el).opacity === "1" && el.textContent?.includes("."),
      ).length,
  );
  expect(visible).toBeGreaterThanOrEqual(6);
});

test("the outcomes section states results, not modules", async ({ page }) => {
  await page.goto("/en");

  const rows = page.locator("section:has-text('What changes') dl > div");
  await expect(rows).toHaveCount(4);
  await expect(rows.first()).toContainText("Real-time control");
});

test("none of the generated-page tells are present", async ({ page }) => {
  await page.goto("/en");
  await page.evaluate(() => document.fonts.ready);

  // All-caps labels, and an arrow glued to link or button text.
  const upper = await page.evaluate(
    () =>
      [...document.querySelectorAll("body *")].filter(
        (el) => getComputedStyle(el).textTransform === "uppercase",
      ).length,
  );
  expect(upper).toBe(0);
  expect(await page.locator("body").innerText()).not.toContain("→");

  // One orchestrated entrance, in the hero, and nowhere else.
  const animated = await page.evaluate(
    () => document.querySelectorAll(".settle").length,
  );
  expect(animated).toBe(1);
});

test("the objectives open in place and report their state", async ({ page }) => {
  await page.goto("/en");

  const tabs = page.locator("#about [role=tab]");
  await expect(tabs).toHaveCount(5);
  await expect(tabs.first()).toHaveAttribute("aria-selected", "true");
  await expect(page.locator("#about [role=tabpanel][data-on=true]")).toHaveCount(1);

  // No plus sign and no disclosure control: nothing reads as "add another".
  await expect(page.locator("#about [aria-expanded]")).toHaveCount(0);

  // A tap or click opens one, which is how touch reaches them. Retried until
  // the page has hydrated: a tap that lands before React does is not a bug.
  await expect(async () => {
    await tabs.nth(2).click();
    await expect(tabs.nth(2)).toHaveAttribute("aria-selected", "true", { timeout: 1000 });
  }).toPass();
  await expect(tabs.first()).toHaveAttribute("aria-selected", "false");
  const id = await tabs.nth(2).getAttribute("aria-controls");
  await expect(page.locator(`#${id}`)).toHaveAttribute("data-on", "true");

  // The arrow keys walk the list and open as they go.
  await tabs.nth(2).focus();
  await page.keyboard.press("ArrowDown");
  await expect(tabs.nth(3)).toHaveAttribute("aria-selected", "true");
  await expect(tabs.nth(3)).toBeFocused();
});

test("resting the pointer on an objective opens it, and the panel never moves", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "hover is a pointer affordance; touch opens by tap");
  await page.goto("/en");

  const stage = page.locator("#about .obj-stage");
  await stage.scrollIntoViewIfNeeded();
  const before = await stage.boundingBox();

  const tabs = page.locator("#about [role=tab]");
  await tabs.nth(4).hover();
  await expect(tabs.nth(4)).toHaveAttribute("aria-selected", "true");

  const after = await stage.boundingBox();
  expect(Math.round(after!.height)).toBe(Math.round(before!.height));
  expect(Math.round(after!.y)).toBe(Math.round(before!.y));
});

/**
 * The contact form is gone, at the client's instruction: WhatsApp in one tap
 * instead of six fields and a wait. So the assertions that replace those two
 * are that no form survives anywhere, and that the one action actually goes
 * where it claims.
 */
test("contact is one WhatsApp action, with no form left behind", async ({ page }) => {
  await page.goto("/en");

  await expect(page.locator("form")).toHaveCount(0);
  await expect(page.locator('select[name="country"]')).toHaveCount(0);

  const cta = page.locator('#contact a[href^="https://wa.me/"]');
  await expect(cta).toHaveCount(1);
  await expect(cta).toContainText("WhatsApp");

  // Email, phone and LinkedIn remain reachable as direct links.
  await expect(page.locator('#contact a[href^="mailto:"]')).toHaveCount(1);
  await expect(page.locator('#contact a[href^="tel:"]')).toHaveCount(1);
});

test("the contact endpoint is gone with the form", async ({ request }) => {
  // A static host refuses a POST outright (405) rather than looking for a
  // route; either way, nothing accepts the form.
  const post = await request.post("/api/contact", { data: { name: "x" } });
  expect([404, 405]).toContain(post.status());
  expect((await request.get("/api/contact")).status()).toBe(404);
});

test("the mobile drawer traps nothing and hides from the tab order when shut", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name.startsWith("desktop"), "drawer is mobile-only");

  await page.goto("/en");
  const drawer = page.locator("#mobile-nav");
  await expect(drawer).toHaveAttribute("aria-hidden", "true");

  const toggle = page.locator('button[aria-controls="mobile-nav"]');
  await toggle.click();
  await expect(drawer).toHaveAttribute("data-open", "true");
  await expect(toggle).toHaveAttribute("aria-expanded", "true");

  // Open, it covers the screen under the header, and its links are what a
  // finger lands on. (It once sat inside the header, whose backdrop-filter
  // held it to 1px tall: every attribute said open, and nothing showed.)
  await expect(drawer).toHaveCSS("opacity", "1");
  const box = (await drawer.boundingBox())!;
  expect(box.height).toBeGreaterThan(page.viewportSize()!.height / 2);
  const onTop = await drawer
    .locator("nav a")
    .first()
    .evaluate((link) => {
      const r = link.getBoundingClientRect();
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return hit?.closest("a") === link;
    });
  expect(onTop).toBe(true);

  await toggle.click();
  await expect(drawer).toHaveAttribute("aria-hidden", "true");
  // Links inside a closed drawer must not be reachable by Tab.
  expect(await drawer.locator("a").first().getAttribute("tabindex")).toBe("-1");
});

test("the floating channel is WhatsApp alone, and points somewhere real", async ({ page }) => {
  await page.goto("/es");

  // One button, not a stack: two covered the ledger's right-hand column.
  await expect(page.locator(".channel")).toHaveCount(1);

  const wa = page.locator('.channel[data-channel="whatsapp"]');
  const href = await wa.getAttribute("href");
  expect(href).toMatch(/^https:\/\/wa\.me\/50664857076\?text=/);
  // The prefilled message is translated with the rest of the page.
  expect(decodeURIComponent(href!)).toContain("PrimeNex IT");

  // LinkedIn stays reachable where it belongs, in the contact list and footer.
  await expect(
    page.locator('a[href="https://www.linkedin.com/company/primenex-it"]'),
  ).not.toHaveCount(0);
});

test("the figures count up from zero every time they come into view", async ({ page }) => {
  await page.goto("/es");
  await page.evaluate(() => (document.documentElement.style.scrollBehavior = "auto"));
  const figures = page.locator(".oc-stat__value");
  await expect(figures).toHaveCount(8);

  const arrive = () =>
    figures.first().evaluate((el) => window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 200));

  await arrive();
  await expect(figures.nth(1)).toHaveText("40+");
  // Gone from the screen, it waits at zero; back on it, it counts again.
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(figures.nth(1)).toHaveText("0+");
  await arrive();
  await expect(figures.nth(1)).toHaveText("40+");
  // On a small phone the last row is still below the fold: it counts when
  // it gets there, not before.
  await figures.last().scrollIntoViewIfNeeded();
  await expect(figures.last()).toHaveText("1");
});

test("the real figures are in the page itself, for crawlers and without script", async ({ request }) => {
  const html = await (await request.get("/es")).text();
  for (const figure of [">4<", ">40+<", ">7<"]) expect(html).toContain(figure);
});

test("under the orbit, the lit area's tools are named in text a phone can read", async ({ page }) => {
  await page.goto("/es");
  await page.locator(".orbit").scrollIntoViewIfNeeded();
  const lit = page.locator('.stack__names-group[data-on="true"]');
  await expect(lit).toHaveCount(1);
  const first = lit.locator(".stack__name").first();
  await expect(first).toBeVisible();
  const size = await first.evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
  expect(size).toBeGreaterThanOrEqual(13);
});

test("search engines and AI crawlers find what they read", async ({ request }) => {
  const robots = await (await request.get("/robots.txt")).text();
  expect(robots).toContain("Allow: /");
  expect(robots).toContain("Sitemap: https://www.primenexit.net/sitemap.xml");

  const llms = await request.get("/llms.txt");
  expect(llms.status()).toBe(200);
  expect(llms.headers()["content-type"]).toContain("text/plain");
  expect(await llms.text()).toContain("# PrimeNex IT");

  const sitemap = await (await request.get("/sitemap.xml")).text();
  expect(sitemap.match(/<loc>/g)).toHaveLength(6);
});
