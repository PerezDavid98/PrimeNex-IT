/**
 * The small things every figure needs: somewhere to draw off-screen, a
 * repeatable kind of randomness, and the page's own colours.
 */

import type { Ctx2D, Surface } from "./types";

export const TAU = Math.PI * 2;

/* Sampled from the mark, like everything else on the page. */
export const INK = "226,236,242";
export const ACCENT = "108,188,214";
export const ACCENT_HOT = "150,214,234";

export function makeSurface(w: number, h: number): Surface {
  if (typeof OffscreenCanvas !== "undefined") return new OffscreenCanvas(w, h);
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}

export function context(surface: Surface): Ctx2D | null {
  return (surface as OffscreenCanvas).getContext("2d") as Ctx2D | null;
}

export function clamp(v: number, lo: number, hi: number) {
  return v < lo ? lo : v > hi ? hi : v;
}

/** Eases toward a target at a rate that does not depend on the frame rate. */
export function ease(current: number, target: number, dt: number, tau: number) {
  return current + (target - current) * (1 - Math.exp(-dt / tau));
}

/**
 * A repeatable random sequence.
 *
 * Several of these figures are meant to look like something a person made,
 * and a person's hand is never exactly on the mark. That irregularity has to
 * be the same irregularity every time the page is opened, or the figure stops
 * being a drawing and becomes an animation of a drawing. So: seeded, and the
 * seed is written into the figure.
 */
export function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A hand's wander: smooth, slow, and between -1 and 1. */
export function wander(seed: number, points = 16) {
  const r = rng(seed);
  const knots = Array.from({ length: points }, () => r() * 2 - 1);
  return (u: number) => {
    const x = ((u % 1) + 1) % 1;
    const i = x * points;
    const a = knots[Math.floor(i) % points];
    const b = knots[(Math.floor(i) + 1) % points];
    const f = i - Math.floor(i);
    // Smoothstep between knots: no corners, so no tell of a lookup table.
    return a + (b - a) * f * f * (3 - 2 * f);
  };
}

/**
 * Fades a square bitmap out toward its edge, and optionally clears its middle.
 *
 * A figure that stops at a hard circle reads as a shape laid on the page; one
 * that dissolves reads as something the page was printed with.
 */
export function feather(g: Ctx2D, size: number, inner: number, outer: number) {
  const r = size / 2;
  const lo = clamp(inner, 0, 0.9);
  const hi = clamp(outer, lo + 0.06, 0.995);
  const rise = Math.min(lo + 0.14, hi - 0.01);
  const grad = g.createRadialGradient(r, r, 0, r, r, r);
  grad.addColorStop(0, "rgba(0,0,0,0)");
  grad.addColorStop(lo, "rgba(0,0,0,0)");
  grad.addColorStop(rise, "rgba(0,0,0,1)");
  grad.addColorStop(hi, "rgba(0,0,0,1)");
  grad.addColorStop(1, "rgba(0,0,0,0)");

  g.globalCompositeOperation = "destination-in";
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  g.globalCompositeOperation = "source-over";
}

/** Fades a bitmap out at its top and bottom edges only. */
export function featherBand(g: Ctx2D, w: number, h: number, edge: number) {
  const grad = g.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, "rgba(0,0,0,0)");
  grad.addColorStop(edge, "rgba(0,0,0,1)");
  grad.addColorStop(1 - edge, "rgba(0,0,0,1)");
  grad.addColorStop(1, "rgba(0,0,0,0)");
  g.globalCompositeOperation = "destination-in";
  g.fillStyle = grad;
  g.fillRect(0, 0, w, h);
  g.globalCompositeOperation = "source-over";
}
