"use client";

import { useEffect, useRef, type ReactNode } from "react";

/**
 * Tips a card a couple of degrees toward the pointer, so it reads as a solid
 * object catching the light rather than a rectangle that happens to contain a
 * photograph.
 *
 * Deliberately small: six degrees of rotation and a 1% lift. Past that it
 * stops looking like a material and starts looking like a trick, and the text
 * inside it gets hard to read.
 *
 * Same technique as the pointer light — custom properties written straight to
 * the node, coalesced into one animation frame, no React state, no re-render.
 */
const MAX_DEGREES = 6;

export function Tilt({
  children,
  className = "",
}: {
  children: ReactNode;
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
    let rx = 0;
    let ry = 0;

    const paint = () => {
      frame = 0;
      node.style.setProperty("--rx", `${rx}deg`);
      node.style.setProperty("--ry", `${ry}deg`);
    };

    const onMove = (event: PointerEvent) => {
      const box = node.getBoundingClientRect();
      const px = (event.clientX - box.left) / box.width - 0.5;
      const py = (event.clientY - box.top) / box.height - 0.5;
      ry = px * MAX_DEGREES * 2;
      rx = -py * MAX_DEGREES * 2;
      if (!frame) frame = requestAnimationFrame(paint);
    };

    const onLeave = () => {
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      node.style.setProperty("--rx", "0deg");
      node.style.setProperty("--ry", "0deg");
    };

    node.addEventListener("pointermove", onMove, { passive: true });
    node.addEventListener("pointerleave", onLeave, { passive: true });
    node.dataset.tilt = "true";

    return () => {
      if (frame) cancelAnimationFrame(frame);
      node.removeEventListener("pointermove", onMove);
      node.removeEventListener("pointerleave", onLeave);
      delete node.dataset.tilt;
    };
  }, []);

  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  );
}
