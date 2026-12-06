/**
 * The host for the figure behind the page.
 *
 * It owns everything that is true whatever is drawn: the canvas and its
 * size, the eased scroll, where the hand is and how much of its answer to
 * show, the waves a click sends out, the frame loop and its cap, and the
 * single still frame drawn for a reader who asked for no motion. The figure
 * is handed the shape of the screen and what the reader is doing, and draws.
 *
 * Splitting it this way is what made half a dozen backgrounds affordable
 * while one was being chosen: the worker handoff, the masks, the
 * reduced-motion path and the tests all stayed put, and each figure was one
 * file with two methods in it. One of them shipped (field/red.ts); the split
 * stays, because it is also what keeps the hard parts out of the drawing.
 */

import { red } from "./field/red";
import type {
  Ctx2D,
  FieldEvent,
  FieldMessage,
  FieldView,
  Figure,
  Reader,
  Shape,
  Surface,
  Wave,
} from "./field/types";
import { context, ease } from "./field/kit";

export type { FieldEvent, FieldMessage, FieldView } from "./field/types";

/** Longer than any figure's own answer, so none is cut short. */
const WAVE_LIFE = 2.8;
const MAX_WAVES = 4;

class Field {
  readonly surface: Surface;
  readonly ctx: Ctx2D;
  figure: Figure;

  shape: Shape = { cssW: 0, cssH: 0, dpr: 1, w: 0, h: 0, wide: false, narrow: false };
  reader: Reader = {
    t: 0,
    scrolled: 0,
    handX: -1,
    handY: -1,
    handLit: 0,
    leanX: 0,
    leanY: 0,
    waves: [] as Wave[],
  };

  scroll = 0;
  handOn = false;
  nearCount = 0;

  constructor(surface: Surface, ctx: Ctx2D) {
    this.surface = surface;
    this.ctx = ctx;
    this.figure = red();
  }

  /** True when the shape changed and the figure had to be cut again. */
  resize(view: FieldView): boolean {
    const dpr = view.dpr || 1;
    const s = this.shape;
    if (view.width === s.cssW && view.height === s.cssH && dpr === s.dpr) return false;

    this.shape = {
      cssW: view.width,
      cssH: view.height,
      dpr,
      w: Math.max(1, Math.round(view.width * dpr)),
      h: Math.max(1, Math.round(view.height * dpr)),
      wide: view.width >= 1200,
      narrow: Math.min(view.width, view.height) < 768,
    };

    const target = this.surface as { width: number; height: number };
    target.width = this.shape.w;
    target.height = this.shape.h;

    this.figure.build(this.shape);
    return true;
  }

  setScroll(y: number, immediate = false) {
    this.scroll = y;
    if (immediate) this.reader.scrolled = y;
  }

  setPointer(x: number, y: number, active: boolean, px?: number, py?: number) {
    this.handOn = active;
    this.reader.leanX = active ? x : 0;
    this.reader.leanY = active ? y : 0;
    if (active && px !== undefined && py !== undefined) {
      this.reader.handX = px;
      this.reader.handY = py;
    }
  }

  ripple(x: number, y: number): number {
    const waves = this.reader.waves;
    if (waves.length >= MAX_WAVES) waves.shift();
    waves.push({ x, y, age: 0 });
    return waves.length;
  }

  step(dt: number) {
    const r = this.reader;
    r.t += dt;
    /* Short enough that the field feels attached to the page: at a fifth of
       a second it lagged the scroll and then caught up, which reads as the
       page being heavy rather than as depth. */
    r.scrolled = ease(r.scrolled, this.scroll, dt, 0.13);
    r.handLit = ease(r.handLit, this.handOn ? 1 : 0, dt, this.handOn ? 0.2 : 0.45);

    for (let i = r.waves.length - 1; i >= 0; i--) {
      r.waves[i].age += dt;
      if (r.waves[i].age >= WAVE_LIFE) r.waves.splice(i, 1);
    }

    this.nearCount = this.handOn ? 1 : 0;
  }

  /**
   * The pose a still frame is drawn in. Fixed rather than wherever the clock
   * happens to be, so the frame is the same every time the page is opened.
   */
  settle() {
    const r = this.reader;
    r.t = this.figure.stillAt ?? 6;
    r.scrolled = this.scroll;
    r.handLit = 0;
    r.leanX = 0;
    r.leanY = 0;
    r.waves.length = 0;
    this.nearCount = 0;
  }

