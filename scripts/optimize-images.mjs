// Makes every width the pages ask for, ahead of time, for the static export.
// public/img/*.jpg -> public/img/w/<name>-<width>.webp. Never upscales: a
// width past the original is the original, re-encoded. Skips files that are
// already newer than their source, so a second run costs nothing.
import { mkdir, readdir, stat } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { DEVICE_SIZES, IMAGE_SIZES } from "../lib/image-widths.mjs";

const SRC = path.resolve("public/img");
const OUT = path.join(SRC, "w");
const WIDTHS = [...IMAGE_SIZES, ...DEVICE_SIZES];

await mkdir(OUT, { recursive: true });
const files = (await readdir(SRC)).filter((f) => /\.(jpe?g|png)$/i.test(f));

let made = 0;
for (const file of files) {
  const input = path.join(SRC, file);
  const { mtimeMs } = await stat(input);
  const { width: original = 0 } = await sharp(input).metadata();
  const name = file.replace(/\.(jpe?g|png)$/i, "");
  for (const width of WIDTHS) {
    const output = path.join(OUT, `${name}-${width}.webp`);
    const done = await stat(output).catch(() => null);
    if (done && done.mtimeMs >= mtimeMs) continue;
    await sharp(input)
      .resize({ width: Math.min(width, original), withoutEnlargement: true })
      .webp({ quality: 72, effort: 5 })
      .toFile(output);
    made++;
  }
}
// The hexagon alone, for the header, the footer and the orbit's core. The
// supplied logo is a 943px PNG of the mark and its wordmark; every place it
// appears shows only the mark, under 50px tall, and the wordmark is set as
// live type. Columns 0 to 379 hold the hexagon and its margin, and the
// letters start at 385. Three times the tallest showing (48px) keeps it sharp
// on any screen, at a few kilobytes rather than thirty-four.
const LOGO = path.resolve("public/logo.png");
const MARK = path.join(OUT, "logo-mark.webp");
const logoTime = (await stat(LOGO)).mtimeMs;
const markDone = await stat(MARK).catch(() => null);
if (!markDone || markDone.mtimeMs < logoTime) {
  await sharp(LOGO)
    .extract({ left: 0, top: 0, width: 380, height: 392 })
    .resize({ height: 144 })
    .webp({ quality: 90, alphaQuality: 100, effort: 6 })
    .toFile(MARK);
  made++;
}

console.log(`images: ${made} made, ${files.length * WIDTHS.length + 1 - made} up to date`);
