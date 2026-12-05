"use client";

import Image from "next/image";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import type { Dictionary } from "@/lib/i18n/dictionaries";
import { STACK_LOGOS } from "@/lib/stack-logos";

/**
 * The technology section.
 *
 * Every technology carries its own real mark, and the marks travel round
 * the company's hexagon on three rings, the way a planetary system is
 * drawn: the platforms on the inner ring, nearest the company; the
 * languages and the Salesforce build around them; data and delivery on the
 * outside. The rings turn on their own, in alternate directions like
 * gears, so the picture is always moving but never a scatter: every mark
 * keeps its place on its ring and its distance from its neighbours.
 *
 * The rings are the picture; the lists beside them are the content. They
 * are wired together: rest on a name and its ring brings that mark round
 * to the front; read down the groups and the group being read lights up.
 *
 * The picture is decoration over a complete, plain list, so it is hidden
 * from assistive technology and every name stays in the page as text.
 */

type OrbitNode = {
  src: string;
  kind: "logo" | "glyph";
  label: string;
  groups: number[];
  ring: number;
  /** Where the mark sits on its ring when the ring has not turned. */
  angle: number;
};

const FALLBACK = { src: "/logos/glyph-generic.svg", kind: "glyph" as const };

function logoFor(item: string) {
  return STACK_LOGOS[item] ?? FALLBACK;
}

/** Innermost first. Radii are fractions of the picture's width, chosen so
    no two marks on a ring touch and the outer ring's marks stay inside
    the picture on a phone. Speeds are radians per second. */
const RINGS = [
  { r: 0.225, speed: 0.11, comet: 22 },
  { r: 0.335, speed: -0.075, comet: 31 },
  { r: 0.445, speed: 0.052, comet: 43 },
] as const;
const R_MAX = RINGS[RINGS.length - 1].r;

/** The rings seen from above, at this angle to the page: steep enough to
    read as depth, shallow enough that a mark on the near side of one ring
    clears the mark on the ring inside it. */
const ELEVATION = 1.2;

/** The platforms on the inner ring, the languages and the Salesforce build
    on the middle one, data and delivery outside. */
function ringOfGroup(group: number) {
  return Math.min(RINGS.length - 1, group === 0 ? 0 : group <= 2 ? 1 : 2);
}

/** One mark per file, on the ring of the first group that names it, with
    the marks of a ring spaced evenly round it in reading order, so a group
    is an arc of its ring. Deterministic: the server and the browser
    compute the same picture. */
function buildNodes(groups: Dictionary["techStrip"]["groups"]): OrbitNode[] {
  const bySrc = new Map<string, OrbitNode>();
  const perRing: OrbitNode[][] = RINGS.map(() => []);
  groups.forEach((group, gi) => {
    group.items.forEach((item) => {
      const logo = logoFor(item);
      const existing = bySrc.get(logo.src);
      if (existing) {
        if (!existing.groups.includes(gi)) existing.groups.push(gi);
        /* A language shares its platform's mark (AL and Business Central,
           Apex and Salesforce): one disc, both names, so none is lost. */
        if (!existing.label.split(" · ").includes(item)) existing.label = `${existing.label} · ${item}`;
        return;
      }
      const ring = ringOfGroup(gi);
      const node: OrbitNode = { src: logo.src, kind: logo.kind, label: item, groups: [gi], ring, angle: 0 };
      bySrc.set(logo.src, node);
      perRing[ring].push(node);
    });
  });
  perRing.forEach((list, k) => {
    // Each ring starts a little further round, so no spoke lines up.
    const offset = -Math.PI / 2 + k * 0.41;
    list.forEach((node, i) => {
      node.angle = offset + (i / list.length) * Math.PI * 2;
    });
  });
  return perRing.flat();
}

function wrapAngle(a: number) {
  return Math.atan2(Math.sin(a), Math.cos(a));
}

/** A point on a ring, on the page: x and y as fractions of the picture's
    width from its centre, and how near it is (-1 far side, 1 near side). */
