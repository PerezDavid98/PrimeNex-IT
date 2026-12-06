import { test, expect, type Locator, type Page } from "@playwright/test";
import en from "../lib/i18n/en.json";
import { pathFor } from "../lib/routes";

/* The glass is spread over the site now: the contact card is on the contact
   page, the outcome cards with the services, the collaborations with who we
   are. Each test goes where its card lives. */
const SERVICES = pathFor("services", "en");
const CAPABILITIES = pathFor("capabilities", "en");
const ABOUT = pathFor("about", "en");
const CONTACT = pathFor("contact", "en");

/**
 * Depth in the content sections: panes of glass, light that follows the
 * pointer, and a tilt. The card these tests work on is the contact card:
 * it is glass, it tilts, and it holds links, which is what the keyboard
 * test needs. It took that part over from the credential card, which was
 * eleven cards of its own until the credentials were compacted into lines.
 * What is asserted is what each kind of reader gets,
 * not how it looks:
 *   - a mouse turns a card to face it, lifts it, and lets it go;
 *   - the keyboard lifts and lights whichever card holds focus;
 *   - a finger gets a press that dips toward where it landed, and nothing
 *     that follows it;
 *   - a reader who asked for reduced motion gets light, and nothing moves;
 *   - none of it moves anything else on the page.
 */

const FINE = "(hover: hover) and (pointer: fine)";

async function ready(page: Page) {
  await page.waitForLoadState("networkidle");
  await page.evaluate(() => document.fonts.ready);
}

const hasFinePointer = (page: Page) => page.evaluate((query) => matchMedia(query).matches, FINE);

/* The page scrolls smoothly, so a scripted scroll has to ask for an
   instant one or the box measured next is somewhere the card is not. */
async function centre(card: Locator) {
  await card.evaluate((node) => node.scrollIntoView({ block: "center", behavior: "instant" }));
  await card.page().evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  );
}

const style = (node: Locator, property: string, pseudo?: string) =>
  node.evaluate(
    (el, [name, after]) => getComputedStyle(el, after || null).getPropertyValue(name),
    [property, pseudo ?? ""] as const,
  );

const variable = (node: Locator, name: string) =>
  node.evaluate((el, prop) => (el as HTMLElement).style.getPropertyValue(prop), name);

test("a fine pointer turns a card to face it, lifts it, and lets it go", async ({ page }) => {
  await page.goto(CONTACT);
  await ready(page);
  test.skip(!(await hasFinePointer(page)), "the tilt is for a pointer that can hover");

  const card = page.locator(".ct-card").first();
  const body = card.locator(".d3__body");
  await expect(card).toHaveAttribute("data-tilt", "true");
  await centre(card);
  const box = (await card.boundingBox())!;

  // Arrive from outside, the way a mouse does, and stop up and to the right
  // of centre.
  await page.mouse.move(box.x - 24, box.y + box.height * 0.25);
  await page.mouse.move(box.x + box.width * 0.8, box.y + box.height * 0.25, { steps: 8 });

  // Up and to the right gives a positive turn about both axes, which is
  // the face of the card swinging round toward that corner.
  await expect.poll(() => variable(card, "--ry")).not.toBe("");
  expect(parseFloat(await variable(card, "--rx"))).toBeGreaterThan(0);
  expect(parseFloat(await variable(card, "--ry"))).toBeGreaterThan(0);

  await expect.poll(() => style(body, "transform")).toContain("matrix3d");
  await expect.poll(async () => Number(await style(body, "scale"))).toBeGreaterThan(1.02);
  await expect.poll(() => style(body, "opacity", "::after")).toBe("1");
  // Promoted only while it is moving, and only for the property that moves.
  expect(await style(body, "will-change")).toBe("transform");

  // And let go: the card goes home flat and gives the layer back.
  await page.mouse.move(box.x - 60, box.y - 60, { steps: 4 });
  await expect.poll(() => variable(card, "--rx")).toBe("");
  await expect.poll(() => style(body, "transform"), { timeout: 5_000 }).toBe("none");
  await expect.poll(async () => Number(await style(body, "scale")), { timeout: 5_000 }).toBe(1);
  expect(await style(body, "will-change")).toBe("auto");
});

