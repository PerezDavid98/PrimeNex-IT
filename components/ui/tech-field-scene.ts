/**
 * The technology field: the scene itself, with no idea where it is running.
 *
 * The same module is the body of the Web Worker, drawing into an
 * OffscreenCanvas, and of the main-thread fallback, drawing into the canvas
 * element directly. One scene and two hosts means the two paths cannot drift
 * apart.
 *
 * Everything is Canvas 2D with its own perspective maths. No library: a
 * camera, a projection, a handful of meshes and a lot of thin lines.
 *
 *   - A network: systems scattered through a volume and linked to their near
 *     neighbours. Links are found again every frame, so as the nodes drift
 *     the network rewires itself, slowly, the way an integration estate does.
 *   - Data: packets of light travelling along the links, carried on from node
 *     to node, warming each link they cross. Hubs, cut from the brand
 *     hexagon, answer every arrival with a ring.
 *   - Solids: an icosahedron, a nested data block, the hexagonal prism, a
 *     database cylinder and a dial, tumbling slowly in the margins, lit from
 *     the front and swept now and then by a glint.
 *   - Light: a few soft pools of the accent, far back, which is where the
 *     page's light comes from.
 *
 * The camera drifts on its own, orbits a few degrees toward a fine pointer,
 * and descends through the field as the page scrolls, with a little forward
 * travel, so figures pass the reader at the speed their depth gives them.
 */

type Ctx2D = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
type Surface = HTMLCanvasElement | OffscreenCanvas;

export interface FieldView {
  /** CSS pixels. */
  width: number;
  height: number;
  /** Backing-store scale, already capped by the host. */
  dpr: number;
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
  | { type: "pointer"; x: number; y: number; active: boolean }
  | { type: "visible"; visible: boolean }
  | { type: "live"; live: boolean };

export type FieldEvent = { type: "ready"; live: boolean } | { type: "fail" };

/* ------------------------------------------------------------------ */
/* Constants. World units are arbitrary; the camera sits at the origin */
/* looking down +z, y up.                                              */
/* ------------------------------------------------------------------ */

const DEG = Math.PI / 180;
const TAU = Math.PI * 2;

const FOV = 50 * DEG;
/** Nothing is projected nearer than this. */
const NEAR = 0.6;
/**
 * The network lives in a slab of depth, like the focus of a lens: it fades in
 * at the far side, is sharpest through the middle, and fades out again before
 * anything gets close enough to fill the screen with one line. The camera's
 * forward travel carries nodes through it and the slab wraps behind.
 */
const SLAB_NEAR = 2.3;
const SLAB_FAR = 9.8;
/** Solids and light pools fog out by here. */
const FAR = 12;
/** The point the camera orbits when it leans toward the pointer. */
const PIVOT = 5.6;
/** A link forms inside this distance, and is at full strength inside 55% of it. */
const LINK = 1.45;
const HUB_LINK = 2.05;
/** How far a point at the reference depth moves for each pixel scrolled. */
const SCROLL_REF_DEPTH = 5;
const SCROLL_PARALLAX = 0.62;
/** Forward travel per unit of descent. */
const DOLLY = 0.32;

const MAX_LINKS = 1400;
/** Light pools, and how far apart they sit, in half-heights of the screen at their depth. */
const POOLS = 6;
const POOL_STEP = 1.45;
/** The pools are lit at an eighth of the resolution and scaled up once: they are
    nothing but soft gradients, from a sprite already stretched sixteen times, and
    at full size they were two thirds of the cost of a frame. */
const POOL_SCALE = 1 / 8;
const MAX_PACKETS = 26;
const MAX_PULSES = 12;
const ADJ = 10;

/* The palette, as rgb triplets for string building. */
const INK = "226,236,242";
const ACCENT = "108,188,214";
const ACCENT_HOT = "150,214,234";
const CORE = "236,250,255";

/* ------------------------------------------------------------------ */
/* Small maths                                                         */
/* ------------------------------------------------------------------ */

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clamp(v: number, lo: number, hi: number) {
  return v < lo ? lo : v > hi ? hi : v;
}

function smooth(e0: number, e1: number, x: number) {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}

/** Into [-size/2, size/2). */
function wrap(v: number, size: number) {
  return v - size * Math.floor(v / size + 0.5);
}

/** Exponential approach that does not depend on the frame rate. */
function ease(current: number, target: number, dt: number, tau: number) {
  return target + (current - target) * Math.exp(-dt / tau);
}

/* ------------------------------------------------------------------ */
/* Meshes. Vertices in a unit radius, edges as index pairs.            */
/* ------------------------------------------------------------------ */

interface Mesh {
  v: Float32Array;
  e: Uint16Array;
  /** Indices of the vertices that carry a point of light. */
  dots: Uint16Array;
}

function mesh(verts: number[][], edges: number[][], dots: number[] = []): Mesh {
  return {
    v: Float32Array.from(verts.flat()),
    e: Uint16Array.from(edges.flat()),
    dots: Uint16Array.from(dots),
  };
}

function edgesAtDistance(verts: number[][], d: number) {
  const edges: number[][] = [];
  for (let i = 0; i < verts.length; i++) {
    for (let j = i + 1; j < verts.length; j++) {
      const dx = verts[i][0] - verts[j][0];
      const dy = verts[i][1] - verts[j][1];
      const dz = verts[i][2] - verts[j][2];
      if (Math.abs(Math.hypot(dx, dy, dz) - d) < 1e-3) edges.push([i, j]);
    }
  }
  return edges;
}

/** Cloud: twelve vertices, thirty edges, a point of light at every vertex. */
function icosahedron(): Mesh {
  const p = (1 + Math.sqrt(5)) / 2;
  const raw = [
    [-1, p, 0], [1, p, 0], [-1, -p, 0], [1, -p, 0],
    [0, -1, p], [0, 1, p], [0, -1, -p], [0, 1, -p],
    [p, 0, -1], [p, 0, 1], [-p, 0, -1], [-p, 0, 1],
  ];
  const edges = edgesAtDistance(raw, 2);
  const r = Math.hypot(1, p);
  const verts = raw.map(([x, y, z]) => [x / r, y / r, z / r]);
  return mesh(verts, edges, verts.map((_, i) => i));
}

/** A data block: a cube carrying a smaller one inside it, corner to corner. */
function nestedCube(): Mesh {
  const verts: number[][] = [];
  const s = 1 / Math.sqrt(3);
  for (const k of [1, 0.48]) {
    for (let i = 0; i < 8; i++) {
      verts.push([(i & 1 ? 1 : -1) * s * k, (i & 2 ? 1 : -1) * s * k, (i & 4 ? 1 : -1) * s * k]);
    }
  }
  const edges: number[][] = [];
  for (const base of [0, 8]) {
    for (let i = 0; i < 8; i++) {
      for (const bit of [1, 2, 4]) {
        const j = i ^ bit;
        if (j > i) edges.push([base + i, base + j]);
      }
    }
  }
  for (let i = 0; i < 8; i++) edges.push([i, i + 8]);
  return mesh(verts, edges, [0, 1, 2, 3, 4, 5, 6, 7]);
}

/** The brand: a pointy-top hexagonal prism with the logo's bevelled frame on its face. */
function hexPrism(): Mesh {
  const verts: number[][] = [];
  const depth = 0.34;
  const ring = (r: number, z: number) => {
    for (let i = 0; i < 6; i++) {
      const a = Math.PI / 2 + (i * TAU) / 6;
      verts.push([Math.cos(a) * r, Math.sin(a) * r, z]);
    }
  };
  ring(1, -depth);
  ring(1, depth);
  ring(0.62, -depth);
  const edges: number[][] = [];
  for (let i = 0; i < 6; i++) {
    const j = (i + 1) % 6;
    edges.push([i, j], [6 + i, 6 + j], [i, 6 + i], [12 + i, 12 + j], [i, 12 + i]);
  }
  return mesh(verts, edges, [0, 1, 2, 3, 4, 5]);
}

/** A database: the stacked-disc cylinder every architecture diagram draws. */
function cylinder(): Mesh {
  const verts: number[][] = [];
  const edges: number[][] = [];
  const seg = 28;
  const levels = [-0.86, -0.3, 0.26, 0.86];
  const r = 0.74;
  levels.forEach((y, li) => {
    for (let i = 0; i < seg; i++) {
      const a = (i * TAU) / seg;
      verts.push([Math.cos(a) * r, y, Math.sin(a) * r]);
      edges.push([li * seg + i, li * seg + ((i + 1) % seg)]);
    }
  });
  for (let i = 0; i < seg; i += 4) {
    for (let li = 0; li < levels.length - 1; li++) edges.push([li * seg + i, (li + 1) * seg + i]);
  }
  return mesh(verts, edges);
}

/** A dial: two rings and their ticks, the shape of a sync that never stops. */
function dial(): Mesh {
  const verts: number[][] = [];
  const edges: number[][] = [];
  const seg = 44;
  for (const [ri, r] of [1, 0.8].entries()) {
    for (let i = 0; i < seg; i++) {
      const a = (i * TAU) / seg;
      verts.push([Math.cos(a) * r, 0, Math.sin(a) * r]);
      edges.push([ri * seg + i, ri * seg + ((i + 1) % seg)]);
    }
  }
  for (let i = 0; i < seg; i += 2) edges.push([i, seg + i]);
  // A short spindle through the centre, so the tumble reads in three dimensions.
  const top = verts.push([0, 0.42, 0]) - 1;
  const bottom = verts.push([0, -0.42, 0]) - 1;
  edges.push([top, bottom]);
  return mesh(verts, edges, [top, bottom]);
}

/* ------------------------------------------------------------------ */
/* Batching. A frame is a few hundred lines at a few dozen alphas; one  */
/* path per alpha step keeps that to a dozen strokes.                  */
/* ------------------------------------------------------------------ */

const STEPS = 12;

class Lines {
  private readonly data: Float32Array[] = [];
  private readonly count = new Int32Array(STEPS);

