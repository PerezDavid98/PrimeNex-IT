"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import type { Dictionary } from "@/lib/i18n/dictionaries";
import { SectionHeading } from "./ui/section-heading";

/** Long enough that sweeping the pointer across the list on the way to the
    panel does not flick through every objective it crosses; short enough
    that resting on one feels immediate. */
const INTENT_MS = 90;

export function About({ about }: { about: Dictionary["about"] }) {
  const count = about.objectives.length;
  const [active, setActive] = useState(0);

  const list = useRef<HTMLDivElement>(null);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const intent = useRef(0);
  const stage = useRef<HTMLDivElement>(null);
  const frame = useRef(0);
  const pointer = useRef({ x: 0, y: 0, gx: 70, gy: 0 });

  /* The selector is one pane of glass that travels to whichever objective
     is open, measured from the row itself so it follows wrapping titles at
     any width. Written to custom properties: a resize costs no render. */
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

  /* Hover opens. The client's words: it should open by itself when the
     pointer passes over it, not wait to be selected, because a row you have
     to click with a plus at the end reads as "add another one". Touch and
     keyboard still open by tap, click and arrow keys. */
  const onEnter = (i: number) => (event: PointerEvent<HTMLButtonElement>) => {
    if (event.pointerType !== "mouse") return;
    window.clearTimeout(intent.current);
    intent.current = window.setTimeout(() => setActive(i), INTENT_MS);
  };

  const onLeave = () => window.clearTimeout(intent.current);

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>, i: number) => {
    let next = -1;
    if (event.key === "ArrowDown" || event.key === "ArrowRight") next = (i + 1) % count;
    else if (event.key === "ArrowUp" || event.key === "ArrowLeft") next = (i - 1 + count) % count;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = count - 1;
    if (next < 0) return;
    event.preventDefault();
    setActive(next);
    tabs.current[next]?.focus();
  };

  /* The panel leans toward the pointer and its light follows it: tilt,
     glare and the parallax of the numeral all read from four custom
     properties written once per frame. Mouse only, and the CSS only uses
     them when motion is welcome. */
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
    <section id="about" className="scroll-mt-20 py-16 md:py-24">
      <div className="shell">
        <SectionHeading title={about.title} />

        {/* Mission and vision: two panes of the same glass. */}
        <div className="mt-12 grid gap-5 md:mt-16 lg:grid-cols-2 lg:gap-6">
          {[
            { label: about.missionLabel, body: about.mission },
            { label: about.visionLabel, body: about.vision },
          ].map((block) => (
            <div key={block.label} className="about-card">
              <h3 className="t-h3">{block.label}</h3>
              <p className="t-body mt-4 max-w-[60ch]">{block.body}</p>
            </div>
          ))}
        </div>

        <div className="mt-16 md:mt-24">
          <div className="rule-entry grid gap-x-12 gap-y-3 pt-5 lg:grid-cols-[18rem_1fr]">
            <h3 className="t-h3">{about.objectivesLabel}</h3>
            <p className="t-body text-[0.9375rem]">{about.objectivesLede}</p>
          </div>

          <div className="mt-8 grid gap-5 lg:mt-10 lg:grid-cols-[minmax(0,25rem)_1fr] lg:gap-8">
            {/* A vertical tab list: the objectives are the tabs, and the
                panel beside them shows the one under the pointer. */}
            <div
              ref={list}
              role="tablist"
              aria-orientation="vertical"
              aria-label={about.objectivesLabel}
              className="obj-tabs"
            >
              <span aria-hidden className="obj-sel" />
              {about.objectives.map((objective, i) => {
                const isActive = i === active;
                return (
                  <button
                    key={objective.title}
                    ref={(node) => {
                      tabs.current[i] = node;
                    }}
                    type="button"
                    role="tab"
                    id={`objective-tab-${i}`}
                    aria-selected={isActive}
                    aria-controls={`objective-${i}`}
                    tabIndex={isActive ? 0 : -1}
                    onPointerEnter={onEnter(i)}
                    onPointerLeave={onLeave}
                    onClick={() => setActive(i)}
                    onKeyDown={(event) => onKeyDown(event, i)}
                    className="obj-tab"
                  >
                    <span className="obj-tab__n t-fig">{i + 1}</span>
                    <span className="obj-tab__title">{objective.title}</span>
                  </button>
                );
              })}
            </div>

            <div
              ref={stage}
              className="obj-stage"
              onPointerMove={onStageMove}
              onPointerLeave={onStageLeave}
            >
              {/* Every panel is in the page at once, stacked in one cell, so
                  the panel is always as tall as the longest objective and
                  changing objective can never move the page. */}
              <div className="obj-panels">
                {about.objectives.map((objective, i) => (
                  <div
                    key={objective.title}
                    id={`objective-${i}`}
                    role="tabpanel"
                    aria-labelledby={`objective-tab-${i}`}
                    data-on={i === active}
                    className="obj-panel"
                  >
                    <span aria-hidden className="obj-panel__num t-fig">
                      {i + 1}
                    </span>
                    <p aria-hidden className="obj-panel__count t-fig">
                      <span className="text-accent">{i + 1}</span> / {count}
                    </p>
                    <p aria-hidden className="obj-panel__title t-h3">
                      {objective.title}
                    </p>
                    <p className="obj-panel__body t-body">{objective.body}</p>
                  </div>
                ))}
              </div>

              <div aria-hidden className="obj-rail" style={{ "--n": count, "--i": active } as CSSProperties}>
                {about.objectives.map((objective, i) => (
                  <span key={objective.title} data-on={i === active} />
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* The commitment, set as a printed pull quote. */}
        <blockquote className="rule-head mt-16 pt-8 md:mt-24">
          <p className="t-h2 max-w-[46rem] italic">{about.commitment}</p>
        </blockquote>
      </div>
    </section>
  );
}
