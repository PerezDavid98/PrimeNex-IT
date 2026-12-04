"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Dictionary } from "@/lib/i18n/dictionaries";

const INTERVAL = 5200;

/**
 * The qualifying hook.
 *
 * Instead of cycling adjectives about ourselves, it cycles the symptoms a
 * prospect recognises in their own company. Each line is a question they
 * answer "yes" to, which is what earns the next scroll.
 *
 * The mechanism is a real scroll track, not a slideshow. That one decision
 * settles four problems at once:
 *   - on a phone it is a swipe, which is the gesture people already make at
 *     anything that looks like this, and the browser does it at 60fps on the
 *     compositor without asking JavaScript for permission;
 *   - on a trackpad it is a two-finger push, and on a keyboard the arrow keys,
 *     both of which the browser gives a focusable scroll container for free;
 *   - the position between two symptoms is a real number rather than an index,
 *     so the indicator can slide continuously with the thumb instead of
 *     snapping after the fact;
 *   - there is no transform to fight: scroll-snap holds the line where the
 *     reader left it.
 *
 * It advances on its own until the first time anyone touches it, and then
 * never again. The timer exists to show that there is more than one line, not
 * to take the wheel; once the reader has taken it, taking it back would be
 * rude.
 *
 * All six lines are in the DOM at all times, so a screen reader gets the whole
 * list in order and the rotation stays what it is: a visual affordance.
 */
export function Symptoms({
  symptoms,
  onNight = false,
}: {
  symptoms: Dictionary["symptoms"];
  onNight?: boolean;
}) {
  const count = symptoms.items.length;
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [driven, setDriven] = useState(false);
  const [reduce, setReduce] = useState(false);

  const track = useRef<HTMLDivElement>(null);
  const rail = useRef<HTMLDivElement>(null);
  const frame = useRef(0);

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReduce(query.matches);
    sync();
    query.addEventListener("change", sync);
    return () => query.removeEventListener("change", sync);
  }, []);

  /* Scroll position drives everything: the indicator's offset is written
     straight to the DOM as a custom property, coalesced into one animation
     frame, so dragging through the track causes no React render at all. The
     index is derived from the same number and only lands on whole slides,
     which is all the dots need. */
  const readScroll = useCallback(() => {
    const el = track.current;
    if (!el || frame.current) return;
    frame.current = window.requestAnimationFrame(() => {
      frame.current = 0;
      const span = el.scrollWidth - el.clientWidth;
      const p = span > 0 ? Math.min(1, Math.max(0, el.scrollLeft / span)) : 0;
      rail.current?.style.setProperty("--p", p.toFixed(4));
      setIndex((current) => {
        const next = Math.round(p * (count - 1));
        return next === current ? current : next;
      });
    });
  }, [count]);

  useEffect(() => {
    if (reduce) return;
    const el = track.current;
    if (!el) return;
    readScroll();
    el.addEventListener("scroll", readScroll, { passive: true });
    return () => {
      el.removeEventListener("scroll", readScroll);
      if (frame.current) window.cancelAnimationFrame(frame.current);
      /* Clearing the handle matters as much as cancelling it. The guard above
         reads this field to decide whether a frame is already pending, so a
         cancelled-but-not-cleared handle makes every later scroll a no-op —
         which is exactly what StrictMode's double-invoked effect produces. */
      frame.current = 0;
    };
  }, [reduce, readScroll]);

  const goTo = useCallback(
    (i: number, smooth: boolean) => {
      const el = track.current;
      if (!el) return;
      el.scrollTo({ left: i * el.clientWidth, behavior: smooth ? "smooth" : "auto" });
    },
    [],
  );

  useEffect(() => {
    if (reduce || driven || paused) return;
    const id = window.setInterval(() => {
      const el = track.current;
      if (!el || !el.clientWidth) return;
      goTo((Math.round(el.scrollLeft / el.clientWidth) + 1) % count, true);
    }, INTERVAL);
    return () => window.clearInterval(id);
  }, [reduce, driven, paused, count, goTo]);

  /* Reduced motion: no track, no timer, no controls. Just the list. */
  if (reduce) {
    return (
      <Frame label={symptoms.label} onNight={onNight}>
        <ul className="space-y-3">
          {symptoms.items.map((item) => (
            <li key={item} className="t-h3 font-normal">
              {item}
            </li>
          ))}
        </ul>
      </Frame>
    );
  }

  return (
    <Frame label={symptoms.label} onNight={onNight}>
      <div
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
        onFocus={() => setPaused(true)}
        onBlur={() => setPaused(false)}
      >
        {/* tabIndex makes the track a focusable scroll container, which is how
            the arrow keys come for free and how a keyboard user reaches the
            lines at all. role and the label are what make that focus stop
            mean something when it is announced. */}
        <div
          ref={track}
          className="sym-track"
          tabIndex={0}
          role="region"
          aria-label={symptoms.label}
          onPointerDown={() => setDriven(true)}
          onWheel={() => setDriven(true)}
          onKeyDown={() => setDriven(true)}
          onTouchStart={() => setDriven(true)}
        >
          {/* The region is the scroller; the list inside it stays a list, so
              its items keep their list parent for assistive technology. */}
          <ul className="sym-list">
            {symptoms.items.map((item) => (
              <li key={item} className="sym-slide t-h3 font-normal">
                {item}
              </li>
            ))}
          </ul>
        </div>

        {/* The indicator is one rule with a segment that slides along it,
            carried by the scroll offset rather than by the index, so it
            tracks a half-finished swipe instead of jumping once the swipe
            lands. The six buttons sit on top of it at 44px each: the thing
            you see is continuous, the thing you hit is not. */}
        <div
          ref={rail}
          data-night={onNight ? "true" : undefined}
          className="sym-rail"
          style={{ "--n": count } as React.CSSProperties}
        >
          <span aria-hidden className="sym-rail__thumb" />
          {symptoms.items.map((item, i) => (
            <button
              key={item}
              type="button"
              onClick={() => {
                setDriven(true);
                setIndex(i);
                goTo(i, true);
              }}
              aria-current={i === index ? "true" : undefined}
              aria-label={item}
              className="sym-rail__stop"
            />
          ))}
        </div>
      </div>
    </Frame>
  );
}

function Frame({
  label,
  onNight,
  children,
}: {
  label: string;
  onNight: boolean;
  children: React.ReactNode;
}) {
  const inner = (
    <div
      className={`max-w-[46rem] border-t pt-7 ${
        onNight ? "border-white/20" : "border-ink"
      }`}
    >
      <p className={`t-h4 ${onNight ? "text-ink/70" : ""}`}>{label}</p>
      <div className="mt-6">{children}</div>
    </div>
  );

  /* On the dark band it is already inside the hero's shell. */
  if (onNight) return inner;

  return (
    <section className="py-14 md:py-20">
      <div className="shell">{inner}</div>
    </section>
  );
}
