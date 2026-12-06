/**
 * La red: what the work actually looks like on a whiteboard.
 *
 * Boxes and arrows, drawn by hand, in marker. Every engagement this company
 * takes starts with somebody standing at a board drawing the systems as
 * shapes and the things that pass between them as lines, and arguing about
 * which lines are real. That drawing is the deliverable before any of the
 * code is.
 *
 * So: nodes down the length of the page, each joined to one or two in the
 * band below it, an arrow on every join that runs, and something travelling
 * along it. A solid route is one that runs today. A dashed one is a route
 * somebody has drawn and not built, which on a real board is most of them,
 * and the dashes creep along it because nothing on a board stays still for
 * long once people are arguing over it.
 *
 * It is drawn in marker, not in CAD: the routes wander off the straight line
 * between two nodes, because a hand cannot draw a straight line a foot long
 * and has never needed to.
 *
 * And it is signed. Every board anybody actually used has the name of the
 * shop in the corner of it, written by hand with the same pen as the rest,
 * not stamped on afterwards: see letters.ts.
 *
 * ---------------------------------------------------------------------------
 * HOW IT IS DRAWN, which is the half of this file that is about smoothness
 * rather than about what it looks like.
 *
 * The board is worked out once, in document space and in device pixels, and
 * kept. A frame then does no geometry: it moves the canvas under the board
 * with one translate and replays what is already there. The first cut of
 * this rebuilt every node and every route on every frame — some fifteen
 * hundred short-lived objects, sixty times a second — and that is the kind
 * of work that never shows up as one slow frame, only as a page that feels
 * sticky under a finger.
 *
 * What is left per frame is the light travelling along each route, which has
 * to move, and the strokes themselves, which have to be filled.
 */

import type { Ctx2D, Figure, Reader, Shape, Surface } from "./types";
import { TAU, clamp, context, makeSurface, rng } from "./kit";
import { DEEP, SPARK, VIVID, heroWash, hexagon, ribbon, type Pt } from "./ink";
import { letters, type Lettering } from "./letters";

/**
 * A band of nodes every this share of the screen's height.
 *
 * Not a fixed number of pixels. A board drawn at one spacing is half empty
 * on a phone held on its side, where there is only four hundred pixels of
 * height to put anything in, and crowded in a tall desktop window. What
 * should hold steady is how much board a reader has in front of them, which
 * is a share of the screen rather than a count of pixels.
 */
const PITCH = 0.52;
const PITCH_MIN = 200;
const PITCH_MAX = 470;

/** How much of the reader's scrolling the board takes. */
const DRIFT = 0.88;
/** How far past the screen a band is still worth keeping. */
const MARGIN = 700;
const WAVE_LIFE = 2.2;

/** A second board further back: its marks come this much closer together
    than the near board's bands, at this share of the reader's scrolling. */
const FAR_PITCH = 0.68;
const FAR_DRIFT = 0.46;

/** The board is signed once every this many bands. */
const SIGN_EVERY = 4;
/** The name, as it goes on the board. */
const NAME = "PRIMENEX IT";

/** The travelling light, cut once. A radial gradient built per light per
    frame was the one thing in here costing real time. */
const GLOW = 72;
/** How fast something moves along a route, in CSS pixels a second. */
const SPEED = 46;
/** How many lights trail the one in front. */
const TAIL = 5;
/** Lights on screen at once, at most: allocated once and written over. */
const LIGHTS = 160;

/** Everything in a Node but `band` and `slot` is in device pixels, with y
    measured down the document rather than down the screen. */
interface Node {
  x: number;
  y: number;
  r: number;
  /** A hub is drawn solid, with a second ring inside it. */
  hub: boolean;
  band: number;
  slot: number;
}

interface Link {
  /** The line, in device pixels, y down the document. */
  pts: Pt[];
  /** How far along the line each of its points is. */
  cum: number[];
  len: number;
  built: boolean;
  base: number;
  /** The two strokes of the arrowhead, where there is one. */
  barbs: Pt[][];
  /** A route that jumps a band is drawn finer and fainter. */
  far: boolean;
  /** Pixels a second, and where this one started. */
  speed: number;
  phase: number;
  /** The span of document the line covers, for culling. */
  top: number;
  bottom: number;
}

interface Band {
  nodes: Node[];
  links: Link[];
  top: number;
  bottom: number;
}

