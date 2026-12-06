import { test, expect, type Page } from "@playwright/test";

/**
 * The live technology field behind the page: one fixed canvas, drawn in a
 * worker where the browser can and on the main thread where it cannot, still
 * for a reader who asked for reduced motion and for a device too modest to
 * carry it.
 *
 * Most of these compare screenshots of the field alone. Everything else is
 * hidden for that, because the page has motion of its own (the rotating
 * symptoms, the reveals) and a frame of the page is not a frame of the field.
 */

const FIELD = "canvas.tech-field";
const ONLY_FIELD = `body * { visibility: hidden !important; } ${FIELD} { visibility: visible !important; }`;

declare global {
  interface Window {
    __fieldStart?: number;
  }
}

/** Waits for the first frame, and for the fade-in to finish, so two frames
    compare like for like. */
async function fieldReady(page: Page, state: "live" | "still") {
  const canvas = page.locator(FIELD);
  await expect(canvas).toHaveAttribute("data-state", state, { timeout: 20_000 });
  await canvas.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished.catch(() => {}))));
  await expect(canvas).toHaveCSS("opacity", "1");
}

/** Hides the page around the field. WebKit composites the glass panels
    on their own layers and can show one more frame of them after the style
    lands, so it waits for the page to have painted twice. */
async function onlyField(page: Page) {
  await page.addStyleTag({ content: ONLY_FIELD });
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  );
  await page.waitForTimeout(250);
}

/** Whether the field changes over a little under a second. */
async function moves(page: Page) {
  const a = await page.screenshot();
  await page.waitForTimeout(700);
  const b = await page.screenshot();
  return !a.equals(b);
}

/** Stands in for a tab going to the background and coming back. */
async function setHidden(page: Page, hidden: boolean) {
  await page.evaluate((h) => {
    Object.defineProperty(document, "hidden", { configurable: true, get: () => h });
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      get: () => (h ? "hidden" : "visible"),
    });
    document.dispatchEvent(new Event("visibilitychange"));
  }, hidden);
}

test("the field is one fixed, inert canvas that takes no room", async ({ page }) => {
  await page.goto("/es");
  const canvas = page.locator(FIELD);
  await expect(canvas).toHaveCount(1);
  // In the document from the first byte, but a streamed page can hold it in a
  // hidden boundary for a moment; measure it once it is in place.
  await expect(canvas).toBeVisible();
  await expect(canvas).toHaveAttribute("aria-hidden", "true");

  const box = await canvas.evaluate((el) => {
    const style = getComputedStyle(el);
    const rect = el.getBoundingClientRect();
    return {
      position: style.position,
      zIndex: style.zIndex,
      pointerEvents: style.pointerEvents,
      top: rect.top,
      left: rect.left,
      // The visual viewport, because a styled scrollbar takes room from
      // it in desktop WebKit, and the canvas rightly stops at the scrollbar.
      covers:
        Math.abs(rect.width - (window.visualViewport?.width ?? window.innerWidth)) <= 1 &&
        rect.height >= (window.visualViewport?.height ?? window.innerHeight) - 1,
    };
  });
  expect(box).toEqual({
    position: "fixed",
    zIndex: "-1",
    pointerEvents: "none",
    top: 0,
    left: 0,
    covers: true,
  });

  // No room taken: the document measures the same without it.
  const measure = () =>
    page.evaluate(() => ({
      height: document.documentElement.scrollHeight,
      width: document.documentElement.scrollWidth,
      main: document.querySelector("main")?.getBoundingClientRect().top,
    }));
  const withField = await measure();
  await canvas.evaluate((el) => {
    (el as HTMLElement).style.display = "none";
  });
  expect(await measure()).toEqual(withField);
});

