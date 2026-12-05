import { test, expect, type Page } from "@playwright/test";
import de from "../lib/i18n/de.json";
import en from "../lib/i18n/en.json";
import es from "../lib/i18n/es.json";
import fr from "../lib/i18n/fr.json";
import pt from "../lib/i18n/pt.json";
import zh from "../lib/i18n/zh.json";

/**
 * The statement: five nouns in one sentence, lit in turn while the paragraph
 * is pinned and the page scrolls past it. What these tests hold it to is what
 * the motion must never cost. The sentence stays one real paragraph in every
 * language. The pin is the page's own scroll, not a hijack of it. Every
 * control has a keyboard answer and a touch answer. Reduced motion gets a
 * still page, not a slower one.
 */

const DICTIONARIES = { en, es, de, fr, pt, zh };

/** The nouns as the dictionary marks them, and the sentence as it is read. */
function marked(body: string) {
  return {
    nouns: [...body.matchAll(/\[([^\]]+)\]/g)].map((match) => match[1]),
    plain: body.replace(/[[\]]/g, ""),
  };
}

type Geometry = { top: number; pinTop: number; span: number; lead: number; total: number };

/** Where the section is, and how its scroll is divided: --lead steps before
    the first noun, one step per noun, --total steps in all. */
async function geometry(page: Page): Promise<Geometry> {
  return page.evaluate(() => {
    const section = document.querySelector<HTMLElement>(".stmt")!;
    const pin = document.querySelector<HTMLElement>(".stmt__pin")!;
    const runway = document.querySelector<HTMLElement>(".stmt__runway")!;
    return {
      top: section.getBoundingClientRect().top + window.scrollY,
      pinTop: parseFloat(getComputedStyle(pin).top) || 0,
      span: runway.offsetHeight,
      lead: parseFloat(section.style.getPropertyValue("--lead")),
      total: parseFloat(section.style.getPropertyValue("--total")),
    };
  });
}

/** Scroll to a point measured in the section's own steps. Measured afresh
    each time, so nothing that settles above the section can skew it. */
async function scrollToStep(page: Page, step: number) {
  const g = await geometry(page);
  const y = Math.round(g.top - g.pinTop + (step / g.total) * g.span);
  await page.evaluate((top) => window.scrollTo({ top, behavior: "instant" }), y);
  return g;
}

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** The page streams in and React reveals it in one batch a moment after the
    load event, so anything measured has to wait for the sentence to have a
    box and for the typeface it is set in, and anything pointed at has to wait
    for the component to be live: data-inview is written by its observer. Not
    networkidle: nothing here depends on every image on the page arriving. */
async function laidOut(page: Page) {
  await expect(page.locator(".stmt__text")).toBeVisible();
  await expect(page.locator(".stmt")).toHaveAttribute("data-inview", /^(true|false)$/);
  await page.evaluate(() => document.fonts.ready);
}

for (const [code, dictionary] of Object.entries(DICTIONARIES)) {
  test(`${code}: the statement is one paragraph, its five causes marked in reading order`, async ({
    page,
  }) => {
    const { nouns, plain } = marked(dictionary.statement.body);
    expect(nouns).toHaveLength(5);

    await page.goto(`/${code}`);
    await laidOut(page);

    const text = page.locator(".stmt__text");
    await expect(text).toHaveCount(1);
    expect(await text.evaluate((el) => el.tagName)).toBe("P");

    // Read whole, by a crawler or a screen reader: the sentence, not five
    // fragments, and nothing inside it but text and spans.
    expect(await text.evaluate((el) => el.textContent)).toBe(plain);
    await expect(text.locator(".stmt__noun")).toHaveText(nouns);
    expect(
      await text.evaluate((el) =>
        [...el.querySelectorAll("*")].every((child) => child.tagName === "SPAN"),
      ),
    ).toBe(true);

    // A noun and the punctuation after it share a line: no line of the
    // sentence ever starts with a comma or a 、.
    const split = await text.evaluate(
      (el) =>
        [...el.querySelectorAll(".stmt__glue")].filter(
          (glue) => new Set([...glue.getClientRects()].map((r) => Math.round(r.top))).size > 1,
        ).length,
    );
    expect(split).toBe(0);

    // The marks are for the component, never for the reader.
    const visible = await page.locator("body").innerText();
    for (const noun of nouns) expect(visible).not.toContain(`[${noun}]`);
  });
}

