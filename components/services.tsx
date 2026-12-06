"use client";

import Image from "next/image";
import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from "react";
import type { Dictionary } from "@/lib/i18n/dictionaries";

/**
 * The four practices, as four tabs.
 *
 * The section used to pin and turn one practice per screen of scroll. That
 * read well once and badly every time after: a reader who wants the data
 * practice had to scroll through three others to reach it, and on a phone
 * the pin ate four screens before the page moved on. Tabs cost one tap.
 *
 * What is deliberately true underneath:
 *   - all four panels are in the document at once, so every one of the
 *     twelve services is in the HTML a crawler receives. Only the open one
 *     is shown, with `hidden`, which is also what takes the other three out
 *     of the accessibility tree;
 *   - each heading is a real disclosure button that says whether its panel
 *     is open, and the arrow keys walk the set. That one piece of markup is
 *     honest in both shapes: a row of tabs on a desktop, a stack of
 *     accordions on a phone, where a four-across tab bar is a bad control;
 *   - nothing here depends on scroll position or on JavaScript for layout.
 *     Without JavaScript the first practice is shown, complete.
 *
 * Beside each practice is a diagram, not a photograph. A picture of a
 * warehouse does not tell anyone what Dynamics does with a purchase order;
 * the flow does, in four words and two arrows, and it is real text, so a
 * screen reader and a crawler get it too.
 */

/** The first two practices are platforms with marks of their own; the other
    two are disciplines, drawn on the same grid as the hero's glyphs. */
const LOGOS: (string | null)[] = [
  "/logos/dynamics-365.svg",
  "/logos/salesforce.svg",
  null,
  null,
];

