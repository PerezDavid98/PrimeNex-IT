import AxeBuilder from "@axe-core/playwright";
import { test, expect, type Page } from "@playwright/test";
import { PAGE_KEYS, pathFor } from "../lib/routes";
import { localeCodes } from "../lib/i18n/config";

const LOCALES = ["en", "es", "de", "fr", "pt", "zh"];

const scan = (page: Page) =>
  new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();

/**
 * axe-core over every locale. Contrast is the reason this runs per language
 * rather than once: a colour pair that passes is not the thing that varies,
 * but the elements that exist and the text that fills them are.
 */
for (const locale of LOCALES) {
  test(`${locale}: no WCAG 2 A/AA violations`, async ({ page }) => {
    // axe scans the whole document, including everything below the fold that
    // has not scrolled into view yet and is therefore still at opacity 0. It
    // reports the blended colour and calls it a contrast failure, for text no
    // user can see. Reduced motion makes every reveal resolve immediately, so
    // the scan measures the state people actually read.
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(`/${locale}`);
    await page.waitForLoadState("networkidle");
    await page.evaluate(() => document.fonts.ready);

    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();

    const summary = results.violations.map(
      (v) => `${v.id} (${v.impact}) × ${v.nodes.length}: ${v.help}`,
    );
    expect(summary, summary.join("\n")).toEqual([]);
  });
}

test("the open language menu is clean too", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/en");
  await page.locator(".lang__trigger").click();
  await expect(page.locator(".lang__list")).toBeVisible();
  // The menu fades in over 180ms; axe samples the blended colour mid-fade.
  await page.evaluate(() =>
    Promise.all(document.getAnimations().map((a) => a.finished.catch(() => {}))),
  );

  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();

  const summary = results.violations.map((v) => `${v.id}: ${v.help}`);
  expect(summary, summary.join("\n")).toEqual([]);
});

test("reduced motion is honoured, not merely declared", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/en");
  await page.waitForLoadState("networkidle");

  const moving = await page.evaluate(
    () =>
      document
        .getAnimations()
        .filter((a) => a.playState === "running")
        .length,
  );
  expect(moving).toBe(0);
});

/**
 * The other four pages, in every language. The home page scan above says
 * nothing about them: each one carries components the front door does not,
 * and the longest German label is the one that breaks a contrast pair or a
 * target size. Two projects are enough for that: axe reads the same tree in
 * every engine, but the phone layout is a different tree.
 */
for (const key of PAGE_KEYS) {
  for (const locale of localeCodes) {
    test(`${locale}/${key}: no WCAG 2 A/AA violations`, async ({ page }, testInfo) => {
      test.skip(
        !["desktop-chromium", "iphone-15"].includes(testInfo.project.name),
        "one desktop layout and one phone layout cover the tree axe reads",
      );

      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.goto(pathFor(key, locale));
      await page.waitForLoadState("networkidle");
      await page.evaluate(() => document.fonts.ready);

      const results = await scan(page);
      const summary = results.violations.map(
        (v) => `${v.id} (${v.impact}) × ${v.nodes.length}: ${v.help}`,
      );
      expect(summary, summary.join("\n")).toEqual([]);
    });
  }
}