  constructor(private readonly cap: number) {
    for (let i = 0; i < STEPS; i++) this.data.push(new Float32Array(cap * 4));
  }

  reset() {
    this.count.fill(0);
  }

  add(alpha: number, x1: number, y1: number, x2: number, y2: number) {
    if (alpha <= 0.004) return;
    const s = Math.min(STEPS - 1, (alpha * STEPS) | 0);
    const c = this.count[s];
    if (c >= this.cap) return;
    const d = this.data[s];
    const o = c * 4;
    d[o] = x1;
    d[o + 1] = y1;
    d[o + 2] = x2;
    d[o + 3] = y2;
    this.count[s] = c + 1;
  }

  /** Brighter steps are drawn slightly heavier: in this scene they are nearer. */
  flush(ctx: Ctx2D, rgb: string, peak: number, thin: number, thick: number) {
    for (let s = 0; s < STEPS; s++) {
      const c = this.count[s];
      if (!c) continue;
      const k = (s + 0.5) / STEPS;
      ctx.strokeStyle = `rgba(${rgb},${(k * peak).toFixed(3)})`;
      ctx.lineWidth = thin + (thick - thin) * k;
      ctx.beginPath();
      const d = this.data[s];
      for (let i = 0; i < c; i++) {
        const o = i * 4;
        ctx.moveTo(d[o], d[o + 1]);
        ctx.lineTo(d[o + 2], d[o + 3]);
      }
      ctx.stroke();
    }
  }
}

class Dots {
  private readonly data: Float32Array[] = [];
  private readonly count = new Int32Array(STEPS);

  constructor(private readonly cap: number) {
    for (let i = 0; i < STEPS; i++) this.data.push(new Float32Array(cap * 3));
  }

  reset() {
    this.count.fill(0);
  }

  add(alpha: number, x: number, y: number, r: number) {
    if (alpha <= 0.004) return;
    const s = Math.min(STEPS - 1, (alpha * STEPS) | 0);
    const c = this.count[s];
    if (c >= this.cap) return;
    const d = this.data[s];
    const o = c * 3;
    d[o] = x;
    d[o + 1] = y;
    d[o + 2] = r;
    this.count[s] = c + 1;
  }

