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
  className = "",
}: {
  id: string;
  label: string;
  items: HoverTabItem[];
  /** A poster-sized outlined figure behind the panel's text. */
  numeral?: boolean;
  /** "3 / 5" above the panel's title. */
  count?: boolean;
  className?: string;
}) {
  const total = items.length;
  const [active, setActive] = useState(0);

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
    <div className={`htabs ${className}`}>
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

        <div aria-hidden className="obj-rail" style={{ "--n": total } as CSSProperties}>
          {items.map((item, i) => (
            <span key={item.title} data-on={i === active} />
          ))}
        </div>
      </div>
    </div>
  );
}
