"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from "react";

/** Long enough that sweeping the pointer across the list on the way to the
    panel does not flick through every row it crosses; short enough that
    resting on one feels immediate. */
const INTENT_MS = 90;

/**
 * How long a row is left open before the list moves on by itself.
 *
 * A row is a short title and one line under it. Read aloud that is about two
 * and a half seconds, and a reader who is scanning rather than reading needs
 * the rest of it to decide whether to stop. Five and a bit leaves room for
 * both without stranding anyone who is waiting for the next one.
 */
const DWELL_MS = 5400;

export type HoverTabItem = { title: string; body: ReactNode };

/**
 * A list that opens under the pointer.
 *
 * The client asked for this by name: rows that open by themselves when the
 * pointer passes over them, rather than rows you click, with nothing at the
 * end of the row (a plus read as "add one more"), no number and no bar. One
 * pane of glass slides under the open row; its text arrives in a panel
 * beside the list that leans toward the pointer.
 *
 * Semantically a vertical tab list: arrow keys walk it and open as they go,
 * Home and End jump, a tap opens on touch. Every panel is in the page at
 * once, stacked in one grid cell, so the panel is always as tall as its
 * longest text and changing row can never move the page (hover-driven
 * layout shifts count against CLS; a crossfade in a fixed frame does not).
 */