  flush(ctx: Ctx2D, rgb: string, peak: number) {
    for (let s = 0; s < STEPS; s++) {
      const c = this.count[s];
      if (!c) continue;
      ctx.fillStyle = `rgba(${rgb},${(((s + 0.5) / STEPS) * peak).toFixed(3)})`;
      ctx.beginPath();
      const d = this.data[s];
      for (let i = 0; i < c; i++) {
        const o = i * 3;
        ctx.moveTo(d[o] + d[o + 2], d[o + 1]);
        ctx.arc(d[o], d[o + 1], d[o + 2], 0, TAU);
      }
      ctx.fill();
    }
  }
}

function makeSurface(w: number, h: number): Surface {
  if (typeof OffscreenCanvas !== "undefined") return new OffscreenCanvas(w, h);
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}

function context(surface: Surface): Ctx2D | null {
  return (surface as OffscreenCanvas).getContext("2d") as Ctx2D | null;
}

/** A soft round light, drawn once and stamped wherever light is needed. */
function glow(rgb: string, stops: [number, number][]): Surface {
  const size = 128;
  const s = makeSurface(size, size);
  const g = context(s);
  if (!g) return s;
  const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  for (const [at, a] of stops) grad.addColorStop(at, `rgba(${rgb},${a})`);
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  return s;
}

/* ------------------------------------------------------------------ */
/* Scene state                                                         */
/* ------------------------------------------------------------------ */

interface Solid {
  mesh: Mesh;
  /** Camera-relative x as a fraction of the half-width at its depth. */
  side: number;
  y: number;
  z: number;
  size: number;
  /** Tumble: an axis and a rate. */
  ax: number;
  ay: number;
  az: number;
  rate: number;
  phase: number;
  glint: number;
}

interface Pool {
  side: number;
  y: number;
  z: number;
  radius: number;
  alpha: number;
}

interface Packet {
  alive: boolean;
  a: number;
  b: number;
  s: number;
  speed: number;
  hops: number;
}

interface Pulse {
  alive: boolean;
  hub: number;
  age: number;
}

export class TechField {
  private readonly ctx: Ctx2D;
  private readonly surface: Surface;
  private readonly fine: boolean;

  // View
  private w = 1;
  private h = 1;
  private dpr = 1;
  private f = 1;
  private tanX = 1;
  private tanY = 1;
  private narrow = false;

  // Inputs, eased toward their targets
  private scrollTarget = 0;
  private scroll = 0;
  private pointerX = 0;
  private pointerY = 0;
  private aimX = 0;
  private aimY = 0;
  private t = 0;

  // Camera, per frame
  private kY = 0;
  private camX = 0;
  private camY = 0;
  private camZ = 0;
  private cyaw = 1;
  private syaw = 0;
  private cpit = 1;
  private spit = 0;

  // Volume the network wraps inside, camera-relative
  private bx = 1;
  private by = 1;
  private bz = 1;

  // Nodes
  private n = 0;
  private anchor = new Float32Array(0);
  private wobble = new Float32Array(0);
  private hub = new Uint8Array(0);
  private shade = new Float32Array(0);
  private flash = new Float32Array(0);
  private cam = new Float32Array(0);
  private scr = new Float32Array(0);
  private fade = new Float32Array(0);
  private live = new Uint8Array(0);
  private hubs: number[] = [];

  // Links, rebuilt every frame
  private linkA = new Uint16Array(MAX_LINKS);
  private linkB = new Uint16Array(MAX_LINKS);
  private linkW = new Float32Array(MAX_LINKS);
  private links = 0;
  private adj = new Int16Array(0);
  private adjN = new Uint8Array(0);
  private heat = new Map<number, number>();

  private readonly packets: Packet[] = [];
  private readonly pulses: Pulse[] = [];
  private spawnClock = 0;
  private random = rng(7);

  private readonly solids: Solid[] = [];
  private readonly pools: Pool[] = [];
  private solidSpan = 1;

  // Batches
  private readonly linkLines = new Lines(MAX_LINKS);
  private readonly hotLines = new Lines(256);
  private readonly solidLines = new Lines(1400);
  private readonly glintLines = new Lines(600);
  private readonly hubLines = new Lines(400);
  private readonly nodeDots = new Dots(600);
  private readonly accentDots = new Dots(300);

  // Sprites
  private readonly packetGlow: Surface;
  private readonly hubGlow: Surface;
  private readonly poolGlow: Surface;
  private readonly poolLayer: Surface;
  private readonly poolCtx: Ctx2D | null;

  private readonly tmp = new Float32Array(3);
  private readonly verts = new Float32Array(1024 * 3);
  private readonly vproj = new Float32Array(1024 * 3);

  constructor(surface: Surface, ctx: Ctx2D, fine: boolean) {
    this.surface = surface;
    this.ctx = ctx;
    this.fine = fine;
    this.packetGlow = glow(ACCENT_HOT, [
      [0, 0.95],
      [0.12, 0.55],
      [0.35, 0.14],
      [1, 0],
    ]);
    this.hubGlow = glow(ACCENT, [
      [0, 0.5],
      [0.3, 0.16],
      [1, 0],
    ]);
    this.poolGlow = glow(ACCENT, [
      [0, 1],
      [0.35, 0.45],
      [0.7, 0.1],
      [1, 0],
    ]);
    this.poolLayer = makeSurface(1, 1);
    this.poolCtx = context(this.poolLayer);
    for (let i = 0; i < MAX_PACKETS; i++) {
      this.packets.push({ alive: false, a: 0, b: 0, s: 0, speed: 1, hops: 0 });
    }
    for (let i = 0; i < MAX_PULSES; i++) this.pulses.push({ alive: false, hub: 0, age: 0 });
    this.buildSolids();
  }

  /* -------------------------------------------------------------- */
  /* Inputs                                                          */
  /* -------------------------------------------------------------- */

  resize(view: FieldView) {
    const w = Math.max(1, view.width);
    const h = Math.max(1, view.height);
    const changedShape = Math.abs(w / h - this.w / this.h) > 0.02 || this.n === 0;
    this.w = w;
    this.h = h;
    this.dpr = view.dpr;
    // Assigning a size clears the bitmap even when it is the same size, so only when it is not.
    const bw = Math.max(1, Math.round(w * view.dpr));
    const bh = Math.max(1, Math.round(h * view.dpr));
    if (this.surface.width !== bw) this.surface.width = bw;
    if (this.surface.height !== bh) this.surface.height = bh;
    const pw = Math.max(1, Math.ceil(w * POOL_SCALE));
    const ph = Math.max(1, Math.ceil(h * POOL_SCALE));
    if (this.poolLayer.width !== pw) this.poolLayer.width = pw;
    if (this.poolLayer.height !== ph) this.poolLayer.height = ph;
    this.narrow = w < 768;

    this.tanY = Math.tan(FOV / 2);
    this.tanX = this.tanY * (w / h);
    this.f = h / 2 / this.tanY;
    this.kY = (SCROLL_REF_DEPTH * SCROLL_PARALLAX) / this.f;

    if (changedShape) this.seed();
  }

  setScroll(y: number, snap = false) {
    this.scrollTarget = y;
    if (snap) this.scroll = y;
  }

