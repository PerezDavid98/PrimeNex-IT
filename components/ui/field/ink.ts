/**
 * The shared hand of the second family of figures.
 *
 * The first family was engraving: hairlines, grey, exact, one object in the
 * middle. All five of them turned out to be the same animal, which is why
 * none of them looked like anything else and why they were all rejected
 * together. This family is the opposite on every axis that matters: colour
 * instead of grey, broad instead of fine, made by a hand instead of by a
 * machine, and spread down the page instead of planted in the centre.
 *
 * Everything in here is the part they share.
 */

import type { Ctx2D, Reader, Shape } from "./types";
import { ACCENT, TAU, clamp, rng } from "./kit";

/** The site's deepest accent, for whatever sits furthest back. */
export const DEEP = "43,110,133";
/**
 * The accent with the grey taken out of it: the same hue as the buttons,
 * a good deal more saturated. On a near-black page the brand accent comes
 * out as steel at any opacity, and the whole point of this family is that
 * it has a colour. Nothing outside these figures uses it.
 */
export const VIVID = "56,186,228";
/** The one warm note, for whatever the reader is touching. */
export const SPARK = "190,232,246";

export interface Pt {
  x: number;
  y: number;
}

/**
 * A stroke with a width, not a line with a thickness.
 *
 * Canvas gives a line one width for its whole length and a hand does not
 * work like that: it is fat where the hand pressed and thin where it was
 * moving. So a stroke here is a shape, out along one side of the centreline
 * and back along the other, reading its half-width off a curve as it goes.
 */
export function ribbon(g: Ctx2D, pts: Pt[], base: number, press: (u: number) => number) {
  if (pts.length < 3) return;
  const n = pts.length;
  g.beginPath();
  for (let side = 0; side < 2; side++) {
    for (let k = 0; k < n; k++) {
      const i = side ? n - 1 - k : k;
      const prev = pts[Math.max(0, i - 1)];
      const next = pts[Math.min(n - 1, i + 1)];
      const dx = next.x - prev.x;
      const dy = next.y - prev.y;
      const len = Math.hypot(dx, dy) || 1;
      const half = base * press(i / (n - 1)) * (side ? -1 : 1);
      const x = pts[i].x - (dy / len) * half;
      const y = pts[i].y + (dx / len) * half;
      if (side === 0 && k === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
  }
  g.closePath();
  g.fill();
}

/** The mark, six-sided, as it is in the logo. Leaves the path open to use. */
export function hexagon(g: Ctx2D, x: number, y: number, r: number, turn: number) {
  g.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = turn + (i / 6) * TAU;
    const px = x + Math.cos(a) * r;
    const py = y + Math.sin(a) * r;
    if (i === 0) g.moveTo(px, py);
    else g.lineTo(px, py);
  }
  g.closePath();
}

/**
 * The light behind the first screen.
 *
 * Flat black under a headline is what every generated page looks like, and
 * a wash of colour across the top corner is the single change that most
 * alters which kind of site this reads as. It is gone by the time the reader
 * is one screen down, so it costs the rest of the page nothing.
 */
export function heroWash(g: Ctx2D, shape: Shape, r: Reader, strength = 1) {
  const lit = clamp(1 - r.scrolled / (shape.cssH * 1.15), 0, 1) ** 1.4 * strength;
  if (lit <= 0.01) return 0;
  const quiet = shape.narrow ? 0.82 : 1;

  const wash = g.createLinearGradient(0, 0, shape.w * 0.95, shape.h);
  wash.addColorStop(0, `rgba(${ACCENT},${(0.17 * lit * quiet).toFixed(4)})`);
  wash.addColorStop(0.45, `rgba(${DEEP},${(0.1 * lit * quiet).toFixed(4)})`);
  wash.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = wash;
  g.fillRect(0, 0, shape.w, shape.h);

  /* One soft light off to the side, as a lamp would be. */
  const glow = g.createRadialGradient(
    shape.w * 0.22,
    shape.h * 0.3,
    0,
    shape.w * 0.22,
    shape.h * 0.3,
    shape.h * 0.95,
  );
  glow.addColorStop(0, `rgba(${ACCENT},${(0.12 * lit * quiet).toFixed(4)})`);
  glow.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = glow;
  g.fillRect(0, 0, shape.w, shape.h);
  return lit;
}

/**
 * A closed shape with a torn edge.
 *
 * The first try came out as a lumpy blob, which taught the lesson: paper
 * does not tear into a wobbly circle. It tears along something close to a
 * straight line, and what makes the edge read as torn is not the big shape
 * at all but what happens in the last two or three pixels of it.
 *
 * So the outline is a near-regular polygon, and the tear is a short random
 * walk along each side: each step carries over most of the last one, which
 * is why the edge drifts instead of buzzing, and every so often a fibre lets
 * go and takes a spur out with it. Both are seeded, so a given scrap is the
 * same scrap every time the page is opened.
 */
export function tornShape(
  g: Ctx2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  turn: number,
  seed: number,
) {
  const r = rng(seed);
  const corners = 5 + Math.floor(r() * 3);
  const base: Pt[] = [];
  for (let i = 0; i < corners; i++) {
    const a = turn + (i / corners) * TAU + (r() - 0.5) * 0.22;
    /* Near-regular. A sheet of paper, not an amoeba. */
    const k = 0.9 + r() * 0.2;
    base.push({ x: cx + Math.cos(a) * rx * k, y: cy + Math.sin(a) * ry * k });
  }

  g.beginPath();
  for (let i = 0; i < corners; i++) {
    const a = base[i];
    const b = base[(i + 1) % corners];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    /* A step every few pixels. Any coarser and raggedness becomes lumpiness. */
    const steps = Math.max(12, Math.min(90, Math.round(len / 6)));
    let off = 0;
    for (let s = 0; s < steps; s++) {
      const u = s / steps;
      off = off * 0.62 + (r() - 0.5) * len * 0.016;
      const spur = r() < 0.06 ? (r() - 0.5) * len * 0.075 : 0;
      const x = a.x + dx * u + nx * (off + spur);
      const y = a.y + dy * u + ny * (off + spur);
      if (i === 0 && s === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
  }
  g.closePath();
}

/**
 * A soft dab, the way an airbrush or a loaded brush puts colour down.
 *
 * Canvas has no blur worth relying on across engines, so softness is built
 * the way it was built before there were filters: a radial gradient with
 * nothing at its edge, laid down over and over along the path.
 */
export function dab(g: Ctx2D, x: number, y: number, radius: number, rgb: string, alpha: number) {
  const grad = g.createRadialGradient(x, y, 0, x, y, radius);
  grad.addColorStop(0, `rgba(${rgb},${alpha.toFixed(4)})`);
  grad.addColorStop(0.55, `rgba(${rgb},${(alpha * 0.45).toFixed(4)})`);
  grad.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = grad;
  g.fillRect(x - radius, y - radius, radius * 2, radius * 2);
}
