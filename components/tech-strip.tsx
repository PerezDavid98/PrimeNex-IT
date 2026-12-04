"use client";

import Image from "next/image";
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import type { Dictionary } from "@/lib/i18n/dictionaries";
import { STACK_LOGOS } from "@/lib/stack-logos";

/**
 * The technology section.
 *
 * Forty-odd names were a register of grey cells, and the client was right
 * that it looked like a spreadsheet. Now every technology carries its own
 * real mark, and the marks orbit the company's own hexagon as a sphere you
 * can turn with your hand. The sphere is the picture; the lists beside it
 * are the content. They are wired together: rest on a name and the sphere
 * turns that mark to face you; read down the groups and the group you are
 * reading lights up on the sphere.
 *
 * The sphere is decoration over a complete, plain list, so it is hidden
 * from assistive technology and every name stays in the page as text.
 */

type OrbitNode = {
  src: string;
  kind: "logo" | "glyph";
  label: string;
  groups: number[];
  v: [number, number, number];
};

const FALLBACK = { src: "/logos/glyph-generic.svg", kind: "glyph" as const };

function logoFor(item: string) {
  return STACK_LOGOS[item] ?? FALLBACK;
}

/** Spread N points evenly over a sphere, then hand them out group by group,
    each group taking the free points nearest its own direction, so a group
    sits together on the sphere and turning to a group is turning to a
    region rather than to a scatter. Deterministic: the server and the
    browser compute the same sphere. */
function buildNodes(groups: Dictionary["techStrip"]["groups"]): OrbitNode[] {
  const bySrc = new Map<string, OrbitNode>();
  const order: OrbitNode[] = [];
  groups.forEach((group, gi) => {
    group.items.forEach((item) => {
      const logo = logoFor(item);
      const existing = bySrc.get(logo.src);
      if (existing) {
        if (!existing.groups.includes(gi)) existing.groups.push(gi);
        return;
      }
      const node: OrbitNode = { src: logo.src, kind: logo.kind, label: item, groups: [gi], v: [0, 0, 1] };
      bySrc.set(logo.src, node);
      order.push(node);
    });
  });

  const n = order.length;
  const golden = Math.PI * (3 - Math.sqrt(5));
  const points: [number, number, number][] = [];
  for (let i = 0; i < n; i++) {
    const y = 1 - ((i + 0.5) * 2) / n;
    const r = Math.sqrt(1 - y * y);
    const t = i * golden;
    points.push([Math.cos(t) * r, y, Math.sin(t) * r]);
  }

  const centres: [number, number, number][] = [];
  const g = groups.length;
  for (let i = 0; i < g; i++) {
    const y = 1 - ((i + 0.5) * 2) / g;
    const r = Math.sqrt(1 - y * y);
    const t = i * golden + 0.6;
    centres.push([Math.cos(t) * r, y * 0.85, Math.sin(t) * r]);
  }

  const free = new Set(points.map((_, i) => i));
  for (const node of order) {
    const c = centres[node.groups[0]];
    let best = -1;
    let bestDot = -Infinity;
    for (const i of free) {
      const p = points[i];
      const dot = p[0] * c[0] + p[1] * c[1] + p[2] * c[2];
      if (dot > bestDot) {
        bestDot = dot;
        best = i;
      }
    }
    free.delete(best);
    node.v = points[best];
  }
  return order;
}

/** Yaw and pitch that bring direction v to the front of the sphere. */
function facing(v: [number, number, number]) {
  const r = Math.hypot(v[0], v[2]);
  return { yaw: Math.atan2(-v[0], v[2]), pitch: Math.atan2(v[1], r || 1e-6) };
}

function wrapAngle(a: number) {
  return Math.atan2(Math.sin(a), Math.cos(a));
}

const REST_PITCH = -0.22;

function project(v: [number, number, number], yaw: number, pitch: number) {
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);
  const x1 = v[0] * cy + v[2] * sy;
  const z1 = -v[0] * sy + v[2] * cy;
  const y2 = v[1] * cp - z1 * sp;
  const z2 = v[1] * sp + z1 * cp;
  const depth = (z2 + 1) / 2;
  const persp = 0.82 + 0.18 * depth;
  return { x: x1 * persp, y: y2 * persp, depth };
}