test("it starts after the page has loaded, and draws in a worker where it can", async ({
  page,
  browserName,
}) => {
  await page.addInitScript(() => {
    new MutationObserver((records, observer) => {
      for (const record of records) {
        const el = record.target as HTMLElement;
        if (record.attributeName === "data-field" && el.dataset.field !== "pending") {
          window.__fieldStart = performance.now();
          observer.disconnect();
        }
      }
    }).observe(document, { subtree: true, attributes: true, attributeFilter: ["data-field"] });
  });
  await page.goto("/es");
  await fieldReady(page, "live");

  const mode = await page.locator(FIELD).getAttribute("data-field");
  // Chromium has had OffscreenCanvas for years; WebKit may take either path.
  if (browserName === "chromium") expect(mode).toBe("worker");
  else expect(["worker", "main"]).toContain(mode);

  const timing = await page.evaluate(() => {
    const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming;
    return { start: window.__fieldStart ?? -1, loaded: nav.loadEventEnd };
  });
  expect(timing.start).toBeGreaterThanOrEqual(timing.loaded);

  await onlyField(page);
  expect(await moves(page), "the field is not moving").toBe(true);
});

test("without OffscreenCanvas the same scene runs on the main thread", async ({ page }) => {
  // Stands in for a browser that cannot hand a canvas to a worker.
  await page.addInitScript(() => {
    Reflect.deleteProperty(HTMLCanvasElement.prototype, "transferControlToOffscreen");
  });
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));

  await page.goto("/es");
  await fieldReady(page, "live");
  await expect(page.locator(FIELD)).toHaveAttribute("data-field", "main");

  await onlyField(page);
  expect(await moves(page), "the field is not moving").toBe(true);
  expect(errors).toEqual([]);
});

test("reduced motion gets one still frame, and not an empty one", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/es");
  await fieldReady(page, "still");
  await onlyField(page);

  expect(await moves(page), "the still frame moved").toBe(false);

  // Scrolling does not move it either: a still frame does not follow the page.
  const before = await page.screenshot();
  await page.evaluate(() => window.scrollTo({ top: 1200, behavior: "instant" }));
  await page.waitForTimeout(600);
  expect((await page.screenshot()).equals(before), "the still frame followed the scroll").toBe(true);

  await page.addStyleTag({ content: `${FIELD} { visibility: hidden !important; }` });
  expect((await page.screenshot()).equals(before), "the still frame is empty").toBe(false);
});

test("a modest device gets the still frame too", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(Navigator.prototype, "hardwareConcurrency", {
      configurable: true,
      get: () => 2,
    });
  });
  await page.goto("/es");
  await fieldReady(page, "still");
});

test("it stops drawing while the page is hidden, and picks up again", async ({ page }) => {
  await page.goto("/es");
  await fieldReady(page, "live");
  await onlyField(page);

  await setHidden(page, true);
  await page.waitForTimeout(300);
  expect(await moves(page), "the field kept drawing while hidden").toBe(false);

  await setHidden(page, false);
  await page.waitForTimeout(300);
  expect(await moves(page), "the field did not pick up again").toBe(true);
});

/**
 * axe cannot see into a canvas, so it reports text over the field as
 * "incomplete" rather than measuring it. This measures it instead: the field
 * alone over the page ground, across the band of the screen where text is set,
 * as a share of pixels that would take a colour of type under 4.5:1.
 *
 * The field is lines a pixel wide and points of light, so some pixels will
 * always be bright; what matters is that they are few, and that the ground as a
 * whole stays where the type was designed for.
 */