export function Services({ services }: { services: Dictionary["services"] }) {
  const groups = services.groups;
  const total = groups.length;
  const [active, setActive] = useState(0);
  /* Only an accordion can be shut: see `pick`. It starts open, on the
     server and on the client alike, so nothing moves at hydration. */
  const [shut, setShut] = useState(false);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const panels = useRef<(HTMLDivElement | null)[]>([]);
  const board = useRef<HTMLDivElement | null>(null);
  const [ready, setReady] = useState(false);

  /**
   * The pane that marks the open practice, measured rather than drawn per
   * tab.
   *
   * Four headings each lighting their own square block meant the mark
   * vanished in one place and appeared in another, which reads as a flicker
   * rather than as a movement. One pane that slides from heading to heading
   * says the same thing and shows the reader where it went. It is a single
   * element whose position and size are four custom properties on the bar,
   * so moving it is a composited translate and nothing relays out.
   *
   * It only exists from a tablet up. Below that the bar is an accordion,
   * where the open panel sits under its own heading and there is nothing to
   * track. `ready` holds the transition off until the first measurement has
   * landed, so the pane does not fly in from the corner on load.
   */
  useEffect(() => {
    const bar = board.current;
    const tab = tabs.current[active];
    if (!bar || !tab) return;

    const place = () => {
      bar.style.setProperty("--sv-x", `${tab.offsetLeft}px`);
      bar.style.setProperty("--sv-y", `${tab.offsetTop}px`);
      bar.style.setProperty("--sv-w", `${tab.offsetWidth}px`);
      bar.style.setProperty("--sv-h", `${tab.offsetHeight}px`);
    };

    place();
    const frame = requestAnimationFrame(() => setReady(true));

    /* The headings are 1fr each, so any change of the bar's width moves
       all four. */
    const observer = new ResizeObserver(place);
    observer.observe(bar);

    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [active]);

  /**
   * The height of the longest panel, reserved for all four.
   *
   * Without it the section grows and shrinks as the reader moves along the
   * bar and everything below jumps with it. The four cannot simply share
   * one grid cell: a closed panel keeps its hidden attribute, which is what
   * holds it out of the accessibility tree, and the framework writes that
   * attribute as display:none !important in its base layer, where no later
   * rule reaches it. So each one is opened for the length of one
   * measurement and closed again. Nothing is painted in between: the
   * browser paints at the end of the task, and this loop never yields.
   *
   * Measured once the fonts have settled and again whenever the bar changes
   * width, which is the only thing that changes how the text wraps. Width
   * alone, because writing the height back would otherwise wake the
   * observer that measured it.
   */
  useEffect(() => {
    const bar = board.current;
    if (!bar) return;

    const wide = window.matchMedia("(min-width: 48rem)");
    let last = -1;

    const fit = () => {
      if (!wide.matches) {
        bar.style.removeProperty("--sv-min");
        last = -1;
        return;
      }

      bar.style.removeProperty("--sv-min");
      let tallest = 0;
      for (const panel of panels.current) {
        if (!panel) continue;
        const closed = panel.hidden;
        if (closed) panel.hidden = false;
        tallest = Math.max(tallest, panel.offsetHeight);
        if (closed) panel.hidden = true;
      }
      if (tallest > 0) bar.style.setProperty("--sv-min", `${Math.ceil(tallest)}px`);
    };

    /* A tab bar always has one practice open. If the reader shut the
       accordion on a phone and then turned the phone, or widened the
       window, the bar would otherwise come back with nothing in it. */
    const onWide = () => {
      if (wide.matches) setShut(false);
      fit();
    };

    fit();
    document.fonts?.ready.then(fit);

    const observer = new ResizeObserver(() => {
      const width = Math.round(bar.getBoundingClientRect().width);
      if (width === last) return;
      last = width;
      fit();
    });
    observer.observe(bar);
    wide.addEventListener("change", onWide);

    return () => {
      observer.disconnect();
      wide.removeEventListener("change", onWide);
    };
  }, []);

  const open = useCallback((i: number) => {
    setShut(false);
    setActive(i);
    tabs.current[i]?.focus();
  }, []);

  /**
   * Opening a practice from a tap, with the heading held still.
   *
   * On a phone the four units are a stack, so closing a tall panel above the
   * one you tapped pulls the whole page up and the heading leaves the screen
   * under your finger. Measure the heading, let React lay the page out, then
   * put the scroll back where it has to be for the heading not to have
   * moved. From a tablet up the headings are a row above the panel and never
   * move, so the correction is zero and this costs nothing.
   */
  const pick = (i: number) => {
    const node = tabs.current[i];
    const before = node?.getBoundingClientRect().top ?? 0;

    /* A phone shows an accordion, and the chevron on the open heading says
       it can be shut; it has to mean it. Tapping the open one closes it,
       which puts the four names on the screen at once for a reader who
       wants the list rather than one answer.

       From a tablet up the same markup is a tab bar, where one practice is
       always open and the chevron is not drawn: tapping the open heading
       there does nothing, which is what a tab does. */
    if (i === active) {
      if (window.matchMedia("(max-width: 47.99rem)").matches) setShut((was) => !was);
      return;
    }

    setShut(false);
    setActive(i);

    if (!node) return;
    requestAnimationFrame(() => {
      const shift = node.getBoundingClientRect().top - before;
      if (Math.abs(shift) < 1) return;
      /* html carries scroll-behavior: smooth, which would turn a correction
         into a lurch. Off for the one call, then back. */
      const root = document.documentElement;
      const was = root.style.scrollBehavior;
      root.style.scrollBehavior = "auto";
      window.scrollBy(0, shift);
      root.style.scrollBehavior = was;
    });
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const keys: Record<string, number> = {
      ArrowRight: active + 1,
      ArrowLeft: active - 1,
      Home: 0,
      End: total - 1,
    };
    const next = keys[event.key];
    if (next === undefined) return;
    event.preventDefault();
    open((next + total) % total);
  };

  return (
    <section id="services" data-nav="services" className="sv">
      <div className="shell">
        <p className="sv__kicker">{services.kicker}</p>
        <h2 className="t-h2 sv__title">{services.title}</h2>
        <p className="t-lede sv__lede">{services.lede}</p>

        <div ref={board} data-ready={ready} className="sv__board" onKeyDown={onKeyDown}>
          <span aria-hidden className="sv__pill" />

          {groups.map((group, i) => (
            <div key={group.tab} className="sv__unit">
              <button
                type="button"
                id={`services-tab-${i}`}
                aria-expanded={i === active && !shut}
                aria-controls={`services-panel-${i}`}
                ref={(node) => {
                  tabs.current[i] = node;
                }}
                onClick={() => pick(i)}
                className="sv__tab"
              >
                <Mark index={i} />
                <span className="sv__tab-label">{group.tab}</span>
                <Chevron />
              </button>

              <div
                ref={(node) => {
                  panels.current[i] = node;
                }}
                role="region"
                id={`services-panel-${i}`}
                aria-labelledby={`services-tab-${i}`}
                hidden={i !== active || shut}
                className="sv__panel"
              >
            <article className="sv__copy">
              <h3 className="sv__headline">{group.tab}</h3>
              <p className="sv__tagline">{group.headline}</p>
              <p className="sv__blurb">{group.blurb}</p>

              <ul className="sv__items">
                {group.items.map((item) => (
                  <li key={item.title} className="sv__item">
                    <Check />
                    <span className="sv__item-text">
                      <span className="sv__item-title">{item.title}</span>
                      <span className="sv__item-body">{item.body}</span>
                    </span>
                  </li>
                ))}
              </ul>

              <div className="sv__actions">
                <a href="#capabilities" className="btn btn-solid sv__cta">
                  {services.explore.replace("{name}", group.tab)}
                  <OpenArrow />
                </a>
              </div>
            </article>

            <div className="sv__stage">
              <p className="sv__flow-title">{group.flow.label}</p>

              {/* What goes in, what it runs on, what comes out. */}
              <div className="sv__flow">
                <ul className="sv__flow-col">
                  {group.flow.into.map((node) => (
                    <li key={node} className="sv__node">
                      {node}
                    </li>
                  ))}
                </ul>

                <FlowArrow />

                <div className="sv__hub">
                  <Mark index={i} />
                  <span>{group.flow.hub}</span>
                </div>

                <FlowArrow />

                <ul className="sv__flow-col">
                  {group.flow.out.map((node) => (
                    <li key={node} className="sv__node">
                      {node}
                    </li>
                  ))}
                </ul>
              </div>

              <p className="sv__steps-label">{services.stepsLabel}</p>

              {/* How the practice is delivered, in three stops. An ordered
                  list, because the order is the point. */}
              <ol className="sv__steps">
                {group.steps.map((step, k) => (
                  <li key={step} className="sv__step">
                    <span aria-hidden className="sv__step-num">
                      {k + 1}
                    </span>
                    <span className="sv__step-label">{step}</span>
                  </li>
                ))}
              </ol>

              <p className="sv__note">{services.note}</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function Mark({ index }: { index: number }) {
  const src = LOGOS[index % LOGOS.length];
  if (src) {
    return (
      <Image src={src} alt="" width={24} height={24} className="sv__mark sv__mark--logo" />
    );
  }

  const common = {
    "aria-hidden": true,
    focusable: "false" as const,
    viewBox: "0 0 24 24",
    className: "sv__mark",
  };

  /* ERP and supply chain: one plan, branching into the steps it becomes. */
  if (index % LOGOS.length === 2) {
    return (
      <svg {...common}>
        <rect x="9" y="2.8" width="6" height="4.6" rx="1.3" />
        <rect x="2.8" y="16.6" width="6" height="4.6" rx="1.3" />
        <rect x="15.2" y="16.6" width="6" height="4.6" rx="1.3" />
        <path d="M12 7.4v3.3M5.8 16.6v-2.6h12.4v2.6M12 11v3" />
      </svg>
    );
  }

  /* Data and integrations: the store everything else refers back to. */
  return (
    <svg {...common}>
      <ellipse cx="12" cy="6.1" rx="7.1" ry="3.2" />
      <path d="M4.9 6.1v11.8c0 1.77 3.18 3.2 7.1 3.2s7.1-1.43 7.1-3.2V6.1" />
      <path d="M4.9 12c0 1.77 3.18 3.2 7.1 3.2s7.1-1.43 7.1-3.2" />
    </svg>
  );
}

function Check() {
  return (
    <svg aria-hidden focusable="false" viewBox="0 0 24 24" className="sv__check">
      <circle cx="12" cy="12" r="9.2" />
      <path d="m8.2 12.3 2.6 2.6 5-5.4" />
    </svg>
  );
}

function Chevron() {
  return (
    <svg aria-hidden focusable="false" viewBox="0 0 24 24" className="sv__chevron">
      <path d="m7 10 5 5 5-5" />
    </svg>
  );
}

function FlowArrow() {
  return (
    <svg aria-hidden focusable="false" viewBox="0 0 24 24" className="sv__flow-arrow">
      <path d="M4 12h14M13 7l5 5-5 5" />
    </svg>
  );
}

function OpenArrow() {
  return (
    <svg aria-hidden focusable="false" viewBox="0 0 24 24" className="sv__cta-arrow">
      <path d="M8 16 16 8M9.5 8H16v6.5" />
    </svg>
  );
}
