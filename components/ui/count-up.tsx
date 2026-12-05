"use client";

import { useEffect, useRef } from "react";

/**
 * A figure that counts up to itself every time it comes into view.
 *
 * The server sends the final figure, so it is right without script and for
 * every crawler. On the client the figure waits at zero, counts up once a
 * third of it is on screen, and goes back to zero only once it has left the
 * screen entirely, so scrolling back past it counts it again and a figure
 * that is on screen never changes under the reader. Reduced motion: the
 * figure, still.
 */
export function CountUp({
  value,
  delay = 0,
  className = "",
}: {
  value: string;
  /** ms before this figure starts, to stagger a row. */
  delay?: number;
  className?: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const el = ref.current;
    const match = /^(\D*)(\d+)(.*)$/.exec(value);
    if (!el || !match) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const [, before, digits, after] = match;
    const target = Number(digits);
    const show = (n: number) => {
      el.textContent = `${before}${n}${after}`;
    };

    let raf = 0;
    let timer = 0;
    let counted = false;

    const stop = () => {
      window.cancelAnimationFrame(raf);
      window.clearTimeout(timer);
      raf = 0;
      timer = 0;
    };

    const count = () => {
      stop();
      show(0);
      timer = window.setTimeout(() => {
        const start = performance.now();
        const duration = 1100 + Math.min(900, target * 12);
        const frame = (now: number) => {
          const p = Math.min(1, (now - start) / duration);
          show(Math.round(target * (1 - Math.pow(1 - p, 3))));
          raf = p < 1 ? window.requestAnimationFrame(frame) : 0;
        };
        raf = window.requestAnimationFrame(frame);
      }, delay);
    };

    show(0);
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.intersectionRatio >= 0.35) {
          if (!counted) {
            counted = true;
            count();
          }
        } else if (!entry.isIntersecting) {
          counted = false;
          stop();
          show(0);
        }
      },
      { threshold: [0, 0.35] },
    );
    observer.observe(el);

    return () => {
      observer.disconnect();
      stop();
      el.textContent = value;
    };
  }, [value, delay]);

  return (
    <span ref={ref} className={className}>
      {value}
    </span>
  );
}