test("scrolling lights each cause in turn, and the frame follows it", async ({ page }) => {
  await page.goto("/en");
  await laidOut(page);

  const section = page.locator(".stmt");
  const nouns = section.locator(".stmt__noun");
  const layers = section.locator(".stmt__layer");
  const stops = section.locator(".stmt__stop");
  const names = await nouns.allInnerTexts();

  // The pin is the page's own scroll: a sticky block over a spacer.
  await expect(section.locator(".stmt__pin")).toHaveCSS("position", "sticky");

  for (let i = 0; i < 5; i++) {
    const g = await scrollToStep(page, (await geometry(page)).lead + i + 0.5);

    await expect(section).toHaveAttribute("data-phase", "focus");
    await expect(nouns.nth(i)).toHaveAttribute("data-state", "on");
    await expect(section.locator('.stmt__noun[data-state="on"]')).toHaveCount(1);
    await expect(layers.nth(i)).toHaveAttribute("data-pos", "on");
    await expect(section.locator('.stmt__layer[data-pos="on"]')).toHaveCount(1);
    await expect(stops.nth(i)).toHaveAttribute("aria-current", "step");
    await expect(section.locator(".stmt__stop[aria-current]")).toHaveCount(1);
    await expect(section.locator(".stmt__chip")).toHaveText(new RegExp(`^${escape(names[i])}$`, "i"));

    // Held under the header while it is read.
    const pinned = await section
      .locator(".stmt__pin")
      .evaluate((el) => el.getBoundingClientRect().top);
    expect(Math.abs(pinned - g.pinTop)).toBeLessThan(2);

    // Nothing the frame does to its pictures widens the page.
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1),
    ).toBe(true);
  }

  // After the fifth the lineup closes and the ending reads at full ink.
  await scrollToStep(page, (await geometry(page)).lead + 5.5);
  await expect(section).toHaveAttribute("data-phase", "closing");
  await expect(section.locator('.stmt__noun[data-state="past"]')).toHaveCount(5);
  await expect(section.locator('.stmt__layer[data-pos="slot"]')).toHaveCount(5);
  await expect(section.locator(".stmt__stop[aria-current]")).toHaveCount(0);

  // And back above the first, nothing is lit.
  await scrollToStep(page, 0);
  await expect(section).toHaveAttribute("data-phase", "pre");
  await expect(section.locator('.stmt__noun[data-state="idle"]')).toHaveCount(5);
});

test("pointing at a cause brings its picture forward, and letting go returns it", async ({
  page,
}, testInfo) => {
  test.skip(Boolean(testInfo.project.use.isMobile), "a preview needs a pointer that can hover");

  await page.goto("/en");
  await laidOut(page);

  const section = page.locator(".stmt");
  const nouns = section.locator(".stmt__noun");
  await scrollToStep(page, (await geometry(page)).lead + 1.5);
  await expect(nouns.nth(1)).toHaveAttribute("data-state", "on");

  await nouns.nth(3).hover();
  await expect(section).toHaveAttribute("data-preview", "true");
  await expect(nouns.nth(3)).toHaveAttribute("data-state", "on");
  await expect(section.locator(".stmt__layer").nth(3)).toHaveAttribute("data-pos", "on");
  // The scroll still owns the rail: a preview is not a step.
  await expect(section.locator(".stmt__stop").nth(1)).toHaveAttribute("aria-current", "step");

  await page.mouse.move(4, 4);
  await expect(section).not.toHaveAttribute("data-preview");
  await expect(nouns.nth(1)).toHaveAttribute("data-state", "on");
});

test("every stop on the rail is a real link to its cause, and Enter follows it", async ({
  page,
}) => {
  await page.goto("/en");
  await laidOut(page);

  const section = page.locator(".stmt");
  const stops = section.locator(".stmt__stop");
  const nouns = await section.locator(".stmt__noun").allInnerTexts();

  await expect(section.locator("ol.stmt__rail")).toHaveAttribute("aria-label", en.statement.causes);
  await expect(stops).toHaveCount(5);
  for (let i = 0; i < 5; i++) {
    // A fragment that lands on the noun's own place in the page, so the rail
    // still works when the script that scrolls smoothly does not.
    await expect(stops.nth(i)).toHaveAttribute("href", `#statement-${i + 1}`);
    await expect(page.locator(`#statement-${i + 1}`)).toHaveCount(1);
    await expect(stops.nth(i)).toHaveText(new RegExp(`^${escape(nouns[i])}$`, "i"));
  }

  await scrollToStep(page, (await geometry(page)).lead + 0.5);
  await expect(stops.nth(0)).toHaveAttribute("aria-current", "step");

  await stops.nth(3).focus();
  await page.keyboard.press("Enter");
  await expect(stops.nth(3)).toHaveAttribute("aria-current", "step", { timeout: 8_000 });
  await expect(section.locator(".stmt__noun").nth(3)).toHaveAttribute("data-state", "on");
});