function Orbit({
  nodes,
  focusGroup,
  hotSrc,
  logoAlt,
}: {
  nodes: OrbitNode[];
  focusGroup: number | null;
  hotSrc: string | null;
  logoAlt: string;
}) {
  const root = useRef<HTMLDivElement>(null);
  const items = useRef<(HTMLLIElement | null)[]>([]);
  const focus = useRef<{ group: number | null; src: string | null }>({ group: null, src: null });
  const hoverSrc = useRef<string | null>(null);
  const kick = useRef<() => void>(() => {});

  /* The sphere's first frame is computed during render, so the server sends
     a sphere rather than a pile of marks at the centre waiting for script. */
  const initial = useMemo(
    () => nodes.map((node) => project(node.v, 0.5, REST_PITCH)),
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
    let yaw = 0.5;
    let pitch = REST_PITCH;
    let spin = 0; // extra yaw velocity from a throw, rad per second
    let tilt = 0;
    let radius = el.clientWidth * 0.39;
    let raf = 0;
    let last = 0;
    let visible = false;
    let dragging = false;
    let lastX = 0;
    let lastY = 0;
    let lastT = 0;

    /* What the sphere should turn to face: a name being pointed at in the
       lists, else the group being read. A mark pointed at on the sphere
       itself is never turned to the front, because turning it would pull
       it out from under the pointer; the sphere holds still instead. */
    const target = () => {
      const { group, src } = focus.current;
      if (src) {
        const node = nodes.find((n) => n.src === src);
        if (node) return facing(node.v);
      }
      if (group !== null) {
        let sx = 0;
        let sy = 0;
        let sz = 0;
        for (const node of nodes) {
          if (node.groups.includes(group)) {
            sx += node.v[0];
            sy += node.v[1];
            sz += node.v[2];
          }
        }
        const len = Math.hypot(sx, sy, sz);
        if (len > 1e-3) {
          const f = facing([sx / len, sy / len, sz / len]);
          return { yaw: f.yaw, pitch: f.pitch * 0.8 };
        }
      }
      return null;
    };

    const flags: string[] = nodes.map(() => "");
    const draw = () => {
      const { group, src } = focus.current;
      const hot = hoverSrc.current ?? src;
      for (let i = 0; i < nodes.length; i++) {
        const node = nodes[i];
        const li = items.current[i];
        if (!li) continue;
        const p = project(node.v, yaw, pitch);
        const on = group !== null && node.groups.includes(group);
        const isHot = hot === node.src;
        const scale = (0.52 + 0.48 * p.depth) * (isHot ? 1.45 : 1);
        const alpha = (0.16 + 0.84 * Math.pow(p.depth, 1.3)) * (group === null || on || isHot ? 1 : 0.28);
        li.style.transform = `translate3d(${(p.x * radius).toFixed(1)}px, ${(p.y * radius).toFixed(1)}px, 0) scale(${scale.toFixed(3)})`;
        li.style.opacity = alpha.toFixed(3);
        li.style.zIndex = String(isHot ? 300 : Math.round(p.depth * 200));
        /* Attributes only when they change: a selector match per node per
           frame is style work for nothing. */
        const flag = `${on ? 1 : 0}${isHot ? 1 : 0}`;
        if (flags[i] !== flag) {
          flags[i] = flag;
          li.dataset.on = String(on);
          li.dataset.hot = String(isHot);
        }
      }
    };

    const step = (now: number) => {
      raf = 0;
      const dt = Math.min(0.05, last ? (now - last) / 1000 : 1 / 60);
      last = now;

      const holding = hoverSrc.current !== null;
      const goal = dragging || holding ? null : target();
      if (holding && !dragging) {
        spin *= Math.pow(0.02, dt);
      } else if (goal) {
        const k = 1 - Math.pow(0.0015, dt);
        yaw += wrapAngle(goal.yaw - yaw) * k;
        pitch += (goal.pitch - pitch) * k;
        spin *= Math.pow(0.02, dt);
      } else if (!dragging) {
        yaw += ((el.dataset.near ? 0.07 : 0.16) + spin) * dt;
        spin *= Math.pow(0.25, dt);
        pitch += (REST_PITCH + tilt - pitch) * (1 - Math.pow(0.2, dt));
      }

      draw();
      if (visible && !document.hidden && !reduce) raf = window.requestAnimationFrame(step);
    };

    const start = () => {
      if (reduce) {
        const goal = target();
        if (goal) {
          yaw = goal.yaw;
          pitch = goal.pitch;
        }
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
      radius = el.clientWidth * 0.39;
      draw();
    });
    ro.observe(el);

    const onVisibility = () => start();
    document.addEventListener("visibilitychange", onVisibility);

    /* Turn it by hand. Horizontal drags spin, vertical drags tilt, and a
       throw keeps spinning and slows down. Touch keeps vertical scrolling
       (touch-action: pan-y), so a thumb can still leave the section. */
    const onDown = (event: PointerEvent) => {
      dragging = true;
      lastX = event.clientX;
      lastY = event.clientY;
      lastT = performance.now();
      spin = 0;
      el.setPointerCapture(event.pointerId);
      el.dataset.dragging = "true";
      start();
    };
    const onMove = (event: PointerEvent) => {
      if (!dragging) {
        if (event.pointerType === "mouse") {
          const rect = el.getBoundingClientRect();
          tilt = ((event.clientY - rect.top) / rect.height - 0.5) * 0.5;
        }
        return;
      }
      const now = performance.now();
      const dx = event.clientX - lastX;
      const dy = event.clientY - lastY;
      yaw += dx * 0.0075;
      pitch = Math.max(-1.1, Math.min(1.1, pitch + dy * 0.0075));
      const elapsed = Math.max(1, now - lastT) / 1000;
      spin = (dx * 0.0075) / elapsed;
      lastX = event.clientX;
      lastY = event.clientY;
      lastT = now;
      if (reduce) draw();
    };
    const onUp = (event: PointerEvent) => {
      if (!dragging) return;
      dragging = false;
      delete el.dataset.dragging;
      if (el.hasPointerCapture(event.pointerId)) el.releasePointerCapture(event.pointerId);
      spin = Math.max(-6, Math.min(6, spin));
      start();
    };
    const onEnterOrbit = () => {
      el.dataset.near = "true";
    };
    const onLeave = () => {
      tilt = 0;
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

  return (
    <div ref={root} aria-hidden className="orbit">
      <span className="orbit__rings">
        <span className="orbit__ring orbit__ring--a" />
        <span className="orbit__ring orbit__ring--b" />
        <span className="orbit__ring orbit__ring--c" />
      </span>
      <span className="orbit__core">
        <span className="orbit__core-mark">
          <Image src="/logo.png" alt={logoAlt} width={943} height={392} className="h-12 w-auto max-w-none" />
        </span>
      </span>
      <ul className="orbit__nodes">
        {nodes.map((node, i) => {
          const p = initial[i];
          return (
            <li
              key={node.src}
              ref={(li) => {
                items.current[i] = li;
              }}
              data-src={node.src}
              data-kind={node.kind}
              className="orbit__node"
              style={
                {
                  transform: `translate3d(calc(${p.x.toFixed(3)} * var(--orbit-r)), calc(${p.y.toFixed(3)} * var(--orbit-r)), 0) scale(${(0.52 + 0.48 * p.depth).toFixed(3)})`,
                  opacity: (0.16 + 0.84 * Math.pow(p.depth, 1.3)).toFixed(3),
                  zIndex: Math.round(p.depth * 200),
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
  const [hotSrc, setHotSrc] = useState<string | null>(null);
  const groupRefs = useRef<(HTMLElement | null)[]>([]);
  const hoveringGroup = useRef(false);

  /* Reading down the groups lights the one being read. A pointer resting on
     a group overrides the scroll position until it leaves. */
  useEffect(() => {
    const targets = groupRefs.current.filter((node): node is HTMLElement => node !== null);
    if (!targets.length) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (hoveringGroup.current) return;
        for (const entry of entries) {
          if (entry.isIntersecting) setFocusGroup(Number((entry.target as HTMLElement).dataset.group));
        }
      },
      { rootMargin: "-40% 0px -55% 0px" },
    );
    targets.forEach((node) => observer.observe(node));
    return () => observer.disconnect();
  }, []);

  const enterGroup = useCallback((gi: number) => {
    hoveringGroup.current = true;
    setFocusGroup(gi);
  }, []);

  const leaveGroup = useCallback(() => {
    hoveringGroup.current = false;
  }, []);

  return (
    <section className="stack py-16 md:py-24">
      <div className="shell">
        <h2 className="t-h2 max-w-[18ch]">{tech.title}</h2>

        <div className="stack__layout mt-10 md:mt-14">
          <div className="stack__orbit">
            <Orbit nodes={nodes} focusGroup={focusGroup} hotSrc={hotSrc} logoAlt="" />
          </div>

          <div className="stack__groups">
            {tech.groups.map((group, gi) => (
              <section
                key={group.label}
                ref={(node) => {
                  groupRefs.current[gi] = node;
                }}
                data-group={gi}
                data-active={focusGroup === gi}
                className="stack-group"
                onPointerEnter={(event) => {
                  if (event.pointerType === "mouse") enterGroup(gi);
                }}
                onPointerLeave={leaveGroup}
              >
                <h3 className="stack-group__head">
                  <span>{group.label}</span>
                  <span className="stack-group__count t-fig">{group.items.length}</span>
                </h3>
                <ul className="stack-group__chips">
                  {group.items.map((item) => {
                    const logo = logoFor(item);
                    return (
                      <li
                        key={item}
                        data-kind={logo.kind}
                        className="chip"
                        onPointerEnter={(event) => {
                          if (event.pointerType === "mouse") setHotSrc(logo.src);
                        }}
                        onPointerLeave={() => setHotSrc(null)}
                      >
                        <span className="chip__mark">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={logo.src} alt="" width={22} height={22} loading="lazy" decoding="async" />
                        </span>
                        <span className="chip__name">{item}</span>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
