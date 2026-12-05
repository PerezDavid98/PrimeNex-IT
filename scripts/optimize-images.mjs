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
console.log(`images: ${made} made, ${files.length * WIDTHS.length - made} up to date`);
