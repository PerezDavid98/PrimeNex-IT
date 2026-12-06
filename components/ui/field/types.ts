/**
 * What every figure behind the page is handed, and what it must answer with.
 *
 * The canvas, the worker handoff, the masks, the still frame for a reader who
 * asked for no motion — all of that is the host's job and none of it changes
 * when the figure does. A figure is given the shape of the screen and what the
 * reader is doing, and it draws. Nothing else.
 */

export type Ctx2D = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
export type Surface = HTMLCanvasElement | OffscreenCanvas;

export interface FieldView {
  /** CSS pixels. */
  width: number;
  height: number;
  /** Backing-store scale, already capped by the host. */
  dpr: number;
}

/** The screen, resolved once per size change. */
export interface Shape {
  /** CSS pixels. */
  cssW: number;
  cssH: number;
  dpr: number;
  /** Device pixels. Figures draw in these: the context transform is identity. */
  w: number;
  h: number;
  /** Margins either side of the 78rem column, so the figure has somewhere to be. */
  wide: boolean;
  /** A phone: every line of text crosses the middle of the screen. */
  narrow: boolean;
}

/** A click or a tap, in CSS pixels, and how long ago. */
export interface Wave {
  x: number;
  y: number;
  age: number;
}

/** What the reader is doing. Lengths in CSS pixels; the figure scales them. */
export interface Reader {
  /** Seconds the figure has been running. */
  t: number;
  /** Scroll position, eased. */
  scrolled: number;
  /** Where the hand is, or -1 before it has been anywhere. */
  handX: number;
  handY: number;
  /** How much of the hand's answer to show, 0 to 1. */
  handLit: number;
  /** The pointer across the screen, -1 to 1, for anything that leans. */
  leanX: number;
  leanY: number;
  waves: Wave[];
}

export interface Figure {
  /** Cut whatever this figure needs for a screen of this shape. */
  build(shape: Shape): void;
  /** One frame, in device pixels, on a cleared context. */
  draw(g: Ctx2D, shape: Shape, r: Reader): void;
  /** The pose a still frame is drawn in. Default: whatever t the host sets. */
  readonly stillAt?: number;
}

export type FieldMessage =
  | {
      type: "init";
      canvas: Surface;
      view: FieldView;
      scroll: number;
      live: boolean;
      fine: boolean;
    }
  | { type: "resize"; view: FieldView }
  | { type: "scroll"; y: number }
  | {
      type: "pointer";
      /** -1..1 across the screen. */
      x: number;
      y: number;
      active: boolean;
      /** The same point in CSS pixels. */
      px?: number;
      py?: number;
    }
  /** A click or tap at a point, in CSS pixels. */
  | { type: "ripple"; x: number; y: number }
  | { type: "visible"; visible: boolean }
  | { type: "live"; live: boolean };

export type FieldEvent =
  | { type: "ready"; live: boolean }
  | { type: "fail" }
  /** The figure has answered a click; how many so far. */
  | { type: "ripple"; count: number }
  /** The figure has taken up the pointer, or let it go. */
  | { type: "near"; near: boolean };