test("behind the text, the field stays below the type's contrast floor", async ({ page }) => {
  await page.goto("/es");
  await fieldReady(page, "live");
  await onlyField(page);

  const positions = [0, 0.4];
  for (const at of positions) {
    await page.evaluate(
      (f) =>
        window.scrollTo({
          top: (document.documentElement.scrollHeight - window.innerHeight) * f,
          behavior: "instant",
        }),
      at,
    );
    // The camera eases toward the scroll position; let it arrive.
    await page.waitForTimeout(1500);
    const png = await page.screenshot();

    const ground = await page.evaluate(async (b64) => {
      const bitmap = await createImageBitmap(
        await (await fetch(`data:image/png;base64,${b64}`)).blob(),
      );
      const surface = document.createElement("canvas");
      surface.width = bitmap.width;
      surface.height = bitmap.height;
      const g = surface.getContext("2d") as CanvasRenderingContext2D;
      g.drawImage(bitmap, 0, 0);
      const { data, width } = g.getImageData(0, 0, bitmap.width, bitmap.height);

      const linear = (v: number) => {
        const c = v / 255;
        return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
      };
      const table = Array.from({ length: 256 }, (_, i) => linear(i));
      const lum = (r: number, gg: number, b: number) =>
        0.2126 * table[r] + 0.7152 * table[gg] + 0.0722 * table[b];
      const hex = (value: string) =>
        lum(
          parseInt(value.slice(1, 3), 16),
          parseInt(value.slice(3, 5), 16),
          parseInt(value.slice(5, 7), 16),
        );
      // The brightest ground luminance a colour of type keeps 4.5:1 on.
      const floor = (ink: string) => (hex(ink) + 0.05) / 4.5 - 0.05;

      // Where text is set: inside the shell's padding, below the header.
      const shell = document.querySelector("main .shell") as HTMLElement;
      const rect = shell.getBoundingClientRect();
      const pad = parseFloat(getComputedStyle(shell).paddingLeft);
      const scale = bitmap.width / window.innerWidth;
      const x0 = Math.round((rect.left + pad) * scale);
      const x1 = Math.round((rect.right - pad) * scale);
      const header = document.querySelector("header")?.getBoundingClientRect().bottom ?? 0;
      const y0 = Math.round(Math.max(0, header) * scale);
      const y1 = bitmap.height;

      const values: number[] = [];
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
          const i = (y * width + x) * 4;
          values.push(lum(data[i], data[i + 1], data[i + 2]));
        }
      }
      values.sort((a, b) => a - b);
      const share = (limit: number) =>
        values.filter((v) => v > limit).length / values.length;

      return {
        median: values[Math.floor(values.length / 2)],
        // --color-band as it composites over --color-paper.
        band: hex("#25282d"),
        headings: share(floor("#f1f3f5")),
        body: share(floor("#bcc5cc")),
      };
    }, png.toString("base64"));

    const where = `at ${Math.round(at * 100)}% of the page`;
    // The ground as a whole stays darker than a band: the field is a texture
    // in it, not a lift of it.
    expect(ground.median, `median ground ${where}`).toBeLessThan(ground.band);
    // Body copy (--color-ink-soft) keeps 4.5:1 over all but half a percent of
    // the text area, and headings (--color-ink) over all but a quarter.
    expect(ground.body, `body copy under 4.5:1 ${where}`).toBeLessThan(0.005);
    expect(ground.headings, `headings under 4.5:1 ${where}`).toBeLessThan(0.0025);
  }
});

/* ------------------------------------------------------------------ */
/* The field answers the reader. The canvas takes no pointer events,   */
/* so everything here is the page's own events passed on; the scene    */
/* reports what it did on the canvas (data-near, data-ripples), so the  */
/* answers can be read without reading pixels.                          */
/* ------------------------------------------------------------------ */

/**
 * Share of the field-only frame the figure has lifted off the ground.
 *
 * The cut sits above the page's own graphite, which measures about 0.0125,
 * and below where a marker stroke lands, so what is counted is the drawing
 * and not the paper. It used to be 0.06, which was right for the old field
 * of lit nodes and links: that one was made of bright points on near-black,
 * and this one is made of strokes that carry their weight along a line
 * rather than in any one spot, so the old cut counts almost none of it.
 */
const ENGRAVED = 0.022;

