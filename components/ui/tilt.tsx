"use client";

import { createElement, useEffect, useRef, type HTMLAttributes, type ReactNode } from "react";

/**
 * The pointer engine behind every glass surface in the content sections.
 *
 * It does one thing: turn where the pointer is into custom properties on the
 * node, and let the stylesheet decide what those numbers move. Nothing here
 * sets React state, so a pointer crossing a card causes no render at all; the
 * moves are coalesced into one animation frame, so a 1000Hz mouse still costs
 * one write per frame.
 *
 *   --rx --ry   the tilt, in degrees, toward the pointer
 *   --px --py   where the pointer is, from -0.5 to 0.5, for parallax layers
 *   --gx --gy   where the pointer is, in pixels, for the glare
 *
 * Three ways in, one answer each:
 *   - a fine pointer that can hover gets the tilt and the glare;
 *   - a finger gets a press: the surface gives under it, dips toward the
 *     spot it landed on, and lights there. It does not follow the finger
 *     afterwards: a moving finger is a scroll, and a tilt nobody is steering
 *     is just the page wobbling;
 *   - a reader who asked for reduced motion gets neither. The stylesheet
 *     still answers hover and focus with light, which does not move.
 *
 * Keyboard focus needs nothing from here: the stylesheet lifts any surface
 * that holds :focus-visible.
 */

type Tag = "div" | "li" | "article";

type TiltProps = {
  children: ReactNode;
  className?: string;
  /** Degrees at the edge. 0 keeps the light following the pointer and holds the surface flat. */
  max?: number;
  /** The element to render. A group inside a dl has to stay a div, an article stays an article. */
  as?: Tag;
} & Omit<HTMLAttributes<HTMLElement>, "className" | "children">;

const FINE = "(hover: hover) and (pointer: fine)";
const STILL = "(prefers-reduced-motion: reduce)";

export function Tilt({ children, className = "", max = 8, as = "div", ...rest }: TiltProps) {
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;

    const fine = window.matchMedia(FINE);
    const still = window.matchMedia(STILL);
    let detach: (() => void) | null = null;

    const sync = () => {
      detach?.();
      detach = null;
      if (still.matches) return;
      detach = fine.matches ? follow(node, max) : press(node, max);
    };

    sync();
    fine.addEventListener("change", sync);
    still.addEventListener("change", sync);

    return () => {
      detach?.();
      fine.removeEventListener("change", sync);
      still.removeEventListener("change", sync);
    };
  }, [max]);

  return createElement(as, { ref, className: `d3 ${className}`.trim(), ...rest }, children);
}