  setPointer(x: number, y: number, active: boolean) {
    if (!this.fine) return;
    this.aimX = active ? clamp(x, -1, 1) : 0;
    this.aimY = active ? clamp(y, -1, 1) : 0;
  }

  /** Bring every eased value to its target, for a still frame. */
  settle() {
    this.scroll = this.scrollTarget;
    this.pointerX = this.aimX;
    this.pointerY = this.aimY;
  }

  /* -------------------------------------------------------------- */
  /* Construction                                                    */
  /* -------------------------------------------------------------- */

  private seed() {
    const random = rng(20260412);
    // How far the frustum can swing: the drift always, the pointer orbit on a fine pointer.
    const swing = Math.tan((this.fine ? 9 : 3.5) * DEG);
    this.bx = 2 * SLAB_FAR * (this.tanX + swing) + 2.4;
    this.by = 2 * SLAB_FAR * (this.tanY + swing) + 2.4;
    this.bz = SLAB_FAR - SLAB_NEAR;
    // A narrow screen sees less of the volume, so it is filled a little more densely
    // to keep the same number of systems per square of screen.
    const density = this.narrow ? 0.3 : 0.24;
    const n = clamp(Math.round(this.bx * this.by * this.bz * density), 140, 640);
    this.n = n;
    this.anchor = new Float32Array(n * 3);
    this.wobble = new Float32Array(n * 7);
    this.hub = new Uint8Array(n);
    this.shade = new Float32Array(n);
    this.flash = new Float32Array(n);
    this.cam = new Float32Array(n * 3);
    this.scr = new Float32Array(n * 3);
    this.fade = new Float32Array(n);
    this.live = new Uint8Array(n);
    this.adj = new Int16Array(n * ADJ);
    this.adjN = new Uint8Array(n);
    this.hubs = [];

    for (let i = 0; i < n; i++) {
      this.anchor[i * 3] = (random() - 0.5) * this.bx;
      this.anchor[i * 3 + 1] = (random() - 0.5) * this.by;
      this.anchor[i * 3 + 2] = SLAB_NEAR + random() * this.bz;
      const o = i * 7;
      this.wobble[o] = 0.12 + random() * 0.3; // amplitude
      this.wobble[o + 1] = 0.05 + random() * 0.13; // frequencies
      this.wobble[o + 2] = 0.05 + random() * 0.13;
      this.wobble[o + 3] = 0.05 + random() * 0.13;
      this.wobble[o + 4] = random() * TAU; // phases
      this.wobble[o + 5] = random() * TAU;
      this.wobble[o + 6] = random() * TAU;
      this.shade[i] = 0.55 + random() * 0.45;
    }

    // One hub per so much volume: integration hubs are rare, which is what makes them hubs.
    const hubCount = clamp(Math.round((this.bx * this.by * this.bz) / 260), 4, 12);
    for (let k = 0; k < hubCount; k++) {
      const i = Math.floor((k + random() * 0.8) * (n / hubCount));
      this.hub[i] = 1;
      this.shade[i] = 1;
      this.hubs.push(i);
    }

    this.heat.clear();
    for (const p of this.packets) p.alive = false;
    for (const p of this.pulses) p.alive = false;
  }

  private buildSolids() {
    const shapes = [icosahedron(), hexPrism(), cylinder(), nestedCube(), dial()];
    // Alternating margins, staggered down the page, each a little different in depth,
    // size and spin. Seven placements through five shapes so the order never reads
    // as a loop.
    const plan: [number, number, number, number][] = [
      // shape, side, depth, size
      [0, -1, 5.0, 1.0],
      [1, 1, 5.9, 1.0],
      [2, -1, 6.4, 0.95],
      [3, 1, 5.3, 0.9],
      [4, -1, 6.1, 1.05],
      [0, 1, 7.0, 0.85],
      [1, -1, 5.6, 0.85],
    ];
    const random = rng(99);
    plan.forEach(([shape, side, z, size], k) => {
      const axis = [random() - 0.5, random() - 0.5, random() - 0.5];
      const len = Math.hypot(axis[0], axis[1], axis[2]) || 1;
      this.solids.push({
        mesh: shapes[shape],
        side,
        y: -k,
        z,
        size,
        ax: axis[0] / len,
        ay: axis[1] / len,
        az: axis[2] / len,
        rate: (0.075 + random() * 0.06) * (random() < 0.5 ? -1 : 1),
        phase: random() * TAU,
        glint: random(),
      });
    });
    this.solidSpan = plan.length;

    for (let k = 0; k < POOLS; k++) {
      this.pools.push({
        side: k % 2 ? 1 : -1,
        y: -k * POOL_STEP + 0.35,
        z: 9.5 + (k % 3) * 0.8,
        radius: 0.62 + random() * 0.22,
        alpha: 0.12 + random() * 0.05,
      });
    }
  }

  /* -------------------------------------------------------------- */
  /* Simulation                                                      */
  /* -------------------------------------------------------------- */

  /** Advance the world. Separate from drawing so a still frame can be primed. */
  step(dt: number) {
    this.t += dt;
    this.scroll = ease(this.scroll, this.scrollTarget, dt, 0.22);
    this.pointerX = ease(this.pointerX, this.aimX, dt, 0.9);
    this.pointerY = ease(this.pointerY, this.aimY, dt, 0.9);

    this.camera();
    this.place();
    this.connect();
    this.traffic(dt);

    const decay = Math.exp(-dt / 0.55);
    for (let i = 0; i < this.n; i++) this.flash[i] *= decay;
    const cool = Math.exp(-dt / 0.8);
    for (const [key, v] of this.heat) {
      const next = v * cool;
      if (next < 0.02) this.heat.delete(key);
      else this.heat.set(key, next);
    }
  }

  private camera() {
    const t = this.t;
    const descent = this.scroll * this.kY;
    // Drift: never still, never fast. Periods of two to five minutes.
    this.camX = 0.42 * Math.sin(t * 0.021) + 0.18 * Math.sin(t * 0.047 + 2);
    this.camY = -descent + 0.3 * Math.sin(t * 0.027 + 1);
    this.camZ = descent * DOLLY + t * 0.045;

    const yaw = (this.pointerX * 5.5 + 2.4 * Math.sin(t * 0.043)) * DEG;
    const pitch = (this.pointerY * 3.4 + 1.5 * Math.sin(t * 0.031 + 1.3)) * DEG;
    this.cyaw = Math.cos(yaw);
    this.syaw = Math.sin(yaw);
    this.cpit = Math.cos(pitch);
    this.spit = Math.sin(pitch);
  }