async function linePixels(page: Page) {
  const png = await page.screenshot();
  return page.evaluate(
    async ([b64, cut]) => {
      const bitmap = await createImageBitmap(
        await (await fetch(`data:image/png;base64,${b64}`)).blob(),
      );
      const surface = document.createElement("canvas");
      surface.width = bitmap.width;
      surface.height = bitmap.height;
      const g = surface.getContext("2d") as CanvasRenderingContext2D;
      g.drawImage(bitmap, 0, 0);
      const { data } = g.getImageData(0, 0, bitmap.width, bitmap.height);
      const linear = (v: number) => {
        const c = v / 255;
        return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
      };
      let lit = 0;
      for (let i = 0; i < data.length; i += 4) {
        const l = 0.2126 * linear(data[i]) + 0.7152 * linear(data[i + 1]) + 0.0722 * linear(data[i + 2]);
        if (l > cut) lit++;
      }
      return lit / (data.length / 4);
    },
    [png.toString("base64"), ENGRAVED] as const,
  );
}

test("a fine pointer gathers the network, a click on the page sends a wave, and controls keep theirs", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "the pointer's constellation is for a fine pointer; touch has its own test");
  await page.goto("/es");
  await fieldReady(page, "live");
  const canvas = page.locator(FIELD);
  const { width } = page.viewportSize()!;

  // Down the right-hand edge, outside the shell. Nodes drift, so the pointer
  // tries a few places until some are within its reach.
  let attempt = 0;
  await expect(async () => {
    const y = 220 + (attempt++ % 5) * 60;
    await page.mouse.move(width - 160, y, { steps: 4 });
    await page.mouse.move(width - 120, y + 30, { steps: 6 });
    await expect(canvas).toHaveAttribute("data-near", "true", { timeout: 1500 });
  }).toPass({ timeout: 20_000 });

  // The headline: text, not a control. The hero's right-hand side is the
  // panel now, and every row in it is a link.
  const box = (await page.locator("#top h1").boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(canvas).toHaveAttribute("data-ripples", "1");

  // A control's click is the control's: it does what it says and no wave
  // goes out with it. The menu leads to other pages now, so the control
  // used here is one that stays on this one.
  const row = page.locator("button.hero__row-btn").nth(1);
  await row.click();
  await expect(row).toHaveAttribute("aria-expanded", "true");
  await page.waitForTimeout(300);
  await expect(canvas).toHaveAttribute("data-ripples", "1");
});

test("a tap on the page sends a wave", async ({ page, isMobile }) => {
  test.skip(!isMobile, "a tap is a touch screen's");
  await page.goto("/es");
  await fieldReady(page, "live");
  const canvas = page.locator(FIELD);
  const { width } = page.viewportSize()!;

  // The headline: text, not a control.
  const box = (await page.locator("#top h1").boundingBox())!;
  await page.touchscreen.tap(Math.min(width - 24, box.x + box.width / 2), box.y + box.height / 2);
  await expect(canvas).toHaveAttribute("data-ripples", "1");
});

/**
 * Puts a finger on the screen, or moves it, or lifts it. Touch events, as the
 * field listens to: a pointer is cancelled by the browser once a gesture
 * turns into a scroll, and the finger is meant to be followed through one.
 */
async function finger(page: Page, type: "touchstart" | "touchmove" | "touchend", x = 0, y = 0) {
  return page.evaluate(
    ([kind, cx, cy]) => {
      if (typeof Touch !== "function") return false;
      const target = document.elementFromPoint(cx as number, cy as number) ?? document.body;
      /* WebKit carries Touch as a function and then refuses to construct
         one: there a touch comes from document.createTouch or from the
         device itself, never from the page. Which is what this guard was
         always for, so it catches that too. */
      let touch: Touch;
      try {
        touch = new Touch({ identifier: 1, target, clientX: cx as number, clientY: cy as number });
      } catch {
        return false;
      }
      const touches = kind === "touchend" ? [] : [touch];
      target.dispatchEvent(
        new TouchEvent(kind as string, { bubbles: true, touches, targetTouches: touches, changedTouches: [touch] }),
      );
      return true;
    },
    [type, x, y] as const,
  );
}