test("keyboard focus lifts and lights the card that holds it", async ({ page, browserName }) => {
  // WebKit leaves links out of the Tab order unless the reader opts in, so
  // a keyboard walk there says nothing about this page.
  test.skip(browserName !== "chromium", "Tab reaches links only in Chromium by default");

  await page.goto(CONTACT);
  await ready(page);

  const card = page.locator(".ct-card").first();
  const body = card.locator(".d3__body");
  // The contact card holds three: the first one is the one walked to.
  const link = card.locator("a").first();
  await centre(card);

  // Arrive by keyboard, which is what makes the focus visible.
  await link.focus();
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Tab");
  await expect(link).toBeFocused();

  await expect(card).toHaveCSS("z-index", "3");
  await expect.poll(() => style(body, "opacity", "::after")).toBe("1");
  await expect.poll(async () => Number(await style(body, "scale"))).toBeGreaterThan(1.02);
  // Lifted, not turned: there is no pointer to face.
  expect(await style(body, "transform")).toBe("none");
});

test("a touchscreen gets light and a press that dips toward the finger, never a tilt that follows it", async ({
  page,
}) => {
  await page.goto(SERVICES);
  await ready(page);
  test.skip(await hasFinePointer(page), "this device has a pointer that can hover");

  // A sanity check on the selector, not a budget: four outcome cards are
  // what this page carries, and the card tapped below is one of them.
  expect(await page.locator(".d3").count()).toBeGreaterThanOrEqual(4);
  await expect(page.locator("[data-tilt]")).toHaveCount(0);

  // A tap near the top right corner: the card lights and goes in toward it,
  // top edge and right edge away, and comes back when the finger has gone.
  const card = page.locator(".oc").first();
  await centre(card);
  const box = (await card.boundingBox())!;
  /* The press is written down as it happens, by the page itself.

     It lasts 240ms by design, and asking the browser for it afterwards is a
     round trip: on a machine running six device projects at once that trip
     can outlast the press, and the test then reports that the card did not
     answer a finger it plainly did answer. The observer catches the moment
     the attribute lands, so what is asserted is the press itself and not
     how quickly the harness got back. */
  await card.evaluate((el) => {
    const node = el as HTMLElement;
    const seen = new MutationObserver(() => {
      if (node.dataset.press !== "true") return;
      seen.disconnect();
      node.dataset.caught = JSON.stringify({
        rx: parseFloat(node.style.getPropertyValue("--rx")),
        ry: parseFloat(node.style.getPropertyValue("--ry")),
        transform: getComputedStyle(node).transform,
      });
    });
    seen.observe(node, { attributes: true, attributeFilter: ["data-press"] });
  });

  /* Tapped through the locator rather than at a remembered pair of page
     coordinates. The band reveals as it comes into view and the card is
     still settling a pixel or two when its box is read, so a tap aimed at
     the old box can land just off the corner and press nothing. The locator
     waits for the element to be still and works out the point itself. */
  await card.tap({ position: { x: box.width - 12, y: 12 } });

  const caught = await card.evaluate((el) => (el as HTMLElement).dataset.caught);
  expect(caught, "the card never took the press").toBeTruthy();
  const pressed = JSON.parse(caught!) as { rx: number; ry: number; transform: string };
  expect(pressed.rx).toBeGreaterThan(0);
  expect(pressed.ry).toBeGreaterThan(0);
  expect(pressed.transform).not.toBe("none");
  await expect(card).not.toHaveAttribute("data-press", /.*/);
  await expect.poll(() => style(card, "transform")).toBe("none");

  // Nothing is held as a layer for a tilt that cannot happen.
  const promoted = await page.evaluate(
    () =>
      [...document.querySelectorAll(".d3__body")].filter(
        (el) => getComputedStyle(el).willChange !== "auto",
      ).length,
  );
  expect(promoted).toBe(0);
});

test("under reduced motion the glass still lights, and nothing turns or runs", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(CONTACT);
  await ready(page);

  await expect(page.locator("[data-tilt]")).toHaveCount(0);

  // The instruments hold still, the nameplates do not ping, the foil does
  // not shimmer and the light does not pass with the scroll.
  const ours = await page.evaluate(
    () =>
      document.getAnimations().filter((animation) => {
        const target = (animation.effect as KeyframeEffect | null)?.target;
        return target instanceof Element && target.closest(".d3, .ct-cta") !== null;
      }).length,
  );
  expect(ours).toBe(0);

  if (!(await hasFinePointer(page))) return;

  const card = page.locator(".ct-card").first();
  const body = card.locator(".d3__body");
  await centre(card);
  await card.hover();

  // Light answers the hover; light does not move.
  await expect.poll(() => style(body, "opacity", "::after")).toBe("1");
  expect(await style(body, "transform")).toBe("none");
  expect(Number(await style(body, "scale"))).toBe(1);
  expect(await style(body, "translate")).toMatch(/^(none|0px( 0px)?)$/);
});