interface Light {
  x: number;
  y: number;
  r: number;
  a: number;
}

/** A pen that bears down in the middle of a stroke and lifts at the ends. */
const press = (u: number) => 0.62 + 0.38 * Math.sin(u * Math.PI) ** 0.45;
/** An arrowhead is drawn into the point, so it thickens as it goes. */
const barb = (u: number) => 0.4 + 0.6 * u;
/** Lettering wants an even hand: only the very ends lift. */
const nib = (u: number) => 0.74 + 0.26 * Math.sin(u * Math.PI) ** 0.3;

export function red(): Figure {
  let glow: Surface | null = null;
  let mark: Lettering = { strokes: [], width: 0 };

  /* Set the moment a shape is known; everything below is cut against them. */
  let unit = 1;
  let pitch = 440;
  let farPitch = 300;
  let narrow = false;
  let wideScreen = false;
  let boardW = 0;

  const nodesOf = new Map<number, Node[]>();
  const bandOf = new Map<number, Band>();

  const lights: Light[] = Array.from({ length: LIGHTS }, () => ({ x: 0, y: 0, r: 0, a: 0 }));

  /** The nodes of one band. Worked out from the band number alone, so the
      same two bands always join up the same way however they are reached. */
  function nodes(b: number): Node[] {
    const held = nodesOf.get(b);
    if (held) return held;

    const r = rng(b * 2_654_435_761 + 101);
    const count = 2 + (r() < 0.55 ? 1 : 0) + (r() < 0.22 ? 1 : 0);
    const out: Node[] = [];
    for (let i = 0; i < count; i++) {
      /* Spread across the width, each inside its own slice of it, so two
         nodes of a band never land on top of each other. */
      const slice = 1 / count;
      out.push({
        x: boardW * (slice * (i + 0.12 + r() * 0.76)) * unit,
        y: (b + 0.25 + r() * 0.5) * pitch * unit,
        r: (narrow ? 9 : 14) * (0.7 + r() * 0.8) * unit,
        hub: r() < 0.3,
        band: b,
        slot: i,
      });
    }
    nodesOf.set(b, out);
    return out;
  }

  /**
   * A route between two nodes: off the straight line, the way a hand draws.
   *
   * It starts and stops clear of both nodes. A line drawn to the middle of a
   * box is a line with its head inside the box, and the arrow on the end of
   * it is never seen; on a board you stop at the edge and let the gap do the
   * joining.
   */
  function route(a: Node, b: Node, bow: number): Pt[] | null {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    const u0 = Math.min(0.42, (a.r * 1.25) / len);
    const u1 = Math.max(0.58, 1 - (b.r * 1.75) / len);
    if (u1 <= u0) return null;

    const pts: Pt[] = [];
    const steps = 24;
    for (let i = 0; i <= steps; i++) {
      const u = u0 + (u1 - u0) * (i / steps);
      /* One bow, not a wiggle. A hand commits to a curve. */
      const off = Math.sin(u * Math.PI) * bow * len * 0.16;
      pts.push({ x: a.x + dx * u - (dy / len) * off, y: a.y + dy * u + (dx / len) * off });
    }
    return pts;
  }

  /** The head of the arrow, as two strokes back off the end of the line. */
  function barbsOf(pts: Pt[], base: number): Pt[][] {
    const end = pts[pts.length - 1];
    const back = pts[Math.max(0, pts.length - 3)];
    const a = Math.atan2(end.y - back.y, end.x - back.x);
    const reach = base * 3.4;
    const out: Pt[][] = [];
    for (const side of [-1, 1]) {
      const w = a + Math.PI + side * 0.46;
      const far = { x: end.x + Math.cos(w) * reach, y: end.y + Math.sin(w) * reach };
      out.push([
        far,
        { x: end.x + (far.x - end.x) * 0.5, y: end.y + (far.y - end.y) * 0.5 },
        { x: end.x, y: end.y },
      ]);
    }
    return out;
  }

  function measure(pts: Pt[]): number[] {
    const cum = [0];
    for (let i = 1; i < pts.length; i++) {
      cum.push(cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
    }
    return cum;
  }

  /** One band and everything that leaves it, cut once and kept. */
  function band(b: number): Band {
    const held = bandOf.get(b);
    if (held) return held;

    const here = nodes(b);
    const next = nodes(b + 1);
    const after = nodes(b + 2);
    const thick = (narrow ? 3.1 : 4.4) * unit;
    const thin = (narrow ? 2.4 : 3.2) * unit;

    const links: Link[] = [];
    const add = (
      pts: Pt[],
      built: boolean,
      base: number,
      far: boolean,
      node: Node,
      k: number,
      l: number,
    ) => {
      const cum = measure(pts);
      let top = pts[0].y;
      let bottom = pts[0].y;
      for (const p of pts) {
        if (p.y < top) top = p.y;
        if (p.y > bottom) bottom = p.y;
      }
      links.push({
        pts,
        cum,
        len: cum[cum.length - 1] || 1,
        built,
        base,
        barbs: built ? barbsOf(pts, base) : [],
        far,
        speed: SPEED * (0.8 + ((node.band * 7 + k * 3 + l) % 5) * 0.11) * unit,
        phase: node.band * 220 + l * 90,
        top,
        bottom,
      });
    };

    here.forEach((node, k) => {
      const pick = rng(node.band * 9973 + k * 31 + 7);
      const count = pick() < 0.38 ? 2 : 1;

      for (let l = 0; l < count; l++) {
        const target = next[Math.floor(pick() * next.length)];
        if (!target) continue;
        const built = pick() < 0.62;
        const pts = route(node, target, (pick() - 0.5) * 2);
        if (pts) add(pts, built, thick, false, node, k, l);
      }

      /* Now and then a line jumps a band: the shortcut somebody drew across
         the middle of the board, which is always the one that turns out to
         matter. */
      if (pick() < 0.17) {
        const skip = after[Math.floor(pick() * after.length)];
        if (skip) {
          const pts = route(node, skip, (pick() - 0.5) * 1.1);
          if (pts) add(pts, false, thin, true, node, k, 9);
        }
      }
    });

    let top = here[0].y - here[0].r;
    let bottom = here[0].y + here[0].r;
    for (const n of here) {
      if (n.y - n.r < top) top = n.y - n.r;
      if (n.y + n.r > bottom) bottom = n.y + n.r;
    }
    for (const link of links) {
      if (link.top < top) top = link.top;
      if (link.bottom > bottom) bottom = link.bottom;
    }

    const made: Band = { nodes: here, links, top, bottom };
    bandOf.set(b, made);
    return made;
  }

  return {
    build(shape: Shape) {
      unit = shape.dpr;
      narrow = shape.narrow;
      wideScreen = shape.wide;
      boardW = shape.cssW;
      pitch = clamp(shape.cssH * PITCH, PITCH_MIN, PITCH_MAX);
      farPitch = pitch * FAR_PITCH;
      nodesOf.clear();
      bandOf.clear();

      mark = letters(NAME, 51_7731);

      const s = makeSurface(GLOW, GLOW);
      const g = context(s);
      if (!g) {
        glow = null;
        return;
      }
      const half = GLOW / 2;
      const light = g.createRadialGradient(half, half, 0, half, half, half);
      light.addColorStop(0, `rgba(${SPARK},0.95)`);
      light.addColorStop(0.35, `rgba(${SPARK},0.34)`);
      light.addColorStop(1, `rgba(${SPARK},0)`);
      g.fillStyle = light;
      g.fillRect(0, 0, GLOW, GLOW);
      glow = s;
    },

    draw(g: Ctx2D, shape: Shape, r: Reader) {
      const u = shape.dpr;
      const quiet = shape.narrow ? 0.86 : 1;

      heroWash(g, shape, r, 0.8);

      /* ---- the board behind the board -------------------------------------
         Marks only, smaller, dimmer and slower, because the page is deeper
         than one sheet of glass. Nothing joins them: at that distance nobody
         could read what joined what anyway, and drawing it would only make
         the near board harder to follow. */
      const farTravel = r.scrolled * FAR_DRIFT;
      const farFirst = Math.floor((farTravel - 200) / farPitch);
      const farLast = Math.ceil((farTravel + shape.cssH + 200) / farPitch);
      g.strokeStyle = `rgba(${DEEP},${0.46 * quiet})`;
      g.lineJoin = "round";
      for (let b = farFirst; b <= farLast; b++) {
        const fr = rng(b * 1_103_515_245 + 7919);
        const n = 2 + (fr() < 0.5 ? 1 : 0);
        for (let i = 0; i < n; i++) {
          const x = shape.cssW * ((i + 0.1 + fr() * 0.8) / n) * u;
          const y = ((b + 0.2 + fr() * 0.6) * farPitch - farTravel) * u;
          const rad = (shape.narrow ? 3 : 5) * (0.7 + fr() * 1.1) * u;
          hexagon(g, x, y, rad, b * 0.7 + i + r.t * 0.005);
          g.lineWidth = Math.max(1, rad * 0.3);
          g.stroke();
        }
      }

      /* ---- the near board -------------------------------------------------
         Everything below is in document space. The canvas is moved under it
         once, and that one translate is the whole of the scrolling. */
      const scrolled = r.scrolled * DRIFT;
      const travel = scrolled * u;
      const first = Math.floor((scrolled - MARGIN) / pitch);
      const last = Math.ceil((scrolled + shape.cssH + MARGIN) / pitch);
      const over = -200 * u;
      const under = shape.h + 200 * u;

      /* Where the hand is, in the same space. */
      const handX = r.handX * u;
      const handY = r.handY * u + travel;

      let lit = 0;

      g.save();
      g.translate(0, -travel);

      for (let b = first; b <= last; b++) {
        const here = band(b);
        if (here.bottom - travel < over || here.top - travel > under) continue;

        /* ---- the routes --------------------------------------------------- */
        for (const link of here.links) {
          if (link.bottom - travel < over || link.top - travel > under) continue;
          const pts = link.pts;

          if (link.built) {
            /* A route that runs. Drawn with a load on the pen. */
            g.fillStyle = `rgba(${DEEP},${0.4 * quiet})`;
            ribbon(g, pts, link.base, press);
            g.fillStyle = `rgba(${VIVID},${0.3 * quiet})`;
            ribbon(g, pts, link.base * 0.5, press);

            g.fillStyle = `rgba(${VIVID},${0.42 * quiet})`;
            for (const side of link.barbs) ribbon(g, side, link.base * 0.62, barb);
          } else {
            /* A route somebody drew and nobody built. The dashes walk it,
               slowly, the way a dotted line does when it is still an
               argument rather than a decision. */
            g.strokeStyle = link.far
              ? `rgba(${VIVID},${0.17 * quiet})`
              : `rgba(${DEEP},${0.5 * quiet})`;
            g.lineWidth = link.base * (link.far ? 0.6 : 0.8);
            g.lineCap = "round";
            g.setLineDash(
              link.far
                ? [link.base * 1.2, link.base * 3.4]
                : [link.base * 2.1, link.base * 2.6],
            );
            g.lineDashOffset = link.far ? r.t * link.base * 1.1 : -r.t * link.base * 1.6;
            g.beginPath();
            for (let i = 0; i < pts.length; i++) {
              if (i) g.lineTo(pts[i].x, pts[i].y);
              else g.moveTo(pts[i].x, pts[i].y);
            }
            g.stroke();
            g.setLineDash([]);
            g.lineDashOffset = 0;
          }

          /* Something on its way along it. Every route carries its own, at
             its own speed, so the page never pulses in time, and each one is
             placed by how far it has gone rather than by which of the
             route's points it is nearest: stepping from point to point on a
             long route is a light hopping twenty times instead of
             travelling, and that was what made this look stuttery. */
          if (!link.built || lit + TAIL > LIGHTS) continue;
          const head = ((r.t * link.speed + link.phase) % link.len + link.len) % link.len;
          for (let n = 0; n < TAIL; n++) {
            const d = head - n * link.base * 2.3;
            if (d < 0) break;
            const light = lights[lit++];
            walk(pts, link.cum, d, light);
            light.y -= travel;
            light.r = link.base * (4.2 - n * 0.5);
            light.a = 0.6 * (1 - n / TAIL) ** 1.8 * quiet;
          }
        }

        /* ---- the nodes ----------------------------------------------------- */
        for (const node of here.nodes) {
          const sy = node.y - travel;
          if (sy < -80 * u || sy > shape.h + 80 * u) continue;

          /* Nothing on a board is quite still: it is being pointed at, wiped
             and redrawn. A node breathes, and turns about a degree a second
             in whichever direction it was drawn in. */
          const breath = Math.sin(r.t / (6.5 + ((node.band * 3 + node.slot) % 5)) + node.slot * 1.7);
          const spin = node.band * 0.3 + node.slot + r.t * (node.hub ? 0.012 : -0.008);

          const near =
            r.handX >= 0
              ? Math.max(0, 1 - Math.hypot(handX - node.x, handY - node.y) / (node.r * 9)) * r.handLit
              : 0;

          const rad = node.r * (1 + breath * 0.045 + near * 0.18);

          hexagon(g, node.x, node.y, rad, spin);
          if (node.hub) {
            g.fillStyle = `rgba(${VIVID},${(0.34 + near * 0.3) * quiet})`;
            g.fill();
          }
          g.strokeStyle = `rgba(${node.hub ? SPARK : VIVID},${(0.5 + near * 0.4) * quiet})`;
          g.lineWidth = Math.max(1, rad * 0.26);
          g.lineJoin = "round";
          g.stroke();

          /* A hub has something inside it: it is not one box, it is several. */
          if (node.hub) {
            hexagon(g, node.x, node.y, rad * 0.44, -spin * 1.6);
            g.strokeStyle = `rgba(${SPARK},${(0.36 + near * 0.4) * quiet})`;
            g.lineWidth = Math.max(1, rad * 0.14);
            g.stroke();
          }

          /* A node the reader is near says so. */
          if (near > 0.01) {
            const halo = g.createRadialGradient(node.x, node.y, rad, node.x, node.y, rad * 5);
            halo.addColorStop(0, `rgba(${SPARK},${(0.16 * near * quiet).toFixed(4)})`);
            halo.addColorStop(1, `rgba(${SPARK},0)`);
            g.fillStyle = halo;
            g.fillRect(node.x - rad * 5, node.y - rad * 5, rad * 10, rad * 10);
          }
        }
      }

      g.restore();

      /* ---- the signature --------------------------------------------------- */
      for (let b = first; b <= last; b++) {
        if (((b % SIGN_EVERY) + SIGN_EVERY) % SIGN_EVERY !== 0) continue;
        const here = band(b).nodes;
        /* Tied to whichever node of the band is already nearest the side the
           name goes out to, so the leader is a short hop and not a rule
           ruled across the whole page. */
        const anchor = wideScreen
          ? here.reduce((a, n) => (n.x > a.x ? n : a))
          : here.reduce((a, n) => (n.x < a.x ? n : a));
        signature(g, shape, r, anchor, anchor.y - travel, mark, quiet);
      }

      /* ---- what is travelling ---------------------------------------------- */
      if (glow && lit) {
        g.globalCompositeOperation = "lighter";
        for (let i = 0; i < lit; i++) {
          const light = lights[i];
          g.globalAlpha = light.a;
          g.drawImage(glow, light.x - light.r, light.y - light.r, light.r * 2, light.r * 2);
        }
        g.globalAlpha = 1;
        g.globalCompositeOperation = "source-over";
      }

      /* A tap sends something through the whole board: a front running out
         from where it was touched, lighting whatever it reaches. */
      for (const wave of r.waves) {
        const k = Math.min(1, wave.age / WAVE_LIFE);
        const spread = 1 - (1 - k) ** 2.6;
        const fade = (1 - k) ** 2;
        if (fade <= 0.01) continue;
        const rad = (40 + 560 * spread) * u;
        g.strokeStyle = `rgba(${SPARK},${(0.4 * fade * quiet).toFixed(4)})`;
        g.lineWidth = Math.max(1, 2.2 * u);
        g.beginPath();
        g.arc(wave.x * u, wave.y * u, rad, 0, TAU);
        g.stroke();
      }
    },

    stillAt: 4,
  };
}

/** The point a given distance along a line, written into somewhere that
    already exists rather than handed back as something new. */
function walk(pts: Pt[], cum: number[], d: number, out: { x: number; y: number }) {
  const want = clamp(d, 0, cum[cum.length - 1]);
  let i = 1;
  while (i < cum.length - 1 && cum[i] < want) i++;
  const span = cum[i] - cum[i - 1] || 1;
  const u = (want - cum[i - 1]) / span;
  out.x = pts[i - 1].x + (pts[i].x - pts[i - 1].x) * u;
  out.y = pts[i - 1].y + (pts[i].y - pts[i - 1].y) * u;
}

/**
 * The shop's name on the board.
 *
 * Written the way a part is labelled on a drawing: the mark, the name beside
 * it, a rule under both, and a leader back to the node it belongs to. A
 * label on the diagram, not a stamp over the top of one, which is the whole
 * difference between a signature and a watermark.
 *
 * Where it goes is not a free choice. The stylesheet holds the field back
 * behind the reading column and lets it through at the edges (field.css), so
 * a name set in the middle of a wide screen is a name nobody will ever make
 * out. It goes out at the side, where the field is shown, and the leader
 * does the work of tying it back to the board.
 */
function signature(
  g: Ctx2D,
  shape: Shape,
  r: Reader,
  node: Node,
  anchorY: number,
  mark: Lettering,
  quiet: number,
) {
  if (!mark.strokes.length) return;
  const u = shape.dpr;
  if (anchorY < -220 * u || anchorY > shape.h + 220 * u) return;

  const cap = (shape.narrow ? 9.5 : 13) * u;
  const word = mark.width * cap;
  const badge = cap * 0.72;
  const gap = cap * 0.62;
  const span = badge * 2 + gap + word;

  /* Out at the side that the page leaves empty. */
  const right = shape.wide;
  const edge = (shape.wide ? 38 : 18) * u;
  const left = right ? shape.w - edge - span : edge;
  const baseline = anchorY + (shape.narrow ? 30 : 42) * u;
  const centre = { x: left + badge, y: baseline - cap * 0.42 };

  const near =
    r.handX >= 0
      ? Math.max(
          0,
          1 - Math.hypot(r.handX * u - (left + span / 2), r.handY * u - centre.y) / (span * 0.9),
        ) * r.handLit
      : 0;
  const lit = (0.46 + near * 0.32) * quiet;

  g.lineCap = "round";
  g.lineJoin = "round";

  /* The leader, back to the node this belongs to: out of the node, along,
     and into the mark. Two straight runs and a corner, as a hand draws a
     leader, not a curve.

     Only when the node is close enough for it to read as a leader. Drawn
     from the far side of the screen it stops being a line that points at
     something and becomes a rule ruled across the page. */
  const turn = { x: right ? left - 14 * u : left + span + 14 * u, y: baseline - cap * 0.42 };
  const from = { x: node.x + (right ? node.r : -node.r), y: anchorY + node.r * 0.3 };
  if (Math.hypot(turn.x - from.x, turn.y - from.y) < 340 * u) {
    g.strokeStyle = `rgba(${VIVID},${(lit * 0.5).toFixed(4)})`;
    g.lineWidth = Math.max(1, 1.4 * u);
    g.beginPath();
    g.moveTo(from.x, from.y);
    g.lineTo(turn.x + (right ? -22 * u : 22 * u), turn.y - 10 * u);
    g.lineTo(turn.x, turn.y);
    g.stroke();
  }

  /* The mark. */
  hexagon(g, centre.x, centre.y, badge, 0.5);
  g.strokeStyle = `rgba(${SPARK},${(lit * 0.9).toFixed(4)})`;
  g.lineWidth = Math.max(1, badge * 0.2);
  g.stroke();
  hexagon(g, centre.x, centre.y, badge * 0.4, -0.5);
  g.fillStyle = `rgba(${SPARK},${(lit * 0.7).toFixed(4)})`;
  g.fill();

  /* The name. */
  const textLeft = left + badge * 2 + gap;
  g.fillStyle = `rgba(${SPARK},${lit.toFixed(4)})`;
  for (const stroke of mark.strokes) {
    ribbon(
      g,
      stroke.map((q) => ({ x: textLeft + q.x * cap, y: baseline - cap + q.y * cap })),
      Math.max(0.8, cap * 0.085),
      nib,
    );
  }

  /* And the rule under both, with the same unsteady hand. */
  const ruleY = baseline + cap * 0.42;
  g.beginPath();
  const steps = 16;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = left + span * t;
    const y = ruleY + Math.sin(t * 5.1 + node.band) * 0.9 * u;
    if (i === 0) g.moveTo(x, y);
    else g.lineTo(x, y);
  }
  g.strokeStyle = `rgba(${VIVID},${(lit * 0.7).toFixed(4)})`;
  g.lineWidth = Math.max(1, 1.5 * u);
  g.stroke();
}