test("a finger on the screen gathers the network round it, and lets it go when it lifts", async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, "a finger is a touch screen's");
  await page.goto("/es");
  await fieldReady(page, "live");
  const canvas = page.locator(FIELD);
  const { width, height } = page.viewportSize()!;
  test.skip(!(await finger(page, "touchend")), "this engine cannot make a touch event");

  // Nodes drift, so the finger tries a few places until some are within reach,
  // moving a little each time as it would at the start of a scroll.
  let attempt = 0;
  await expect(async () => {
    const x = width * (0.3 + (attempt % 3) * 0.2);
    const y = height * (0.35 + (attempt++ % 4) * 0.12);
    await finger(page, "touchstart", x, y);
    for (let i = 1; i <= 4; i++) await finger(page, "touchmove", x, y - i * 6);
    await expect(canvas).toHaveAttribute("data-touch", "true", { timeout: 1500 });
    await expect(canvas).toHaveAttribute("data-near", "true", { timeout: 1500 });
  }).toPass({ timeout: 20_000 });

  // More of the field shows where the finger is, and only there.
  expect(await canvas.evaluate((el) => getComputedStyle(el).maskImage)).toContain("radial-gradient");

  await finger(page, "touchend");
  await expect(canvas).not.toHaveAttribute("data-touch", /.*/);
  await expect(canvas).toHaveAttribute("data-near", "false", { timeout: 5000 });
});

test("a still field does not answer the pointer or a click", async ({ page, isMobile }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/es");
  await fieldReady(page, "still");
  const canvas = page.locator(FIELD);
  const { width } = page.viewportSize()!;

  if (isMobile) {
    const box = (await page.locator("#top h1").boundingBox())!;
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
  } else {
    await page.mouse.move(width - 160, 300, { steps: 8 });
    await page.mouse.click(width - 140, 320);
  }
  await page.waitForTimeout(600);
  await expect(canvas).not.toHaveAttribute("data-ripples", /.*/);
  await expect(canvas).not.toHaveAttribute("data-near", "true");
});

test("while the hero fills a wide screen, its empty side carries the field at full strength", async ({
  page,
}) => {
  test.skip((page.viewportSize()?.width ?? 0) < 1200, "only a wide screen has an empty side");
  await page.goto("/es");
  await fieldReady(page, "live");
  const canvas = page.locator(FIELD);

  await expect(canvas).toHaveAttribute("data-hero", "true");
  await expect
    .poll(() => canvas.evaluate((el) => getComputedStyle(el).getPropertyValue("--field-lift").trim()))
    .toBe("1");

  await page.evaluate(() => window.scrollTo({ top: 2400, behavior: "instant" }));
  await expect(canvas).toHaveAttribute("data-hero", "false");
});

/**
 * A change of shape (a phone turned on its side) seeds a new network. A still
 * frame drawn straight after it used to keep only the solids and the light:
 * the network was gone until the next reload. It has to run first.
 */
test("a still frame keeps its network through a change of shape", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/es");
  await fieldReady(page, "still");
  await onlyField(page);
  const before = await linePixels(page);
  console.log(`[field] still frame line pixels before: ${before.toFixed(5)}`);
  // The board lifts a small, device-dependent share of the screen above the
  // ground: measured, from about 1.9% in a desktop window to 7.3% on a small
  // iPhone. What is asserted here is only that a figure is drawn; the guard
  // is the comparison after the turn.
  expect(before, "the still frame has a figure to keep").toBeGreaterThan(0.004);

  await page.setViewportSize({ width: 844, height: 390 });
  await page.waitForTimeout(400);
  let after = 0;
  await expect
    .poll(
      async () => {
        after = await linePixels(page);
        return after;
      },
      { timeout: 8000, message: "the network after the change of shape" },
    )
    .toBeGreaterThan(before * 0.45);
  console.log(`[field] still frame line pixels after: ${after.toFixed(5)}`);
});