  draw() {
    const g = this.ctx;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, this.shape.w, this.shape.h);
    this.figure.draw(g, this.shape, this.reader);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 1;
    g.globalCompositeOperation = "source-over";
  }
}

/* ------------------------------------------------------------------ */
/* The frame loop                                                      */
/* ------------------------------------------------------------------ */

type Frame = (now: number) => void;
interface Scheduler {
  request: (cb: Frame) => number;
  cancel: (id: number) => void;
}

function scheduler(): Scheduler {
  const g = globalThis as unknown as {
    requestAnimationFrame?: (cb: Frame) => number;
    cancelAnimationFrame?: (id: number) => void;
  };
  if (typeof g.requestAnimationFrame === "function" && typeof g.cancelAnimationFrame === "function") {
    const raf = g.requestAnimationFrame.bind(globalThis);
    const caf = g.cancelAnimationFrame.bind(globalThis);
    return { request: raf, cancel: caf };
  }
  // A worker without requestAnimationFrame (older Safari): a timer at display rate.
  return {
    request: (cb) => setTimeout(() => cb(performance.now()), 16) as unknown as number,
    cancel: (id) => clearTimeout(id),
  };
}

/**
 * Runs a field. Live: a frame per display frame, capped at sixty. Still: one
 * frame, from a fixed pose, drawn again only when the size changes.
 */
export function createFieldHost(notify: (event: FieldEvent) => void) {
  let field: Field | null = null;
  let live = false;
  let visible = true;
  let frame = 0;
  let last = 0;
  let announced = false;
  let gathered = false;
  const clock = scheduler();

  const announce = () => {
    if (announced) return;
    announced = true;
    notify({ type: "ready", live });
  };

  const stop = () => {
    if (frame) clock.cancel(frame);
    frame = 0;
  };

  const tick = (now: number) => {
    frame = 0;
    if (!field || !live || !visible) return;
    const elapsed = now - last;
    /* Sixty is plenty for something this slow, so a 120Hz screen gets every
       other frame. The gate is eleven milliseconds rather than fifteen: a
       60Hz screen's frames do not arrive exactly 16.7ms apart, and a gate
       just under that threw away the early ones and then waited a whole
       frame for the next, which is a visible hitch while scrolling. */
    if (elapsed < 11) {
      frame = clock.request(tick);
      return;
    }
    last = now;
    field.step(Math.min(0.05, elapsed / 1000));
    field.draw();
    announce();
    // Only the change is worth a message: the figure has the pointer, or has let it go.
    const near = field.nearCount > 0;
    if (near !== gathered) {
      gathered = near;
      notify({ type: "near", near });
    }
    frame = clock.request(tick);
  };

  const still = () => {
    if (!field) return;
    field.settle();
    field.draw();
    announce();
  };

  const run = () => {
    stop();
    if (!field) return;
    if (live && visible) {
      last = performance.now() - 16;
      frame = clock.request(tick);
    } else if (!live) {
      still();
    }
  };

  return (msg: FieldMessage) => {
    switch (msg.type) {
      case "init": {
        const ctx = context(msg.canvas);
        if (!ctx) {
          notify({ type: "fail" });
          return;
        }
        field = new Field(msg.canvas, ctx);
        field.resize(msg.view);
        field.setScroll(msg.scroll, true);
        live = msg.live;
        run();
        break;
      }
      case "resize": {
        if (!field) return;
        field.resize(msg.view);
        if (!live) still();
        else if (visible) field.draw();
        break;
      }
      case "scroll":
        field?.setScroll(msg.y);
        break;
      case "pointer":
        // A still frame does not follow the hand.
        if (!live) return;
        field?.setPointer(msg.x, msg.y, msg.active, msg.px, msg.py);
        break;
      case "ripple":
        // A still frame does not answer: nothing should move for a reader who asked for stillness.
        if (!field || !live) return;
        notify({ type: "ripple", count: field.ripple(msg.x, msg.y) });
        break;
      case "visible":
        visible = msg.visible;
        run();
        break;
      case "live":
        live = msg.live;
        run();
        break;
    }
  };
}
