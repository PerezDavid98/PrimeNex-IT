/**
 * Lettering that was written, not set.
 *
 * The name has to appear on the board behind the page, and there is only one
 * honest way to put it there. Typing it into the canvas with a font would
 * give a line of type lying on top of a drawing: the one thing in the whole
 * field that no hand made, sitting next to twenty things that look as though
 * a hand did. It would read as a watermark, which is what a stock template
 * does.
 *
 * So the letters are drawn the way the rest of the figure is drawn: as
 * strokes, in one go, by something that is not quite steady. Each letter is
 * the path a marker takes across a whiteboard — a P is one stroke up, over
 * and round, because that is how a person writes a P on a wall — cut into
 * short steps and then walked off the line a little, the same way every time
 * the page opens.
 *
 * There is no font here and nothing to load. It renders the same in a worker
 * as on the main thread, on any browser, at any size, because it is geometry.
 */

import type { Pt } from "./ink";
import { rng } from "./kit";

/**
 * A letter, in a box one unit tall: y 0 is the cap line, y 1 the baseline,
 * x 0 the left edge. Each entry is one stroke of the marker.
 */
interface Glyph {
  /** How far the pen has moved across by the time the letter is done. */
  w: number;
  strokes: [number, number][][];
}

const GLYPHS: Record<string, Glyph> = {
  P: {
    w: 0.8,
    strokes: [
      [
        [0, 1],
        [0, 0],
        [0.6, 0],
        [0.8, 0.16],
        [0.8, 0.34],
        [0.6, 0.5],
        [0, 0.5],
      ],
    ],
  },
  R: {
    w: 0.82,
    strokes: [
      [
        [0, 1],
        [0, 0],
        [0.6, 0],
        [0.8, 0.16],
        [0.8, 0.34],
        [0.6, 0.5],
        [0, 0.5],
      ],
      [
        [0.38, 0.5],
        [0.82, 1],
      ],
    ],
  },
  I: {
    w: 0.06,
    strokes: [
      [
        [0.03, 0],
        [0.03, 1],
      ],
    ],
  },
  M: {
    w: 0.86,
    strokes: [
      [
        [0, 1],
        [0, 0],
        [0.43, 0.58],
        [0.86, 0],
        [0.86, 1],
      ],
    ],
  },
  E: {
    w: 0.76,
    strokes: [
      [
        [0.76, 0],
        [0, 0],
        [0, 1],
        [0.76, 1],
      ],
      [
        [0, 0.5],
        [0.54, 0.5],
      ],
    ],
  },
  N: {
    w: 0.8,
    strokes: [
      [
        [0, 1],
        [0, 0],
        [0.8, 1],
        [0.8, 0],
      ],
    ],
  },
  X: {
    w: 0.8,
    strokes: [
      [
        [0, 0],
        [0.8, 1],
      ],
      [
        [0.8, 0],
        [0, 1],
      ],
    ],
  },
  T: {
    w: 0.84,
    strokes: [
      [
        [0, 0],
        [0.84, 0],
      ],
      [
        [0.42, 0],
        [0.42, 1],
      ],
    ],
  },
};

/** The pen is put down this often along a stroke. Short enough that the
    wander reads as a hand, long enough not to read as noise. */
const STEP = 0.13;
/** A space, in the same units. */
const SPACE = 0.4;

function subdivide(stroke: [number, number][]): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i < stroke.length - 1; i++) {
    const [x0, y0] = stroke[i];
    const [x1, y1] = stroke[i + 1];
    const n = Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0) / STEP));
    for (let k = 0; k < n; k++) {
      const u = k / n;
      out.push({ x: x0 + (x1 - x0) * u, y: y0 + (y1 - y0) * u });
    }
  }
  const end = stroke[stroke.length - 1];
  out.push({ x: end[0], y: end[1] });
  return out;
}

/**
 * Walks a stroke off its own line.
 *
 * A correlated walk, not noise at every point: a hand that is a little left
 * of the line stays a little left of it for a while. The two ends are held
 * closer in, because letters that drift at the ends stop sitting on a line
 * and the word falls apart.
 */
function shake(pts: Pt[], r: () => number, amp: number): Pt[] {
  let ox = 0;
  let oy = 0;
  const last = pts.length - 1;
  return pts.map((p, i) => {
    ox = ox * 0.55 + (r() - 0.5) * amp;
    oy = oy * 0.55 + (r() - 0.5) * amp;
    const hold = i === 0 || i === last ? 0.4 : 1;
    return { x: p.x + ox * hold, y: p.y + oy * hold };
  });
}

export interface Lettering {
  /** Every stroke, in units of the cap height, laid out left to right. */
  strokes: Pt[][];
  /** How wide the whole thing is, in the same units. */
  width: number;
}

/**
 * Writes a word out as strokes.
 *
 * Anything it has no letter for is skipped, so the caller gets a shorter
 * word rather than a hole: there is nothing here worth throwing for.
 */
export function letters(text: string, seed: number, tracking = 0.22): Lettering {
  const r = rng(seed);
  const strokes: Pt[][] = [];
  let x = 0;

  for (const ch of text.toUpperCase()) {
    if (ch === " ") {
      x += SPACE;
      continue;
    }
    const glyph = GLYPHS[ch];
    if (!glyph) continue;
    for (const stroke of glyph.strokes) {
      const walked = shake(subdivide(stroke), r, 0.042);
      strokes.push(walked.map((p) => ({ x: p.x + x, y: p.y })));
    }
    x += glyph.w + tracking;
  }

  return { strokes, width: Math.max(0, x - tracking) };
}