  /** Camera-relative point to camera space: orbit about the pivot. */
  private orbit(x: number, y: number, z: number, out: Float32Array, o: number) {
    const qz = z - PIVOT;
    const y1 = y * this.cpit - qz * this.spit;
    const z1 = y * this.spit + qz * this.cpit;
    out[o] = x * this.cyaw + z1 * this.syaw;
    out[o + 1] = y1;
    out[o + 2] = -x * this.syaw + z1 * this.cyaw + PIVOT;
  }

  /** Fog for the solids and the light: everything dims with distance. */
  private depthFade(z: number) {
    return smooth(NEAR, NEAR + 1.6, z) * (1 - smooth(FAR * 0.45, FAR, z));
  }

  /** The network's focus: in at the far side of the slab, out at the near side. */
  private slabFade(z: number) {
    return smooth(SLAB_NEAR, SLAB_NEAR + 1.5, z) * (1 - smooth(SLAB_FAR - 3.2, SLAB_FAR, z));
  }

  private place() {
    const { n, anchor, wobble, cam, scr, fade, live, tmp } = this;
    const t = this.t;
    const hx = this.bx / 2;
    const hy = this.by / 2;
    const cx = this.w / 2;
    const cy = this.h / 2;
    const margin = 80;

    for (let i = 0; i < n; i++) {
      const o = i * 3;
      const wo = i * 7;
      const amp = wobble[wo];
      const x = wrap(anchor[o] - this.camX, this.bx) + amp * Math.sin(t * wobble[wo + 1] + wobble[wo + 4]);
      const y = wrap(anchor[o + 1] - this.camY, this.by) + amp * Math.sin(t * wobble[wo + 2] + wobble[wo + 5]);
      const zr = anchor[o + 2] - this.camZ - SLAB_NEAR;
      // The slab coordinate, before any wobble, decides the fade, so a node is
      // always invisible at the moment it wraps.
      const slab = SLAB_NEAR + (zr - this.bz * Math.floor(zr / this.bz));
      const z = slab + amp * 0.6 * Math.sin(t * wobble[wo + 3] + wobble[wo + 6]);

      // Close to a wrap edge a node fades, so nothing it is linked to snaps.
      const edge = (1 - smooth(hx - 1.8, hx - 0.2, Math.abs(x))) * (1 - smooth(hy - 1.8, hy - 0.2, Math.abs(y)));

      this.orbit(x, y, z, tmp, 0);
      cam[o] = tmp[0];
      cam[o + 1] = tmp[1];
      cam[o + 2] = tmp[2];

      const zc = tmp[2];
      const a = zc > NEAR ? this.slabFade(slab) * edge : 0;
      fade[i] = a;
      if (a <= 0.002) {
        live[i] = 0;
        continue;
      }
      const k = this.f / zc;
      const sx = cx + tmp[0] * k;
      const sy = cy - tmp[1] * k;
      scr[o] = sx;
      scr[o + 1] = sy;
      scr[o + 2] = k;
      // "Live" means worth linking: on screen, or close enough that a link to it can be.
      const reach = margin + LINK * k;
      live[i] = sx > -reach && sx < this.w + reach && sy > -reach && sy < this.h + reach ? 1 : 0;
    }
  }

  private connect() {
    const { n, cam, fade, live, hub } = this;
    this.adjN.fill(0);
    let count = 0;
    for (let i = 0; i < n && count < MAX_LINKS; i++) {
      if (!live[i]) continue;
      const oi = i * 3;
      const xi = cam[oi];
      const yi = cam[oi + 1];
      const zi = cam[oi + 2];
      for (let j = i + 1; j < n; j++) {
        if (!live[j]) continue;
        const reach = hub[i] || hub[j] ? HUB_LINK : LINK;
        const oj = j * 3;
        const dx = cam[oj] - xi;
        if (dx > reach || dx < -reach) continue;
        const dy = cam[oj + 1] - yi;
        if (dy > reach || dy < -reach) continue;
        const dz = cam[oj + 2] - zi;
        const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 > reach * reach) continue;
        const d = Math.sqrt(d2);
        const strength = (1 - smooth(reach * 0.55, reach, d)) * Math.min(fade[i], fade[j]);
        if (strength < 0.01) continue;
        this.linkA[count] = i;
        this.linkB[count] = j;
        this.linkW[count] = strength;
        if (strength > 0.12) {
          if (this.adjN[i] < ADJ) this.adj[i * ADJ + this.adjN[i]++] = j;
          if (this.adjN[j] < ADJ) this.adj[j * ADJ + this.adjN[j]++] = i;
        }
        if (++count >= MAX_LINKS) break;
      }
    }
    this.links = count;
  }

  private strengthOf(a: number, b: number) {
    const { cam, fade, hub } = this;
    const reach = hub[a] || hub[b] ? HUB_LINK : LINK;
    const oa = a * 3;
    const ob = b * 3;
    const d = Math.hypot(cam[ob] - cam[oa], cam[ob + 1] - cam[oa + 1], cam[ob + 2] - cam[oa + 2]);
    return (1 - smooth(reach * 0.55, reach, d)) * Math.min(fade[a], fade[b]);
  }

  private traffic(dt: number) {
    // Spawn: a steady few per second, favouring links that touch a hub, because
    // that is where an integration estate's traffic actually goes.
    this.spawnClock += dt * (this.narrow ? 3.2 : 4.6);
    while (this.spawnClock >= 1) {
      this.spawnClock -= 1;
      this.launch();
    }

    for (const p of this.packets) {
      if (!p.alive) continue;
      const w = this.strengthOf(p.a, p.b);
      if (w < 0.05) {
        p.alive = false;
        continue;
      }
      p.s += dt * p.speed;
      const key = p.a < p.b ? p.a * 65536 + p.b : p.b * 65536 + p.a;
      this.heat.set(key, Math.max(this.heat.get(key) ?? 0, Math.min(1, p.s * 1.4)));
      if (p.s < 1) continue;

      // Arrival.
      const at = p.b;
      if (this.hub[at]) this.pulse(at);
      else this.flash[at] = 1;

      // Carried on, sometimes: data rarely stops at the first system it reaches.
      const onward = this.hub[at] ? 0.75 : 0.55;
      if (p.hops < 5 && this.random() < onward) {
        const next = this.pick(at, p.a);
        if (next >= 0) {
          p.a = at;
          p.b = next;
          p.s = 0;
          p.hops++;
          p.speed = this.speedFor(p.a, p.b);
          continue;
        }
      }
      p.alive = false;
    }

    for (const q of this.pulses) {
      if (!q.alive) continue;
      q.age += dt / 1.5;
      if (q.age >= 1) q.alive = false;
    }
  }