/** Pointer that can hover: tilt, parallax and glare, one write per frame. */
function follow(node: HTMLElement, max: number) {
  let frame = 0;
  let box: { left: number; top: number; width: number; height: number } | null = null;
  let anchorX = 0;
  let anchorY = 0;
  let x = 0;
  let y = 0;

  /* Measured once on the way in, not on every move. A surface that is
     already turned or lifted reports a transformed box, and measuring that
     each frame feeds the tilt back into itself. The layout size comes from
     offsetWidth and offsetHeight, which ignore transforms, and the centre of
     the box is the same either way for a transform about the centre. Page
     scroll while the pointer rests is corrected for below. */
  const measure = () => {
    const rect = node.getBoundingClientRect();
    const width = node.offsetWidth || rect.width;
    const height = node.offsetHeight || rect.height;
    box = {
      left: rect.left + rect.width / 2 - width / 2,
      top: rect.top + rect.height / 2 - height / 2,
      width,
      height,
    };
    anchorX = window.scrollX;
    anchorY = window.scrollY;
  };

  const paint = () => {
    frame = 0;
    if (!box || !box.width || !box.height) return;
    const lx = x - (box.left - (window.scrollX - anchorX));
    const ly = y - (box.top - (window.scrollY - anchorY));
    const px = Math.min(1, Math.max(0, lx / box.width)) - 0.5;
    const py = Math.min(1, Math.max(0, ly / box.height)) - 0.5;
    const style = node.style;
    style.setProperty("--gx", `${Math.round(lx)}px`);
    style.setProperty("--gy", `${Math.round(ly)}px`);
    style.setProperty("--px", px.toFixed(3));
    style.setProperty("--py", py.toFixed(3));
    if (max) {
      style.setProperty("--rx", `${(-py * 2 * max).toFixed(2)}deg`);
      style.setProperty("--ry", `${(px * 2 * max).toFixed(2)}deg`);
    }
  };

  const queue = (event: PointerEvent) => {
    /* A touchscreen laptop sends touch through the same node. A finger
       does not steer a tilt. */
    if (event.pointerType === "touch") return;
    x = event.clientX;
    y = event.clientY;
    if (!box) measure();
    if (!frame) frame = requestAnimationFrame(paint);
  };

  const enter = (event: PointerEvent) => {
    if (event.pointerType === "touch") return;
    measure();
    queue(event);
  };

  /* The rotation and the parallax are let go so the stylesheet can ease
     them home. The glare position is kept: it fades out where it was rather
     than jumping to a corner on the way out. */
  const leave = () => {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    box = null;
    for (const name of ["--rx", "--ry", "--px", "--py"]) node.style.removeProperty(name);
  };

  node.addEventListener("pointerenter", enter, { passive: true });
  node.addEventListener("pointermove", queue, { passive: true });
  node.addEventListener("pointerleave", leave, { passive: true });
  node.dataset.tilt = max ? "true" : "light";

  return () => {
    if (frame) cancelAnimationFrame(frame);
    node.removeEventListener("pointerenter", enter);
    node.removeEventListener("pointermove", queue);
    node.removeEventListener("pointerleave", leave);
    leave();
    delete node.dataset.tilt;
  };
}

/**
 * A finger: the surface gives under it, dips toward where it landed, as a
 * pane held at its centre would, and lights there.
 *
 * Held back a beat, because every scroll starts with a finger landing on
 * something, and a card that flinches at the start of each scroll is noise.
 * The browser cancels the pointer once it decides the gesture is a scroll,
 * so a scroll never shows the press at all. A quick tap, which lifts before
 * the beat is up, still gets the press for long enough to be seen.
 *
 * The dip is the tilt's own numbers at a little over half its reach, set
 * once on the way down: the stylesheet reads them only while pressed.
 */
function press(node: HTMLElement, max: number) {
  let timer = 0;
  const reach = max * 0.6;

  const release = () => {
    window.clearTimeout(timer);
    delete node.dataset.press;
  };

  const down = (event: PointerEvent) => {
    const rect = node.getBoundingClientRect();
    const lx = event.clientX - rect.left;
    const ly = event.clientY - rect.top;
    const style = node.style;
    style.setProperty("--gx", `${Math.round(lx)}px`);
    style.setProperty("--gy", `${Math.round(ly)}px`);
    if (reach && rect.width && rect.height) {
      const px = Math.min(1, Math.max(0, lx / rect.width)) - 0.5;
      const py = Math.min(1, Math.max(0, ly / rect.height)) - 0.5;
      style.setProperty("--rx", `${(-py * 2 * reach).toFixed(2)}deg`);
      style.setProperty("--ry", `${(px * 2 * reach).toFixed(2)}deg`);
    }
    window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      node.dataset.press = "true";
    }, 70);
  };

  const up = () => {
    window.clearTimeout(timer);
    node.dataset.press = "true";
    timer = window.setTimeout(release, 240);
  };

  node.addEventListener("pointerdown", down, { passive: true });
  node.addEventListener("pointerup", up, { passive: true });
  node.addEventListener("pointercancel", release, { passive: true });

  return () => {
    release();
    node.style.removeProperty("--rx");
    node.style.removeProperty("--ry");
    node.removeEventListener("pointerdown", down);
    node.removeEventListener("pointerup", up);
    node.removeEventListener("pointercancel", release);
  };
}
