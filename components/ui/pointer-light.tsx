"use client";

import { useEffect, useRef, type ReactNode } from "react";

/**
 * A light that follows the pointer across the dark band, brightening the
 * hexagon facets it passes over.
 *
 * It writes two custom properties straight onto the element and never sets
 * React state, so moving the mouse causes no re-render at all — the browser
 * repaints one gradient and nothing else. Pointer moves are coalesced into a
 * single animation frame, so a 1000Hz mouse still costs one write per frame.
 *
 * Switched off where it would be wrong rather than merely unnecessary: a
 * coarse pointer has no hover to follow, and a reader who asked for reduced
 * motion should not have the page moving under their finger.
 */
export function PointerLight({
  children,
  className = "",
}: {
  children?: ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;

    const fine = window.matchMedia("(hover: hover) and (pointer: fine)");
    const still = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (!fine.matches || still.matches) return;

    let frame = 0;
    let x = 0;
    let y = 0;

    const paint = () => {
      frame = 0;
      node.style.setProperty("--mx", `${x}px`);
      node.style.setProperty("--my", `${y}px`);
    };

    const onMove = (event: PointerEvent) => {
      const box = node.getBoundingClientRect();
      x = event.clientX - box.left;
      y = event.clientY - box.top;
      if (!frame) frame = requestAnimationFrame(paint);
    };

    const onLeave = () => {
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      node.style.removeProperty("--mx");
      node.style.removeProperty("--my");
    };

    node.addEventListener("pointermove", onMove, { passive: true });
    node.addEventListener("pointerleave", onLeave, { passive: true });
    node.dataset.lit = "true";

    return () => {
      if (frame) cancelAnimationFrame(frame);
      node.removeEventListener("pointermove", onMove);
      node.removeEventListener("pointerleave", onLeave);
      delete node.dataset.lit;
    };
  }, []);

  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  );
}