export function HoverTabs({
  id,
  label,
  items,
  numeral = false,
  count = false,
  autoplay = false,
  className = "",
}: {
  id: string;
  label: string;
  items: HoverTabItem[];
  /** A poster-sized outlined figure behind the panel's text. */
  numeral?: boolean;
  /** "3 / 5" above the panel's title. */
  count?: boolean;
  /** Walk the list on its own, so a reader who never hovers still sees all of it. */
  autoplay?: boolean;
  className?: string;
}) {
  const total = items.length;
  const [active, setActive] = useState(0);
  /* Bumped on every change of row, so the rail's fill starts again. */
  const [cycle, setCycle] = useState(0);
  const [onScreen, setOnScreen] = useState(false);
  const [held, setHeld] = useState(false);
  const [mayMove, setMayMove] = useState(false);

  const wrap = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const intent = useRef(0);
  const stage = useRef<HTMLDivElement>(null);
  const frame = useRef(0);
  const pointer = useRef({ x: 0, y: 0, gx: 70, gy: 0 });

  /* The selector is measured from the open row itself, so it follows titles
     that wrap at any width. Written to custom properties: a resize costs no
     render. */
  const placeSelector = useCallback(() => {
    const root = list.current;
    const tab = tabs.current[active];
    if (!root || !tab) return;
    root.style.setProperty("--sel-y", `${tab.offsetTop}px`);
    root.style.setProperty("--sel-h", `${tab.offsetHeight}px`);
  }, [active]);

  useEffect(() => {
    placeSelector();
    const root = list.current;
    if (!root || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(placeSelector);
    observer.observe(root);
    return () => observer.disconnect();
  }, [placeSelector]);

  useEffect(
    () => () => {
      window.clearTimeout(intent.current);
      if (frame.current) window.cancelAnimationFrame(frame.current);
      frame.current = 0;
    },
    [],
  );

  /* ----------------------------------------------------------------
     WALKING ITSELF.

     Most readers never put the pointer on this list, so most readers only
     ever saw the first of five. It opens them in turn instead.

     Three things stop it, and each is somebody saying they would rather it
     did not move: a reader who asked the system for reduced motion, a reader
     whose pointer or focus is in the list (they are reading a row, or on
     their way to one), and a list nobody is looking at, which is every list
     that is off the screen.
     ---------------------------------------------------------------- */

  useEffect(() => {
    if (!autoplay) return;
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setMayMove(!query.matches);
    sync();
    query.addEventListener("change", sync);
    return () => query.removeEventListener("change", sync);
  }, [autoplay]);

  useEffect(() => {
    if (!autoplay) return;
    const root = wrap.current;
    if (!root || typeof IntersectionObserver === "undefined") {
      setOnScreen(true);
      return;
    }
    /* Measured against the middle of the screen rather than as a fraction of
       the list, because on a phone the list is taller than the screen and a
       fraction it can never reach would stop it walking at all. */
    const observer = new IntersectionObserver(
      ([entry]) => setOnScreen(entry.isIntersecting),
      { rootMargin: "-20% 0px -20% 0px" },
    );
    observer.observe(root);
    return () => observer.disconnect();
  }, [autoplay]);

  const walking = autoplay && mayMove && onScreen && !held;

  /* The timer hangs off the open row, so opening one by hand restarts the
     wait rather than being overtaken a moment later by a tick already due. */
  useEffect(() => {
    if (!walking) return;
    const timer = window.setTimeout(() => {
      setActive((i) => (i + 1) % total);
      setCycle((c) => c + 1);
    }, DWELL_MS);
    return () => window.clearTimeout(timer);
  }, [walking, active, total]);

  const onEnter = (i: number) => (event: PointerEvent<HTMLButtonElement>) => {
    if (event.pointerType !== "mouse") return;
    window.clearTimeout(intent.current);
    intent.current = window.setTimeout(() => setActive(i), INTENT_MS);
  };

  const onLeave = () => window.clearTimeout(intent.current);

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>, i: number) => {
    let next = -1;
    if (event.key === "ArrowDown" || event.key === "ArrowRight") next = (i + 1) % total;
    else if (event.key === "ArrowUp" || event.key === "ArrowLeft") next = (i - 1 + total) % total;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = total - 1;
    if (next < 0) return;
    event.preventDefault();
    /* A hover still waiting to open its row would undo the key. */
    window.clearTimeout(intent.current);
    setActive(next);
    tabs.current[next]?.focus();
  };

  /* Tilt, glare and the parallax of the figure all read from four custom
     properties written once per frame. Mouse only; the CSS only uses them
     when motion is welcome. */
  const writePointer = () => {
    frame.current = 0;
    const el = stage.current;
    if (!el) return;
    const { x, y, gx, gy } = pointer.current;
    el.style.setProperty("--px", x.toFixed(3));
    el.style.setProperty("--py", y.toFixed(3));
    el.style.setProperty("--gx", `${gx.toFixed(1)}%`);
    el.style.setProperty("--gy", `${gy.toFixed(1)}%`);
  };

  const onStageMove = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== "mouse") return;
    const rect = event.currentTarget.getBoundingClientRect();
    const fx = (event.clientX - rect.left) / rect.width;
    const fy = (event.clientY - rect.top) / rect.height;
    pointer.current = { x: fx * 2 - 1, y: fy * 2 - 1, gx: fx * 100, gy: fy * 100 };
    if (!frame.current) frame.current = window.requestAnimationFrame(writePointer);
  };

  const onStageLeave = () => {
    pointer.current = { x: 0, y: 0, gx: 70, gy: 0 };
    if (!frame.current) frame.current = window.requestAnimationFrame(writePointer);
  };

  return (
    <div
      ref={wrap}
      className={`htabs ${className}`}
      onPointerEnter={() => setHeld(true)}
      onPointerLeave={() => setHeld(false)}
      onFocusCapture={() => setHeld(true)}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setHeld(false);
      }}
    >
      <div
        ref={list}
        role="tablist"
        aria-orientation="vertical"
        aria-label={label}
        className="obj-tabs"
      >
        <span aria-hidden className="obj-sel" />
        {items.map((item, i) => {
          const isActive = i === active;
          return (
            <button
              key={item.title}
              ref={(node) => {
                tabs.current[i] = node;
              }}
              type="button"
              role="tab"
              id={`${id}-tab-${i}`}
              aria-selected={isActive}
              aria-controls={`${id}-panel-${i}`}
              tabIndex={isActive ? 0 : -1}
              onPointerEnter={onEnter(i)}
              onPointerLeave={onLeave}
              onClick={() => {
                window.clearTimeout(intent.current);
                setActive(i);
              }}
              onKeyDown={(event) => onKeyDown(event, i)}
              className="obj-tab"
            >
              <span className="obj-tab__title">{item.title}</span>
            </button>
          );
        })}
      </div>

      <div ref={stage} className="obj-stage" onPointerMove={onStageMove} onPointerLeave={onStageLeave}>
        <div className="obj-panels">
          {items.map((item, i) => (
            <div
              key={item.title}
              id={`${id}-panel-${i}`}
              role="tabpanel"
              aria-labelledby={`${id}-tab-${i}`}
              data-on={i === active}
              className="obj-panel"
            >
              {numeral ? (
                <span aria-hidden className="obj-panel__num t-fig">
                  {i + 1}
                </span>
              ) : null}
              {count ? (
                <p aria-hidden className="obj-panel__count t-fig">
                  <span className="text-accent">{i + 1}</span> / {total}
                </p>
              ) : null}
              <p aria-hidden className={`obj-panel__title t-h3 ${count ? "" : "!mt-0"}`}>
                {item.title}
              </p>
              <div className="obj-panel__body t-body">{item.body}</div>
            </div>
          ))}
        </div>

        <div
          aria-hidden
          className="obj-rail"
          data-walking={walking}
          style={{ "--n": total, "--dwell": `${DWELL_MS}ms` } as CSSProperties}
        >
          {items.map((item, i) => (
            <span key={item.title} data-on={i === active}>
              {/* Remounted on every change of row: that is what starts the
                  fill again, and it is cheaper than driving it from here. */}
              {walking && i === active ? <i key={cycle} /> : null}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
