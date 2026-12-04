"use client";

import Image from "next/image";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { PointerLight } from "./pointer-light";
import { Tilt } from "./tilt";

export type StoryChip = { name: string; logo?: string };

export type StoryStep = {
  /** The step's name on the rail, the frame's spine and its caption. */
  label: string;
  title: string;
  /** One line under the title. */
  kicker: string;
  points?: string[];
  chips?: StoryChip[];
  photo: { src: string; position: string };
  /** Marks floated over the open photograph. Decorative. */
  marks?: string[];
};

/** Steps of scroll, in units of --step: a beat on the lineup before the
    first step opens, one per step, and a beat after the last. */
const LEAD = 0.35;
const CLOSE = 0.6;

type Phase = "pre" | "focus" | "closing";

const pad = (n: number) => String(n).padStart(2, "0");

/**
 * A section read like a book rather than a long page: it pins, and the
 * scroll turns its steps one at a time. The text column shows one step; the
 * frame beside it opens that step's picture out of a lineup of all of them.
 *
 * The same machinery as the statement, kept honest the same way:
 *   - the pin is position: sticky over a spacer, so the page scrolls exactly
 *     as far as it would anyway and nothing takes the wheel;
 *   - progress is one custom property written inside an animation frame,
 *     only while the section is on screen; React renders only when the step
 *     changes;
 *   - every step's text is in the document at once, stacked in one cell, so
 *     a crawler and a screen reader get all of it and changing step never
 *     moves the page;
 *   - reduced motion gets no pin and no spacer: every step as a plain list.
 */