function place(r: number, theta: number, elevation: number, roll: number) {
  const x = r * Math.cos(theta);
  const z = r * Math.sin(theta);
  const y = z * Math.sin(elevation);
  const cr = Math.cos(roll);
  const sr = Math.sin(roll);
  return { x: x * cr - y * sr, y: x * sr + y * cr, near: z / R_MAX };
}

function looks(near: number) {
  return {
    scale: 1 + 0.1 * near,
    alpha: 0.64 + 0.36 * ((near + 1) / 2),
    z: 100 + Math.round(near * 90),
  };
}

/** The front of a ring: the angle that puts a mark nearest the reader. */
const FRONT = Math.PI / 2;

function Orbit({
  nodes,
  focusGroup,
  hotSrc,
  label,
}: {
  nodes: OrbitNode[];
  focusGroup: number | null;
  hotSrc: string | null;
  /** Names the list of technologies for assistive technology. */
  label: string;
}) {
  const root = useRef<HTMLDivElement>(null);
  const items = useRef<(HTMLLIElement | null)[]>([]);
  const ellipses = useRef<(SVGGElement | null)[]>([]);
  const focus = useRef<{ group: number | null; src: string | null }>({ group: null, src: null });
  const hoverSrc = useRef<string | null>(null);
  const kick = useRef<() => void>(() => {});

  /* The first frame is computed during render, in units of the picture's
     own width, so the server sends the rings already laid out rather than
     a pile of marks at the centre waiting for script. */
  const initial = useMemo(
    () => nodes.map((node) => place(RINGS[node.ring].r, node.angle, ELEVATION, 0)),
    [nodes],
  );

  useEffect(() => {
    focus.current = { group: focusGroup, src: hotSrc };
    kick.current();
  }, [focusGroup, hotSrc]);

  useEffect(() => {
    const el = root.current;
    if (!el) return;

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const phase: number[] = RINGS.map(() => 0);
    const velocity: number[] = RINGS.map((ring) => (reduce ? 0 : ring.speed));
    let elevation = ELEVATION;
    let roll = 0;
    let aimElevation = ELEVATION;
    let aimRoll = 0;
    let drawnElevation = NaN;
    let drawnRoll = NaN;
    let width = el.clientWidth;
    let raf = 0;
    let last = 0;
    let visible = false;
    let dragging = false;
    let lastX = 0;
    let lastT = 0;
    let fling = 0;

    const flags: string[] = nodes.map(() => "");

    const draw = () => {
      const { group, src } = focus.current;
      const hot = hoverSrc.current ?? src;
      for (let i = 0; i < nodes.length; i++) {
        const node = nodes[i];
        const li = items.current[i];
        if (!li) continue;
        const p = place(RINGS[node.ring].r, node.angle + phase[node.ring], elevation, roll);
        const on = group !== null && node.groups.includes(group);
        const isHot = hot === node.src;
        const look = looks(p.near);
        const alpha = look.alpha * (group === null || on || isHot ? 1 : 0.45);
        li.style.transform = `translate3d(${(p.x * width).toFixed(1)}px, ${(p.y * width).toFixed(1)}px, 0) scale(${(look.scale * (isHot ? 1.32 : 1)).toFixed(3)})`;
        li.style.opacity = alpha.toFixed(3);
        li.style.zIndex = String(isHot ? 300 : look.z);
        /* Attributes only when they change: a selector match per node per
           frame is style work for nothing. */
        const flag = `${on ? 1 : 0}${isHot ? 1 : 0}`;
        if (flags[i] !== flag) {
          flags[i] = flag;
          li.dataset.on = String(on);
          li.dataset.hot = String(isHot);
        }
      }
      /* The rings themselves only change shape when the reader leans the
         picture, so they are redrawn only then. */
      if (Math.abs(elevation - drawnElevation) > 1e-4 || Math.abs(roll - drawnRoll) > 1e-4) {
        drawnElevation = elevation;
        drawnRoll = roll;
        const sy = Math.sin(elevation).toFixed(4);
        const deg = ((roll * 180) / Math.PI).toFixed(3);
        for (const g of ellipses.current) g?.setAttribute("transform", `rotate(${deg} 50 50) translate(50 50) scale(1 ${sy}) translate(-50 -50)`);
      }
    };

    /* Which ring is bringing a mark round to the front, and to what phase:
       the nearest way round, so it never swings the long way. */
    const aligning = () => {
      const src = focus.current.src;
      if (!src || hoverSrc.current) return null;
      const node = nodes.find((n) => n.src === src);
      if (!node) return null;
      const goal = FRONT - node.angle;
      return { ring: node.ring, delta: wrapAngle(goal - phase[node.ring]) };
    };

    const step = (now: number) => {
      raf = 0;
      const dt = Math.min(0.05, last ? (now - last) / 1000 : 1 / 60);
      last = now;

      const holding = hoverSrc.current !== null;
      const near = el.dataset.near === "true";
      const align = aligning();
      const ease = 1 - Math.pow(0.04, dt);

      for (let k = 0; k < RINGS.length; k++) {
        if (dragging) continue;
        if (align && align.ring === k) {
          // Bring the mark round, then hold it at the front.
          const k2 = 1 - Math.pow(0.003, dt);
          phase[k] += align.delta * k2;
          velocity[k] = 0;
          continue;
        }
        const goal = holding ? 0 : RINGS[k].speed * (near ? 0.35 : 1);
        velocity[k] += (goal - velocity[k]) * ease;
        phase[k] += (velocity[k] + fling * Math.sign(RINGS[k].speed || 1)) * dt;
      }
      fling *= Math.pow(0.18, dt);
      if (Math.abs(fling) < 1e-3) fling = 0;

      elevation += (aimElevation - elevation) * (1 - Math.pow(0.02, dt));
      roll += (aimRoll - roll) * (1 - Math.pow(0.02, dt));

      draw();
      if (visible && !document.hidden) raf = window.requestAnimationFrame(step);
    };

    const start = () => {
      if (reduce) {
        // Still, but answering: a name rested on still brings its mark round.
        const align = aligning();
        if (align) phase[align.ring] += align.delta;
        draw();
        return;
      }
      if (!raf && visible && !document.hidden) {
        last = 0;
        raf = window.requestAnimationFrame(step);
      }
    };
    kick.current = start;

    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible) start();
    });
    io.observe(el);

    const ro = new ResizeObserver(() => {
      width = el.clientWidth;
      draw();
    });
    ro.observe(el);

    const onVisibility = () => start();
    document.addEventListener("visibilitychange", onVisibility);

    /* Turn it by hand: a horizontal drag winds every ring the way it is
       already going, and a throw keeps them winding and settles back to
       their own pace. Touch keeps vertical scrolling (touch-action: pan-y). */
    const onDown = (event: PointerEvent) => {
      if (reduce) return;
      dragging = true;
      lastX = event.clientX;
      lastT = performance.now();
      fling = 0;
      el.setPointerCapture(event.pointerId);
      el.dataset.dragging = "true";
      start();
    };
    const onMove = (event: PointerEvent) => {
      if (event.pointerType === "mouse") {
        // Lean the picture toward the pointer, a few degrees.
        const rect = el.getBoundingClientRect();
        const fx = (event.clientX - rect.left) / rect.width - 0.5;
        const fy = (event.clientY - rect.top) / rect.height - 0.5;
        aimElevation = ELEVATION + fy * 0.24;
        aimRoll = -fx * 0.14;
      }
      if (!dragging) return;
      const now = performance.now();
      const dx = event.clientX - lastX;
      const turn = (dx / Math.max(1, width)) * 2.4;
      for (let k = 0; k < RINGS.length; k++) phase[k] += turn * Math.sign(RINGS[k].speed || 1);
      const elapsed = Math.max(1, now - lastT) / 1000;
      fling = Math.max(-3, Math.min(3, turn / elapsed));
      lastX = event.clientX;
      lastT = now;
    };
    const onUp = (event: PointerEvent) => {
      if (!dragging) return;
      dragging = false;
      delete el.dataset.dragging;
      if (el.hasPointerCapture(event.pointerId)) el.releasePointerCapture(event.pointerId);
      start();
    };
    const onEnterOrbit = () => {
      el.dataset.near = "true";
    };
    const onLeave = () => {
      aimElevation = ELEVATION;
      aimRoll = 0;
      delete el.dataset.near;
      hoverSrc.current = null;
      start();
    };
    const onOver = (event: Event) => {
      const li = (event.target as HTMLElement).closest<HTMLLIElement>("[data-src]");
      hoverSrc.current = li?.dataset.src ?? null;
      start();
    };
    const onOut = (event: PointerEvent) => {
      const to = (event.relatedTarget as HTMLElement | null)?.closest?.("[data-src]");
      if (!to) {
        hoverSrc.current = null;
        start();
      }
    };

    el.addEventListener("pointerdown", onDown);
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerup", onUp);
    el.addEventListener("pointercancel", onUp);
    el.addEventListener("pointerenter", onEnterOrbit);
    el.addEventListener("pointerleave", onLeave);
    el.addEventListener("pointerover", onOver);
    el.addEventListener("pointerout", onOut);

    return () => {
      if (raf) window.cancelAnimationFrame(raf);
      raf = 0;
      kick.current = () => {};
      io.disconnect();
      ro.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      el.removeEventListener("pointerdown", onDown);
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerup", onUp);
      el.removeEventListener("pointercancel", onUp);
      el.removeEventListener("pointerenter", onEnterOrbit);
      el.removeEventListener("pointerleave", onLeave);
      el.removeEventListener("pointerover", onOver);
      el.removeEventListener("pointerout", onOut);
    };
  }, [nodes]);

  const squash = Math.sin(ELEVATION).toFixed(4);

  return (
    <div ref={root} className="orbit">
      {/* The three rings, drawn in the same tilt as the marks travel in:
          a hairline each, brighter on the near side, with a lit arc that
          runs round it ahead of the marks. */}
      <svg aria-hidden className="orbit__rings" viewBox="0 0 100 100" focusable="false">
        <defs>
          <linearGradient id="orbit-ring-depth" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#ffffff" stopOpacity="0.05" />
            <stop offset="0.55" stopColor="#ffffff" stopOpacity="0.1" />
            <stop offset="1" stopColor="#9fd6e8" stopOpacity="0.3" />
          </linearGradient>
        </defs>
        {RINGS.map((ring, k) => (
          <g
            key={ring.r}
            ref={(g) => {
              ellipses.current[k] = g;
            }}
            transform={`rotate(0 50 50) translate(50 50) scale(1 ${squash}) translate(-50 -50)`}
          >
            <circle className="orbit__track" cx="50" cy="50" r={ring.r * 100} />
            <circle
              className="orbit__comet orbit__comet--tail"
              cx="50"
              cy="50"
              r={ring.r * 100}
              pathLength={100}
              data-dir={ring.speed < 0 ? "ccw" : "cw"}
              style={{ animationDuration: `${ring.comet}s` } as CSSProperties}
            />
            <circle
              className="orbit__comet orbit__comet--head"
              cx="50"
              cy="50"
              r={ring.r * 100}
              pathLength={100}
              data-dir={ring.speed < 0 ? "ccw" : "cw"}
              style={{ animationDuration: `${ring.comet}s` } as CSSProperties}
            />
          </g>
        ))}
      </svg>
      <span aria-hidden className="orbit__core">
        <span className="orbit__core-mark">
          <Image src="/img/w/logo-mark.webp" unoptimized alt="" width={140} height={144} className="h-12 w-auto max-w-none" />
        </span>
      </span>
      {/* The names are the content: every one is in the list as text, read
          out by a screen reader and shown under its mark when pointed at. */}
      <ul className="orbit__nodes" aria-label={label}>
        {nodes.map((node, i) => {
          const p = initial[i];
          const look = looks(p.near);
          return (
            <li
              key={node.src}
              ref={(li) => {
                items.current[i] = li;
              }}
              data-src={node.src}
              data-kind={node.kind}
              data-ring={node.ring}
              className="orbit__node"
              style={
                {
                  transform: `translate3d(${(p.x * 100).toFixed(2)}cqw, ${(p.y * 100).toFixed(2)}cqw, 0) scale(${look.scale.toFixed(3)})`,
                  opacity: look.alpha.toFixed(3),
                  zIndex: look.z,
                } as CSSProperties
              }
            >
              <span className="orbit__disc">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={node.src} alt="" width={32} height={32} loading="lazy" decoding="async" draggable={false} />
              </span>
              <span className="orbit__label">{node.label}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function TechStrip({ tech }: { tech: Dictionary["techStrip"] }) {
  const nodes = useMemo(() => buildNodes(tech.groups), [tech.groups]);
  const [focusGroup, setFocusGroup] = useState<number | null>(null);
  const stage = useRef<HTMLDivElement>(null);
  const paused = useRef(false);
  const count = tech.groups.length;

  /* With no list beside it, the picture explains itself: the rings light
     one area at a time, on their own, and the caption under them names it.
     Held while the pointer is on the picture; still under reduced motion. */
  useEffect(() => {
    const el = stage.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let visible = false;
    let index = -1;
    const tick = () => {
      if (!visible || paused.current || document.hidden) return;
      index = (index + 1) % count;
      setFocusGroup(index);
    };
    const observer = new IntersectionObserver(
      ([entry]) => {
        visible = entry.isIntersecting;
        if (visible && index < 0) tick();
      },
      { threshold: 0.35 },
    );
    observer.observe(el);
    const timer = window.setInterval(tick, 3400);
    return () => {
      observer.disconnect();
      window.clearInterval(timer);
    };
  }, [count]);

  const group = focusGroup === null ? null : tech.groups[focusGroup];

  return (
    <section data-nav="capabilities" className="stack py-16 md:py-24">
      <div className="shell stack__layout">
        <div className="stack__copy">
          <h2 className="t-h2 max-w-[18ch]">{tech.title}</h2>
          <p className="t-lede mt-5 max-w-[34ch]">{tech.lede}</p>
        </div>

        <div
          ref={stage}
          className="stack__stage"
          onPointerEnter={() => {
            paused.current = true;
          }}
          onPointerLeave={() => {
            paused.current = false;
          }}
        >
          <Orbit nodes={nodes} focusGroup={focusGroup} hotSrc={null} label={tech.title} />
          <p aria-hidden className="stack__caption">
            {group ? (
              <span key={focusGroup} className="stack__caption-in">
                <span className="stack__caption-dot" />
                {group.label}
                <span className="stack__caption-count t-fig">{group.items.length}</span>
              </span>
            ) : null}
          </p>
          {/* The lit area's names, readable: on a phone the marks are too
              small to tell apart. Every area is stacked in one cell, so the
              box keeps the tallest area's height and nothing below it moves
              as the areas turn. Hidden from assistive technology: the
              orbit's own list already carries every name. */}
          <div aria-hidden className="stack__names">
            {tech.groups.map((g, k) => (
              <ul
                key={g.label}
                data-on={(focusGroup ?? 0) === k ? "true" : undefined}
                className="stack__names-group"
              >
                {g.items.map((item, i) => (
                  <li key={item} className="stack__name" style={{ "--i": i } as CSSProperties}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={logoFor(item).src} alt="" width={18} height={18} loading="lazy" decoding="async" />
                    {item}
                  </li>
                ))}
              </ul>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