  private speedFor(a: number, b: number) {
    const { cam } = this;
    const d = Math.hypot(cam[b * 3] - cam[a * 3], cam[b * 3 + 1] - cam[a * 3 + 1], cam[b * 3 + 2] - cam[a * 3 + 2]);
    // Roughly constant speed in the world, so a long link takes longer.
    return clamp(1.7 / Math.max(0.4, d), 0.45, 2.4);
  }

  private pick(from: number, avoid: number) {
    const count = this.adjN[from];
    if (!count) return -1;
    let best = -1;
    let bestScore = -1;
    for (let k = 0; k < count; k++) {
      const j = this.adj[from * ADJ + k];
      if (j === avoid) continue;
      const score = this.random() * (this.hub[j] ? 2.2 : 1);
      if (score > bestScore) {
        bestScore = score;
        best = j;
      }
    }
    return best;
  }

  private launch() {
    const slot = this.packets.find((p) => !p.alive);
    if (!slot || this.links === 0) return;
    // A few tries for a link that is visible and, preferably, touches a hub.
    let chosen = -1;
    for (let tries = 0; tries < 8; tries++) {
      const k = Math.floor(this.random() * this.links);
      if (this.linkW[k] < 0.3) continue;
      const touchesHub = this.hub[this.linkA[k]] || this.hub[this.linkB[k]];
      if (touchesHub || tries > 3) {
        chosen = k;
        break;
      }
      if (chosen < 0) chosen = k;
    }
    if (chosen < 0) return;
    const forward = this.random() < 0.5;
    slot.alive = true;
    slot.a = forward ? this.linkA[chosen] : this.linkB[chosen];
    slot.b = forward ? this.linkB[chosen] : this.linkA[chosen];
    // Into a hub more often than out of one.
    if (this.hub[slot.a] && !this.hub[slot.b] && this.random() < 0.6) {
      const swap = slot.a;
      slot.a = slot.b;
      slot.b = swap;
    }
    slot.s = 0;
    slot.hops = 0;
    slot.speed = this.speedFor(slot.a, slot.b);
  }

  private pulse(hub: number) {
    const slot = this.pulses.find((p) => !p.alive);
    if (!slot) return;
    slot.alive = true;
    slot.hub = hub;
    slot.age = 0;
  }

  /* -------------------------------------------------------------- */
  /* Drawing                                                         */
  /* -------------------------------------------------------------- */

  draw() {
    const { ctx } = this;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, this.w, this.h);
    ctx.lineCap = "round";

