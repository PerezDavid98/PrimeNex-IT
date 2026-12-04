"use client";

import { useEffect, useRef } from "react";

/**
 * A figure that counts up to itself the first time it comes into view.
 *
 * The server sends the final figure, so it is right without script and for
 * every crawler. On the client, a figure still below the fold is set to zero
 * before it can be seen and counts up when it arrives; one already on screen
 * is left alone. Reduced motion: the figure, still.
 */
export function CountUp({ value, className = "" }: { value: string; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const el = ref.current;
    const match = /^(\D*)(\d+)(.*)$/.exec(value);
    if (!el || !match) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const box = el.getBoundingClientRect();
    if (box.top < window.innerHeight && box.bottom > 0) return;

    const [, before, digits, after] = match;
    const target = Number(digits);
    el.textContent = `${before}0${after}`;
    let raf = 0;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        observer.disconnect();
        const start = performance.now();
        const duration = 1100 + Math.min(900, target * 12);
        const frame = (now: number) => {
          const p = Math.min(1, (now - start) / duration);
          const eased = 1 - Math.pow(1 - p, 3);
          el.textContent = `${before}${Math.round(target * eased)}${after}`;
          if (p < 1) raf = window.requestAnimationFrame(frame);
        };
        raf = window.requestAnimationFrame(frame);
      },
      { threshold: 0.6 },
    );
    observer.observe(el);
    return () => {
      observer.disconnect();
      if (raf) window.cancelAnimationFrame(raf);
      el.textContent = value;
    };
  }, [value]);

  return (
    <span ref={ref} className={className}>
      {value}
    </span>
  );
}