test("the panes are glass: what is behind them is softened, not painted over", async ({
  page,
}) => {
  const panes: { radius: number; background: string }[] = [];

  for (const where of [SERVICES, ABOUT, CONTACT]) {
    await page.goto(where);
    await ready(page);

    // Read through the CSSOM names rather than the property strings: the
    // stylesheet scanner turns any bare utility name it finds in a source
    // file into a rule, test files included.
    panes.push(
      ...(await page.evaluate(() =>
        [...document.querySelectorAll(".d3-glass")].map((el) => {
          const before = getComputedStyle(el, "::before") as CSSStyleDeclaration & {
            webkitBackdropFilter?: string;
          };
          const filter = before.backdropFilter || before.webkitBackdropFilter || "";
          // The radius is the filter's first length.
          const radius = Number(/\(([\d.]+)px\)/.exec(filter)?.[1] ?? 0);
          return { radius, background: before.backgroundColor };
        }),
      )),
    );
  }

  expect(panes.length).toBeGreaterThanOrEqual(8);
  for (const pane of panes) {
    expect(pane.radius).toBeGreaterThanOrEqual(8);
    // Translucent, or there would be nothing to see through.
    expect(pane.background).toMatch(/rgba\(.+, 0?\.\d+\)/);
  }
});

test("lifting the cards moves nothing else on the page", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "layout-shift entries are a Chromium API");

  await page.goto(CONTACT);
  await ready(page);
  test.skip(!(await hasFinePointer(page)), "hover is for a pointer that can hover");

  for (const [where, selector] of [
    [ABOUT, ".pt"],
    [SERVICES, ".oc"],
    [CONTACT, ".ct-card"],
  ] as const) {
    await page.goto(where);
    await ready(page);

    await page.evaluate(() => {
      const record = window as unknown as { shifted: number };
      record.shifted = 0;
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          record.shifted += (entry as unknown as { value: number }).value;
        }
      }).observe({ type: "layout-shift" });
    });

    const card = page.locator(selector).first();
    await centre(card);
    const box = (await card.boundingBox())!;
    await page.mouse.move(box.x + box.width * 0.7, box.y + box.height * 0.3, { steps: 6 });
    await page.waitForTimeout(700);
    await page.mouse.move(box.x - 40, box.y - 40, { steps: 3 });

    const shifted = await page.evaluate(() => (window as unknown as { shifted: number }).shifted);
    expect(shifted, `${selector} moved the page`).toBe(0);
  }
});

test("every tool a capability covers is its own token, and none is lost", async ({ page }) => {
  await page.goto(CAPABILITIES);

  // One panel per area of experience, every one in the document, closed or
  // open: the tools are in the HTML whether or not anybody clicks.
  const panels = page.locator("#capabilities [role=tabpanel]");
  await expect(panels).toHaveCount(en.capabilities.items.length);

  for (const [index, item] of en.capabilities.items.entries()) {
    await expect(panels.nth(index).locator(".cap__area")).toContainText(item.title);
    await expect(panels.nth(index).locator(".cap__chip")).toHaveText(
      item.groups.flatMap((group) => group.items),
    );
    await expect(panels.nth(index).locator(".cap__group-label")).toHaveText(
      item.groups.map((group) => group.label),
    );
  }

  // One area is the open one, and its tab says so. Below 1024px every
  // panel is on the page, because they are a deck you swipe rather than
  // one panel under a column of names; the open one is the card you are on.
  await expect(page.locator('#capabilities [role=tabpanel][data-open="true"]')).toHaveCount(1);
  await expect(page.locator('#capabilities [role=tab][aria-selected="true"]')).toHaveCount(1);
});

test("the collaborations are named in full, and every credential can be checked", async ({
  page,
}) => {
  await page.goto(ABOUT);

  // Inside "who we are" now, not in a band of its own between the symptoms
  // and the services.
  await expect(page.locator("#about .pt__name")).toHaveText(en.partners.companies);

  const rows = page.locator("#about .certs__row");
  await expect(rows).toHaveCount(en.partners.certs.length);

  // Grouped by issuer, and every issuer that awards one is named once.
  const issuers = [...new Set(en.partners.certs.map((cert) => cert.issuer))];
  await expect(page.locator("#about .certs__issuer")).toHaveText(issuers);

  for (const [i, cert] of en.partners.certs.entries()) {
    const row = rows.nth(i);
    await expect(row).toContainText(cert.name);

    // A credential whose issuer has retired the page carries no link, so the
    // reader is never sent to a notice saying the course no longer exists.
    const link = row.locator("a");

    if (cert.url === null) {
      await expect(link).toHaveCount(0);
      continue;
    }

    await expect(link).toHaveAttribute("href", cert.url);
    await expect(link).toContainText(cert.name);
  }
});