export function ScrollStory({
  id,
  title,
  lede,
  railLabel,
  steps,
  sizes = "(min-width: 1024px) 34rem, 100vw",
}: {
  id: string;
  title: string;
  lede?: string;
  railLabel: string;
  steps: StoryStep[];
  sizes?: string;
}) {
  const count = steps.length;
  const total = LEAD + count + CLOSE;

  const section = useRef<HTMLElement>(null);
  const pin = useRef<HTMLDivElement>(null);
  const runway = useRef<HTMLDivElement>(null);

  /* -1 on the lineup before the first step, then 0..count-1, then count. */
  const [stage, setStage] = useState(-1);
  const [preview, setPreview] = useState<number | null>(null);
  const [near, setNear] = useState(false);

  const shown = preview ?? stage;
  const phase: Phase = shown >= 0 && shown < count ? "focus" : shown >= count ? "closing" : "pre";
  /* The text column always has a step to show. */
  const active = Math.min(count - 1, Math.max(0, shown));

  useEffect(() => {
    const node = section.current;
    const sticky = pin.current;
    const spacer = runway.current;
    if (!node || !sticky || !spacer) return;

    const still = window.matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;
    let span = 1;
    let top = 0;
    let listening = false;
    let current = -1;

    const measure = () => {
      span = spacer.offsetHeight || 1;
      top = parseFloat(getComputedStyle(sticky).top) || 0;
    };

    const paint = () => {
      frame = 0;
      const p = Math.min(1, Math.max(0, (top - node.getBoundingClientRect().top) / span));
      const s = p * total;
      node.style.setProperty("--s", s.toFixed(4));
      const next = s < LEAD ? -1 : Math.min(count, Math.floor(s - LEAD));
      if (next !== current) {
        current = next;
        setStage(next);
        setPreview(null);
      }
    };

    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(paint);
    };

    const onResize = () => {
      measure();
      schedule();
    };

    const listen = (on: boolean) => {
      if (on === listening) return;
      listening = on;
      if (on) {
        measure();
        window.addEventListener("scroll", schedule, { passive: true });
        window.addEventListener("resize", onResize, { passive: true });
        schedule();
        return;
      }
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", onResize);
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
    };

    const observer = new IntersectionObserver(
      ([entry]) => {
        node.dataset.inview = entry.isIntersecting ? "true" : "false";
        if (still.matches) return;
        if (!entry.isIntersecting && listening) paint();
        listen(entry.isIntersecting);
      },
      { rootMargin: "20% 0px" },
    );
    observer.observe(node);

    const onMotion = () => {
      if (still.matches) {
        listen(false);
        node.style.removeProperty("--s");
        current = -1;
        setStage(-1);
      } else if (node.dataset.inview === "true") {
        listen(true);
      }
    };
    still.addEventListener("change", onMotion);

    return () => {
      observer.disconnect();
      still.removeEventListener("change", onMotion);
      listen(false);
    };
  }, [count, total]);

  /* The photographs are fetched once the reader is within a screen. */
  useEffect(() => {
    const node = section.current;
    if (!node) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        setNear(true);
        observer.disconnect();
      },
      { rootMargin: "100% 0px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  /** Scroll to the point where step i is open: where the rail's fragment
      links land without JavaScript. */
  const jump = useCallback(
    (i: number) => {
      const node = section.current;
      const sticky = pin.current;
      const spacer = runway.current;
      if (!node || !sticky || !spacer || !spacer.offsetHeight) return;
      const top = parseFloat(getComputedStyle(sticky).top) || 0;
      const y =
        node.getBoundingClientRect().top +
        window.scrollY -
        top +
        ((LEAD + i + 0.45) / total) * spacer.offsetHeight;
      window.scrollTo({ top: Math.round(y), behavior: "smooth" });
    },
    [total],
  );

  /* Move, not enter: the rail is pinned, so a cursor parked where it lands
     would otherwise "enter" a stop without the reader doing anything. */
  const pointerOn = (i: number) => (event: ReactPointerEvent) => {
    if (event.pointerType === "mouse" && preview !== i) setPreview(i);
  };
  const pointerOff = (event: ReactPointerEvent) => {
    if (event.pointerType === "mouse") setPreview(null);
  };

  const layerPos = (i: number) => (phase !== "focus" ? "slot" : shown === i ? "on" : "off");

  return (
    <section
      ref={section}
      id={id}
      aria-labelledby={`${id}-title`}
      data-phase={phase}
      className="story"
      style={{ "--lead": LEAD, "--total": total, "--n": count } as CSSProperties}
    >
      {steps.map((_, i) => (
        <span
          key={i}
          id={`${id}-${i + 1}`}
          aria-hidden
          className="story__anchor"
          style={{ "--k": i } as CSSProperties}
        />
      ))}

      <div ref={pin} className="story__pin">
        <div className="shell story__grid">
          <div className="story__copy">
            <div className="story__head">
              <h2 id={`${id}-title`} className="story__title">
                {title}
              </h2>
              {lede ? <p className="story__lede">{lede}</p> : null}
            </div>

            <div className="story__panels">
              {steps.map((step, i) => (
                <article
                  key={step.label}
                  data-on={active === i ? "true" : "false"}
                  className="story__panel"
                >
                  <p aria-hidden className="story__count t-fig">
                    <span>{pad(i + 1)}</span> / {pad(count)}
                  </p>
                  <h3 className="story__step-title">{step.title}</h3>
                  <p className="story__kicker">{step.kicker}</p>
                  {step.points?.length ? (
                    <ul className="story__points">
                      {step.points.map((point, k) => (
                        <li key={point} style={{ "--i": k } as CSSProperties}>
                          {point}
                        </li>
                      ))}
                    </ul>
                  ) : null}
                  {step.chips?.length ? (
                    <ul className="story__chips">
                      {step.chips.map((chip, k) => (
                        <li key={chip.name} className="story__chip" style={{ "--i": k } as CSSProperties}>
                          {chip.logo ? (
                            /* eslint-disable-next-line @next/next/no-img-element */
                            <img src={chip.logo} alt="" width={18} height={18} loading="lazy" decoding="async" />
                          ) : (
                            <span aria-hidden className="story__chip-dot" />
                          )}
                          {chip.name}
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </article>
              ))}
            </div>

            <ol className="story__rail" aria-label={railLabel} data-many={count > 5 ? "true" : undefined}>
              {steps.map((step, i) => (
                <li key={step.label} style={{ "--k": i } as CSSProperties}>
                  <a
                    href={`#${id}-${i + 1}`}
                    aria-current={active === i && phase === "focus" ? "step" : undefined}
                    data-on={shown === i ? "true" : undefined}
                    className="story__stop"
                    onClick={(event) => {
                      event.preventDefault();
                      jump(i);
                    }}
                    onPointerMove={pointerOn(i)}
                    onPointerLeave={pointerOff}
                    onFocus={(event) => {
                      if (event.currentTarget.matches(":focus-visible")) setPreview(i);
                    }}
                    onBlur={() => setPreview(null)}
                  >
                    <span className="story__stop-label">{step.label}</span>
                  </a>
                </li>
              ))}
            </ol>
          </div>

          <div className="story__stage" aria-hidden>
            <div className="story__bloom" />
            <Tilt className="story__tilt">
              <PointerLight className="story__frame">
                <div className="story__bezel" />
                <div className="story__plate">
                  {steps.map((step, i) => (
                    <div
                      key={step.label}
                      data-pos={layerPos(i)}
                      className="story__layer"
                      style={{ "--k": i } as CSSProperties}
                    >
                      <div className="story__media">
                        {near ? (
                          <Image
                            src={step.photo.src}
                            alt=""
                            fill
                            loading="lazy"
                            sizes={sizes}
                            className="story__img"
                            style={{ objectPosition: step.photo.position }}
                            onLoad={(event) => {
                              event.currentTarget.dataset.loaded = "true";
                            }}
                          />
                        ) : null}
                      </div>
                      {step.marks?.length ? (
                        <div className="story__marks">
                          {step.marks.map((src, k) => (
                            <span key={src} className="story__mark" style={{ "--i": k } as CSSProperties}>
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img src={src} alt="" width={36} height={36} loading="lazy" decoding="async" draggable={false} />
                            </span>
                          ))}
                        </div>
                      ) : null}
                      <span className="story__spine">{step.label}</span>
                    </div>
                  ))}
                  <div key={`${phase}${shown}`} className="story__sheen" />
                </div>
                <div className="story__glare" />
                <div key={phase === "focus" ? shown : "rest"} className="story__reticle">
                  <i />
                  <i />
                  <i />
                  <i />
                </div>
                <div className="story__tag">
                  <span className="story__dot" />
                  {phase === "focus" ? (
                    <span key={shown} className="story__tag-text">
                      {steps[shown]?.label}
                    </span>
                  ) : null}
                </div>
              </PointerLight>
            </Tilt>
          </div>
        </div>
      </div>

      <div ref={runway} className="story__runway" aria-hidden />
    </section>
  );
}
