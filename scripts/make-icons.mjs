// The site's icons, from the real mark: the browser tab, Google's results,
// a phone's home screen, an installed app. Run it when public/logo.png
// changes; what it writes is committed, so a build never depends on it.
//
//   node scripts/make-icons.mjs
//
// The supplied logo is the hexagon and its wordmark, light on transparent.
// Only the hexagon is used, and its inside, which is see-through in the
// source, is filled with the site's night so the white P reads on a light
// tab strip as well as on a dark one. The outside stays transparent: the
// hexagon is the silhouette, not a square with a hexagon in it.
import { writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const LOGO = path.resolve("public/logo.png");
const PUBLIC = path.resolve("public");
const NIGHT = { r: 0x16, g: 0x19, b: 0x1d };
const GROUND = "#141518"; // the page's own theme colour (layout.tsx)

// Columns 0 to 379 hold the hexagon and its margin; the letters start at 385.
const { data, info } = await sharp(LOGO)
  .extract({ left: 0, top: 0, width: 380, height: 392 })
  .ensureAlpha()
  .raw()
  .toBuffer({ resolveWithObject: true });
const W = info.width;
const H = info.height;
const alpha = (i) => data[i * 4 + 3];

// Outside: every faint pixel reachable from the edge of the picture.
const outside = new Uint8Array(W * H);
const stack = [];
const reach = (x, y) => {
  const i = y * W + x;
  if (outside[i] || alpha(i) >= 128) return;
  outside[i] = 1;
  stack.push(i);
};
for (let x = 0; x < W; x++) { reach(x, 0); reach(x, H - 1); }
for (let y = 0; y < H; y++) { reach(0, y); reach(W - 1, y); }
while (stack.length) {
  const i = stack.pop();
  const x = i % W;
  const y = (i / W) | 0;
  if (x > 0) reach(x - 1, y);
  if (x < W - 1) reach(x + 1, y);
  if (y > 0) reach(x, y - 1);
  if (y < H - 1) reach(x, y + 1);
}

// Inside: what is not outside and not solid, grown a few pixels so the fill
// runs under the ring's soft inner edge and leaves no light seam.
let inside = new Uint8Array(W * H);
for (let i = 0; i < W * H; i++) inside[i] = !outside[i] && alpha(i) < 250 ? 1 : 0;
for (let pass = 0; pass < 5; pass++) {
  const grown = inside.slice();
  for (let y = 1; y < H - 1; y++) {
    for (let x = 1; x < W - 1; x++) {
      const i = y * W + x;
      if (!inside[i] && !outside[i] && (inside[i - 1] || inside[i + 1] || inside[i - W] || inside[i + W])) grown[i] = 1;
    }
  }
  inside = grown;
}

const fill = Buffer.alloc(W * H * 4);
for (let i = 0; i < W * H; i++) {
  if (!inside[i]) continue;
  fill[i * 4] = NIGHT.r;
  fill[i * 4 + 1] = NIGHT.g;
  fill[i * 4 + 2] = NIGHT.b;
  fill[i * 4 + 3] = 255;
}

// The badge, cropped to the hexagon and centred in a square.
const raw = { raw: { width: W, height: H, channels: 4 } };
const merged = await sharp(fill, raw).composite([{ input: await sharp(data, raw).png().toBuffer() }]).png().toBuffer();
const trimmed = await sharp(merged).trim({ threshold: 0 }).png().toBuffer({ resolveWithObject: true });
const side = Math.max(trimmed.info.width, trimmed.info.height);
const clear = { r: 0, g: 0, b: 0, alpha: 0 };
const badge = await sharp({ create: { width: side, height: side, channels: 4, background: clear } })
  .composite([{
    input: trimmed.data,
    left: Math.round((side - trimmed.info.width) / 2),
    top: Math.round((side - trimmed.info.height) / 2),
  }])
  .png()
  .toBuffer();

/** The badge at a size, on transparent or on the page's ground, at a share of the square. */
async function render(size, { ground = null, share = 1 } = {}) {
  const inner = Math.round(size * share);
  const mark = await sharp(badge)
    .resize(inner, inner, { kernel: "lanczos3" })
    // Below 64px the P's counters close up; a light sharpen holds them open.
    .sharpen(size <= 48 ? { sigma: 0.5 } : undefined)
    .png()
    .toBuffer();
  const offset = Math.round((size - inner) / 2);
  return sharp({ create: { width: size, height: size, channels: 4, background: ground ?? clear } })
    .composite([{ input: mark, left: offset, top: offset }])
    .png({ compressionLevel: 9 })
    .toBuffer();
}

// favicon.ico: 16, 32 and 48 as PNG frames. 48 is the size Google asks for
// (a multiple of 48px square) and what Windows pins.
const frames = await Promise.all([16, 32, 48].map((s) => render(s)));
const header = Buffer.alloc(6 + frames.length * 16);
header.writeUInt16LE(0, 0);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(frames.length, 4);
let offset = header.length;
frames.forEach((png, k) => {
  const size = [16, 32, 48][k];
  const at = 6 + k * 16;
  header.writeUInt8(size, at);
  header.writeUInt8(size, at + 1);
  header.writeUInt8(0, at + 2);
  header.writeUInt8(0, at + 3);
  header.writeUInt16LE(1, at + 4);
  header.writeUInt16LE(32, at + 6);
  header.writeUInt32LE(png.length, at + 8);
  header.writeUInt32LE(offset, at + 12);
  offset += png.length;
});
await writeFile(path.join(PUBLIC, "favicon.ico"), Buffer.concat([header, ...frames]));

// Tabs on dense screens, Google, Android: transparent around the hexagon.
await writeFile(path.join(PUBLIC, "icon-192.png"), await render(192));
await writeFile(path.join(PUBLIC, "icon-512.png"), await render(512));
// iOS fills transparency with black and rounds the corners itself, so the
// home-screen icon is the badge on the page's ground, with room to breathe.
await writeFile(path.join(PUBLIC, "apple-touch-icon.png"), await render(180, { ground: GROUND, share: 0.72 }));
// Android's maskable icon: everything that matters inside the safe circle.
await writeFile(path.join(PUBLIC, "icon-maskable-512.png"), await render(512, { ground: GROUND, share: 0.62 }));

console.log("icons: favicon.ico (16, 32, 48), icon-192, icon-512, apple-touch-icon, icon-maskable-512");