    this.drawPools();
    this.drawLinks();
    this.drawSolids();
    this.drawNodes();
    this.drawHubs();
    this.drawPackets();
  }

  private project(x: number, y: number, z: number, out: Float32Array, o: number) {
    this.orbit(x, y, z, this.tmp, 0);
    const zc = Math.max(0.2, this.tmp[2]);
    const k = this.f / zc;
    out[o] = this.w / 2 + this.tmp[0] * k;
    out[o + 1] = this.h / 2 - this.tmp[1] * k;
    out[o + 2] = zc;
  }

  private drawPools() {
    const { ctx, poolCtx: g, poolLayer: layer } = this;
    if (!g) return;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = "source-over";
    g.globalAlpha = 1;
    g.clearRect(0, 0, layer.width, layer.height);
    g.setTransform(POOL_SCALE, 0, 0, POOL_SCALE, 0, 0);
    g.globalCompositeOperation = "lighter";
    for (const p of this.pools) {
      const unit = this.tanY * p.z;
      const y = wrap(p.y * unit - this.camY, POOLS * POOL_STEP * unit);
      // On a phone the text runs edge to edge, so the light sits out at the
      // edges, smaller and fainter, rather than washing across the column.
      const x = p.side * this.tanX * p.z * (this.narrow ? 0.96 : 0.88) - this.camX;
      this.project(x, y, p.z, this.tmp, 0);
      const r = p.radius * this.h * (this.narrow ? 0.8 : 1);
      g.globalAlpha = p.alpha * (this.narrow ? 0.6 : 1);
      g.drawImage(this.poolGlow, this.tmp[0] - r, this.tmp[1] - r, r * 2, r * 2);
    }
    // First onto a cleared frame, so a plain copy, scaled up with smoothing.
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(layer, 0, 0, layer.width / POOL_SCALE, layer.height / POOL_SCALE);
  }

  private drawLinks() {
    const { ctx, scr, linkA, linkB, linkW } = this;
    this.linkLines.reset();
    this.hotLines.reset();
    for (let k = 0; k < this.links; k++) {
      const a = linkA[k];
      const b = linkB[k];
      const oa = a * 3;
      const ob = b * 3;
      const w = linkW[k];
      this.linkLines.add(w, scr[oa], scr[oa + 1], scr[ob], scr[ob + 1]);
      const heat = this.heat.get(a * 65536 + b);
      if (heat) this.hotLines.add(w * heat, scr[oa], scr[oa + 1], scr[ob], scr[ob + 1]);
    }
    this.linkLines.flush(ctx, INK, 0.46, 0.5, 1.2);
    ctx.globalCompositeOperation = "lighter";
    this.hotLines.flush(ctx, ACCENT, 0.75, 0.8, 1.6);
    ctx.globalCompositeOperation = "source-over";
  }

  private drawNodes() {
    const { ctx, scr, fade, flash, shade, hub } = this;
    this.nodeDots.reset();
    this.accentDots.reset();
    ctx.globalCompositeOperation = "lighter";
    for (let i = 0; i < this.n; i++) {
      if (!this.live[i] || hub[i]) continue;
      const o = i * 3;
      const x = scr[o];
      const y = scr[o + 1];
      if (x < -10 || x > this.w + 10 || y < -10 || y > this.h + 10) continue;
      const k = scr[o + 2];
      const a = fade[i] * shade[i];
      const r = clamp(k * 0.0088, 0.6, 2.4);
      this.nodeDots.add(a * 0.95, x, y, r);
      if (shade[i] > 0.88) {
        const g = r * 7;
        ctx.globalAlpha = a * 0.22;
        ctx.drawImage(this.packetGlow, x - g, y - g, g * 2, g * 2);
      }
      const fl = flash[i];
      if (fl > 0.03) {
        this.accentDots.add(fl * fade[i], x, y, r * 1.6);
        const g = r * 14 * (0.6 + fl * 0.6);
        ctx.globalAlpha = fl * fade[i] * 0.8;
        ctx.drawImage(this.packetGlow, x - g, y - g, g * 2, g * 2);
      }
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
    this.nodeDots.flush(ctx, INK, 0.95);
    ctx.globalCompositeOperation = "lighter";
    this.accentDots.flush(ctx, CORE, 1);
    ctx.globalCompositeOperation = "source-over";
  }

  private drawHubs() {
    const { ctx, cam, fade } = this;
    const t = this.t;
    this.hubLines.reset();
    this.accentDots.reset();
    ctx.globalCompositeOperation = "lighter";

    for (let h = 0; h < this.hubs.length; h++) {
      const i = this.hubs[h];
      if (!this.live[i]) continue;
      const a = fade[i];
      if (a < 0.02) continue;
      const o = i * 3;
      const cx = cam[o];
      const cy = cam[o + 1];
      const cz = cam[o + 2];
      if (cz < NEAR) continue;
      const size = 0.3;
      // A slow wobble, so the hexagon is seen as a plate in space and not a sticker.
      const ry = 0.55 * Math.sin(t * 0.21 + h * 1.7);
      const rx = 0.35 * Math.sin(t * 0.17 + h * 2.3);
      const cyr = Math.cos(ry);
      const syr = Math.sin(ry);
      const cxr = Math.cos(rx);
      const sxr = Math.sin(rx);
      const k = this.f;
      const P = this.vproj;
      for (let v = 0; v < 12; v++) {
        const r = v < 6 ? size : size * 0.6;
        const ang = Math.PI / 2 + ((v % 6) * TAU) / 6;
        const lx = Math.cos(ang) * r;
        const ly = Math.sin(ang) * r;
        // rotate about x, then y
        const y1 = ly * cxr;
        const z1 = ly * sxr;
        const x2 = lx * cyr + z1 * syr;
        const z2 = -lx * syr + z1 * cyr;
        const z = Math.max(0.2, cz + z2);
        P[v * 3] = this.w / 2 + ((cx + x2) * k) / z;
        P[v * 3 + 1] = this.h / 2 - ((cy + y1) * k) / z;
      }
      const sx = this.w / 2 + (cx * k) / cz;
      const sy = this.h / 2 - (cy * k) / cz;
      const pr = (size * k) / cz;

      ctx.globalAlpha = a * 0.55;
      const g = pr * 4.2;
      ctx.drawImage(this.hubGlow, sx - g, sy - g, g * 2, g * 2);

      for (let v = 0; v < 6; v++) {
        const u = (v + 1) % 6;
        this.hubLines.add(a, P[v * 3], P[v * 3 + 1], P[u * 3], P[u * 3 + 1]);
        this.hubLines.add(a * 0.7, P[(v + 6) * 3], P[(v + 6) * 3 + 1], P[(u + 6) * 3], P[(u + 6) * 3 + 1]);
        this.hubLines.add(a * 0.55, P[v * 3], P[v * 3 + 1], P[(v + 6) * 3], P[(v + 6) * 3 + 1]);
      }
      this.accentDots.add(a, sx, sy, clamp(pr * 0.16, 1, 2.6));
    }

    // Arrival rings: the hexagon again, opening out and fading.
    for (const q of this.pulses) {
      if (!q.alive || !this.live[q.hub]) continue;
      const o = q.hub * 3;
      const cz = cam[o + 2];
      if (cz < NEAR) continue;
      const sx = this.w / 2 + (cam[o] * this.f) / cz;
      const sy = this.h / 2 - (cam[o + 1] * this.f) / cz;
      const r = ((0.3 * this.f) / cz) * (1 + q.age * 2.4);
      const a = (1 - q.age) * (1 - q.age) * fade[q.hub];
      for (let v = 0; v < 6; v++) {
        const a0 = Math.PI / 2 + (v * TAU) / 6;
        const a1 = Math.PI / 2 + ((v + 1) * TAU) / 6;
        this.hubLines.add(a * 0.8, sx + Math.cos(a0) * r, sy - Math.sin(a0) * r, sx + Math.cos(a1) * r, sy - Math.sin(a1) * r);
      }
    }

    ctx.globalAlpha = 1;
    this.hubLines.flush(ctx, ACCENT, 0.95, 0.8, 1.5);
    this.accentDots.flush(ctx, CORE, 1);
    ctx.globalCompositeOperation = "source-over";
  }

  private drawPackets() {
    const { ctx, cam, fade } = this;
    const P = this.vproj;
    ctx.globalCompositeOperation = "lighter";
    for (const p of this.packets) {
      if (!p.alive) continue;
      const oa = p.a * 3;
      const ob = p.b * 3;
      const a = Math.min(fade[p.a], fade[p.b]) * smooth(0, 0.12, p.s) * (1 - smooth(0.9, 1, p.s) * 0.4);
      if (a < 0.02) continue;
      // Head and tail, interpolated in space so they keep perspective.
      for (let k = 0; k < 4; k++) {
        const s = Math.max(0, p.s - k * 0.075);
        const x = cam[oa] + (cam[ob] - cam[oa]) * s;
        const y = cam[oa + 1] + (cam[ob + 1] - cam[oa + 1]) * s;
        const z = Math.max(NEAR, cam[oa + 2] + (cam[ob + 2] - cam[oa + 2]) * s);
        P[k * 3] = this.w / 2 + (x * this.f) / z;
        P[k * 3 + 1] = this.h / 2 - (y * this.f) / z;
        P[k * 3 + 2] = this.f / z;
      }
      const scale = P[2];
      ctx.lineWidth = clamp(scale * 0.009, 0.9, 2.2);
      // The tail thins out behind the head: three segments, each fainter.
      for (let k = 0; k < 3; k++) {
        ctx.strokeStyle = `rgba(${ACCENT_HOT},${(a * (0.7 - k * 0.22)).toFixed(3)})`;
        ctx.beginPath();
        ctx.moveTo(P[k * 3], P[k * 3 + 1]);
        ctx.lineTo(P[(k + 1) * 3], P[(k + 1) * 3 + 1]);
        ctx.stroke();
      }

      const g = clamp(scale * 0.095, 8, 28);
      ctx.globalAlpha = a;
      ctx.drawImage(this.packetGlow, P[0] - g, P[1] - g, g * 2, g * 2);
      ctx.globalAlpha = 1;
    }
    ctx.globalCompositeOperation = "source-over";
  }

  private drawSolids() {
    const { ctx } = this;
    const V = this.verts;
    const P = this.vproj;
    const t = this.t;
    this.solidLines.reset();
    this.glintLines.reset();
    this.accentDots.reset();

    // One placement per so much descent: a figure every viewport or so.
    const spacing = SCROLL_REF_DEPTH * SCROLL_PARALLAX * 2 * this.tanY * 1.02;
    const span = spacing * this.solidSpan;

    for (const s of this.solids) {
      const z = s.z;
      // Size against the screen: a fraction of whichever half-extent is smaller.
      const half = Math.min(this.tanX, this.tanY) * z;
      const size = s.size * half * (this.narrow ? 0.62 : 0.4);
      const y = wrap(s.y * spacing + 0.9 - this.camY, span);
      if (Math.abs(y) - size > this.tanY * z * 1.25) continue;
      const x = s.side * (this.tanX * z * (this.narrow ? 0.86 : 0.8)) - this.camX * 0.5;

      // Tumble: Rodrigues rotation about the solid's own axis, plus a slow precession.
      const angle = t * s.rate + s.phase;
      const c = Math.cos(angle);
      const sn = Math.sin(angle);
      const { ax, ay, az } = s;
      const m00 = c + ax * ax * (1 - c);
      const m01 = ax * ay * (1 - c) - az * sn;
      const m02 = ax * az * (1 - c) + ay * sn;
      const m10 = ay * ax * (1 - c) + az * sn;
      const m11 = c + ay * ay * (1 - c);
      const m12 = ay * az * (1 - c) - ax * sn;
      const m20 = az * ax * (1 - c) - ay * sn;
      const m21 = az * ay * (1 - c) + ax * sn;
      const m22 = c + az * az * (1 - c);
      const pre = t * 0.05 + s.phase;
      const pc = Math.cos(pre);
      const ps = Math.sin(pre);

      const verts = s.mesh.v;
      const count = verts.length / 3;
      for (let v = 0; v < count; v++) {
        const lx = verts[v * 3];
        const ly = verts[v * 3 + 1];
        const lz = verts[v * 3 + 2];
        let rx = m00 * lx + m01 * ly + m02 * lz;
        const ry = m10 * lx + m11 * ly + m12 * lz;
        let rz = m20 * lx + m21 * ly + m22 * lz;
        const px = rx * pc + rz * ps;
        rz = -rx * ps + rz * pc;
        rx = px;
        V[v * 3] = ly; // local height, for the glint sweep
        this.project(x + rx * size, y + ry * size, z + rz * size, P, v * 3);
        V[v * 3 + 1] = rz; // depth within the solid: front is negative
      }

      const fog = this.depthFade(z) * 0.95;
      // The glint: a band of light sweeping the solid along its own height every few seconds.
      const sweep = ((t * 0.11 + s.glint) % 1) * 3.4 - 1.7;
      const edges = s.mesh.e;
      for (let e = 0; e < edges.length; e += 2) {
        const i = edges[e];
        const j = edges[e + 1];
        const front = clamp(0.5 - (V[i * 3 + 1] + V[j * 3 + 1]) * 0.5, 0, 1);
        const a = fog * (0.22 + 0.78 * front);
        this.solidLines.add(a * 0.78, P[i * 3], P[i * 3 + 1], P[j * 3], P[j * 3 + 1]);
        const h = (V[i * 3] + V[j * 3]) * 0.5;
        const g = Math.exp(-((h - sweep) * (h - sweep)) / 0.045);
        if (g > 0.04) this.glintLines.add(g * a, P[i * 3], P[i * 3 + 1], P[j * 3], P[j * 3 + 1]);
      }
      const dots = s.mesh.dots;
      for (let d = 0; d < dots.length; d++) {
        const v = dots[d];
        const front = clamp(0.5 - V[v * 3 + 1], 0, 1);
        const h = V[v * 3];
        const g = Math.exp(-((h - sweep) * (h - sweep)) / 0.045);
        this.accentDots.add(fog * (0.25 + 0.6 * front + 0.6 * g), P[v * 3], P[v * 3 + 1], clamp(P[v * 3 + 2] > 0 ? 9 / P[v * 3 + 2] : 1, 0.9, 2.2));
      }
    }

    this.solidLines.flush(ctx, INK, 0.7, 0.6, 1.3);
    ctx.globalCompositeOperation = "lighter";
    this.glintLines.flush(ctx, ACCENT_HOT, 0.9, 0.9, 1.6);
    this.accentDots.flush(ctx, ACCENT_HOT, 0.85);
    ctx.globalCompositeOperation = "source-over";
  }
}