test("tabbing along the rail previews each cause without moving the page", async ({
  page,
  browserName,
}) => {
  test.skip(
    browserName !== "chromium",
    "WebKit on macOS keeps links out of the Tab order unless the reader opts in",
  );

  await page.goto("/en");
  await laidOut(page);

  const section = page.locator(".stmt");
  const stops = section.locator(".stmt__stop");
  await scrollToStep(page, (await geometry(page)).lead + 0.5);
  await expect(stops.nth(0)).toHaveAttribute("aria-current", "step");

  await stops.nth(0).focus();
  const before = await page.evaluate(() => window.scrollY);

  await page.keyboard.press("Tab");
  await expect(stops.nth(1)).toBeFocused();
  await expect(section).toHaveAttribute("data-preview", "true");
  await expect(section.locator(".stmt__layer").nth(1)).toHaveAttribute("data-pos", "on");

  await page.keyboard.press("Tab");
  await expect(stops.nth(2)).toBeFocused();
  await expect(section.locator(".stmt__layer").nth(2)).toHaveAttribute("data-pos", "on");

  // Looking is not moving: the page and the rail's step stay where they were.
  expect(await page.evaluate(() => window.scrollY)).toBe(before);
  await expect(stops.nth(0)).toHaveAttribute("aria-current", "step");
});

test("under reduced motion nothing pins and nothing moves", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/en");
  await laidOut(page);

  const section = page.locator(".stmt");
  await expect(section.locator(".stmt__pin")).not.toHaveCSS("position", "sticky");
  expect(
    await section.locator(".stmt__runway").evaluate((el) => (el as HTMLElement).offsetHeight),
  ).toBe(0);
  await expect(section.locator(".stmt__rail")).toBeHidden();

  // Brought into view and scrolled through: nothing lit, the lineup still.
  await section.locator(".stmt__text").scrollIntoViewIfNeeded();
  await page.evaluate(() => window.scrollBy(0, 200));
  await expect(section).toHaveAttribute("data-phase", "pre");
  await expect(section.locator('.stmt__layer[data-pos="slot"]')).toHaveCount(5);

  // All five pictures at once, a fifth of the frame each, at full opacity.
  const lineup = await section.locator(".stmt__layer").evaluateAll((layers) =>
    layers.map((layer) => ({
      share: layer.getBoundingClientRect().width / layer.parentElement!.getBoundingClientRect().width,
      opacity: getComputedStyle(layer).opacity,
    })),
  );
  for (const layer of lineup) {
    expect(layer.share).toBeCloseTo(0.2, 2);
    expect(layer.opacity).toBe("1");
  }

  const running = await page.evaluate(
    () =>
      document.getAnimations().filter((animation) => {
        const target = (animation.effect as KeyframeEffect | null)?.target;
        return animation.playState === "running" && Boolean(target?.closest(".stmt"));
      }).length,
  );
  expect(running).toBe(0);
});

test("the frame sits above the sentence on a phone and beside it on a desktop", async ({
  page,
}) => {
  await page.goto("/en");
  await laidOut(page);

  const frame = (await page.locator(".stmt__stage").boundingBox())!;
  const text = (await page.locator(".stmt__text").boundingBox())!;
  if (page.viewportSize()!.width < 1024) {
    expect(frame.y + frame.height).toBeLessThanOrEqual(text.y);
  } else {
    expect(frame.x).toBeGreaterThanOrEqual(text.x + text.width);
  }
});

test("the pictures wait for the reader, load at the size they are shown, and say nothing", async ({
  page,
}) => {
  await page.goto("/en");

  // Every noun is in the sentence, so the frame repeats nothing aloud.
  const section = page.locator(".stmt");
  const stage = section.locator(".stmt__stage");
  await expect(stage).toHaveAttribute("aria-hidden", "true");

  // Two drawn screens, there from the start: a configuration and a security
  // role have no physical form for a camera to find.
  await expect(stage.locator("svg.stmt__svg")).toHaveCount(2);

  // Hydrated and observed, and more than a screen above the section: nothing
  // fetched. (On a tall screen the section starts within a screen of the
  // fold, and then its photographs are fetched with the page, still lazily.)
  await expect(section).toHaveAttribute("data-inview", "false");
  const images = stage.locator("img");
  const distance = await section.evaluate(
    (el) => el.getBoundingClientRect().top - 2 * window.innerHeight,
  );
  if (distance > 0) await expect(images).toHaveCount(0);

  // Within a screen of it, the three photographs arrive.
  await page.evaluate(() => {
    const top = document.querySelector(".stmt")!.getBoundingClientRect().top + window.scrollY;
    window.scrollTo({ top: top - window.innerHeight * 1.5, behavior: "instant" });
  });
  await expect(images).toHaveCount(3);
  for (const image of await images.all()) {
    await expect(image).toHaveAttribute("loading", "lazy");
    await expect(image).toHaveAttribute("alt", "");
    await expect(image).toHaveAttribute("sizes", "(min-width: 1024px) 36rem, 100vw");
    await expect(image).toHaveAttribute("srcset", /\/img\/w\/[\w-]+-\d+\.webp \d+w/);
  }
});