/* ------------------------------------------------------------------ */
/* The loop, and the host that both the worker and the fallback run.   */
/* ------------------------------------------------------------------ */

type Frame = (now: number) => void;

interface Scheduler {
  request(cb: Frame): number;
  cancel(id: number): void;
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
 * frame, drawn from a world that has been running for a few seconds so it
 * shows data in flight, and drawn again only when the size changes.
 */
export function createFieldHost(notify: (event: FieldEvent) => void) {
  let field: TechField | null = null;
  let live = false;
  let visible = true;
  let frame = 0;
  let last = 0;
  let announced = false;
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
    // Sixty is plenty for things this slow; a 120Hz screen gets every other frame.
    if (elapsed < 15) {
      frame = clock.request(tick);
      return;
    }
    last = now;
    field.step(Math.min(0.05, elapsed / 1000));
    field.draw();
    announce();
    frame = clock.request(tick);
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

  const still = () => {
    if (!field) return;
    field.settle();
    field.draw();
    announce();
  };

  return (msg: FieldMessage) => {
    switch (msg.type) {
      case "init": {
        const ctx = context(msg.canvas);
        if (!ctx) {
          notify({ type: "fail" });
          return;
        }
        field = new TechField(msg.canvas, ctx, msg.fine);
        field.resize(msg.view);
        field.setScroll(msg.scroll, true);
        live = msg.live;
        // Prime: let the world run for a while before anyone sees it, so the
        // first frame already has data in flight and hubs mid-pulse.
        for (let i = 0; i < 150; i++) field.step(1 / 30);
        field.settle();
        run();
        break;
      }
      case "resize":
        if (!field) return;
        field.resize(msg.view);
        if (!live) still();
        else if (visible) {
          field.draw();
        }
        break;
      case "scroll":
        field?.setScroll(msg.y);
        break;
      case "pointer":
        field?.setPointer(msg.x, msg.y, msg.active);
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
