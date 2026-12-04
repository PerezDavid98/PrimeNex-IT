"use client";

import Image from "next/image";
import {
  Fragment,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import type { Dictionary } from "@/lib/i18n/dictionaries";
import { PointerLight } from "./ui/pointer-light";
import { Tilt } from "./ui/tilt";

/**
 * The statement, read as a diagnosis.
 *
 * The sentence names five places an ERP fault actually lives. They are the
 * suspects, so the section treats them that way: the paragraph pins, and as
 * the reader scrolls each noun is lit in turn while the frame beside it steps
 * that suspect out of a lineup of five. After the fifth the lineup closes
 * again and the end of the paragraph, the part about the work, comes into
 * focus.
 *
 * What is deliberately true underneath the motion:
 *   - the paragraph is one <p> of real, complete text in every locale, so a
 *     crawler and a screen reader get a sentence, not five fragments. The
 *     nouns are marked in the dictionary as [noun] and become spans here;
 *   - the pin is position: sticky over a spacer. Nothing hijacks the wheel:
 *     the page scrolls exactly as far as it always would;
 *   - scroll progress is one custom property written inside an animation
 *     frame, and only while the section is on screen. React renders again
 *     only when the lit noun changes;
 *   - the layout is decided by media queries, never by JavaScript, so the
 *     server renders the same height the client ends up with. Reduced motion
 *     gets no pin and no spacer at all: the nouns marked, the five images as
 *     one still composite.
 *
 * The photographs are decorative. Every noun is in the sentence, so the frame
 * is aria-hidden and its images carry empty alt text. They are mounted once
 * the reader is within a screen of the section rather than with the page: a
 * desktop browser's own lazy loading reaches thousands of pixels ahead, far
 * enough to fetch all three on arrival for a visitor who may never scroll here.
 */

/** Steps of scroll, in units of --step: a beat before the first noun, one
    per noun, and room to read the ending while it is still pinned. */
const LEAD = 0.35;
const CLOSE = 0.9;

type Media =
  | { kind: "photo"; src: string; position: string }
  | { kind: "config" | "security" };

/**
 * Chosen for what each picture shows, not for its file name.
 *
 * A business process is people moving goods through a building, and the
 * warehouse floor is exactly that. Master data is the record everything else
 * refers to, and the shelf of bound files is a record in its oldest form. An
 * integration is two systems agreeing on a mapping: the bottom of the patch
 * panel is literally a table of "F08/E13-18 TO G07" labels, which is why this
 * frame is cropped there rather than on the cables the practices tile shows.
 *
 * A configuration and a security role have no physical analogue a camera can
 * find. They live on a screen, so they are drawn as screens: a parameter sheet
 * with one switch that will not settle, and a privilege grid with one cell
 * empty where it should not be.
 */
const MEDIA: Media[] = [
  { kind: "config" },
  { kind: "photo", src: "/img/supply-chain.jpg", position: "47% 50%" },
  { kind: "security" },
  { kind: "photo", src: "/img/records.jpg", position: "50% 44%" },
  { kind: "photo", src: "/img/integration.jpg", position: "74% 92%" },
];

const COUNT = MEDIA.length;
const TOTAL = LEAD + COUNT + CLOSE;

/** "Son una [configuración], un [proceso]..." into the text runs and the nouns. */
function parse(body: string) {
  const parts = body.split(/\[([^\]]+)\]/);
  return {
    texts: parts.filter((_, i) => i % 2 === 0),
    nouns: parts.filter((_, i) => i % 2 === 1),
  };
}

/** "，一个..." into "，" and "一个...": the punctuation that has to stay on
    the noun's line, and the run of text after it. */
function split(text: string) {
  const glue = /^[,.;:!?»”’)、，。；：！？）]*/.exec(text)?.[0] ?? "";
  return [glue, text.slice(glue.length)] as const;
}

/** A label at the start of a line, in sentence case. A no-op in Chinese. */
function label(noun: string) {
  return noun.charAt(0).toUpperCase() + noun.slice(1);
}

type Phase = "pre" | "focus" | "closing";

export function Statement({ statement }: { statement: Dictionary["statement"] }) {
  const { texts, nouns } = useMemo(() => parse(statement.body), [statement.body]);

  const section = useRef<HTMLElement>(null);
  const pin = useRef<HTMLDivElement>(null);
  const runway = useRef<HTMLDivElement>(null);

  /* -1 before the first noun, 0..4 while one is lit, 5 once all five are. */
  const [stage, setStage] = useState(-1);
  /* A noun under the pointer, or a rail stop under keyboard focus. */
  const [preview, setPreview] = useState<number | null>(null);
  /* The reader is within a screen of the section: time to fetch the photographs. */
  const [near, setNear] = useState(false);

  const shown = preview ?? stage;
  const phase: Phase =
    shown >= 0 && shown < COUNT ? "focus" : shown >= COUNT ? "closing" : "pre";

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

    /* Read first, then write: the rect is clean at the start of a frame, and
       the one property written afterwards only restyles, never relayouts. */
    const paint = () => {
      frame = 0;
      const p = Math.min(1, Math.max(0, (top - node.getBoundingClientRect().top) / span));
      const s = p * TOTAL;
      node.style.setProperty("--s", s.toFixed(4));
      const next = s < LEAD ? -1 : Math.min(COUNT, Math.floor(s - LEAD));
      if (next !== current) {
        current = next;
        setStage(next);
        /* Scrolling outranks a preview: the reader moved the page, so the
           page follows the reader. */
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
      /* Cleared as well as cancelled: schedule() reads this handle to decide
         whether a frame is pending, and a stale one would silence it. */
      frame = 0;
    };

    const observer = new IntersectionObserver(
      ([entry]) => {
        node.dataset.inview = entry.isIntersecting ? "true" : "false";
        if (still.matches) return;
        /* One last exact reading on the way out, so a fast fling never leaves
           the section frozen half way through when it comes back. */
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
  }, []);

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

  /** Scroll the page to the point where noun i is lit. The same place the
      rail's own fragment links land without JavaScript. */
  const jump = useCallback((i: number) => {
    const node = section.current;
    const sticky = pin.current;
    const spacer = runway.current;
    if (!node || !sticky || !spacer || !spacer.offsetHeight) return;
    const top = parseFloat(getComputedStyle(sticky).top) || 0;
    const y =
      node.getBoundingClientRect().top +
      window.scrollY -
      top +
      ((LEAD + i + 0.45) / TOTAL) * spacer.offsetHeight;
    window.scrollTo({ top: Math.round(y), behavior: "smooth" });
  }, []);

  /* Move, not enter: the paragraph is pinned while the page scrolls under a
     still cursor, and a noun sliding beneath it is not the reader pointing. */
  const pointerOn = (i: number) => (event: ReactPointerEvent) => {
    if (event.pointerType === "mouse" && preview !== i) setPreview(i);
  };
  const pointerOff = (event: ReactPointerEvent) => {
    if (event.pointerType === "mouse") setPreview(null);
  };

  const nounState = (i: number) => (shown === i ? "on" : stage > i ? "past" : "idle");
  const layerPos = (i: number) => (phase !== "focus" ? "slot" : shown === i ? "on" : "off");

  return (
    <section
      ref={section}
      aria-labelledby="statement-title"
      data-phase={phase}
      data-preview={preview === null ? undefined : "true"}
      className="stmt night"
      style={{ "--lead": LEAD, "--total": TOTAL } as CSSProperties}
    >
      {/* Where the rail's links land when JavaScript is not there to scroll. */}
      {nouns.slice(0, COUNT).map((_, i) => (
        <span
          key={i}
          id={`statement-${i + 1}`}
          aria-hidden
          className="stmt__anchor"
          style={{ "--k": i } as CSSProperties}
        />
      ))}

      <div ref={pin} className="stmt__pin">
        <div className="shell stmt__grid">
          <div className="stmt__copy">
            <h2 id="statement-title" className="stmt__label t-h4">
              {statement.label}
            </h2>

            <p className="stmt__text">
              {texts[0]}
              {nouns.map((noun, i) => {
                const [glue, rest] = split(texts[i + 1] ?? "");
                return (
                  <Fragment key={i}>
                    <span className="stmt__glue">
                      <span
                        data-i={i}
                        data-state={i < COUNT ? nounState(i) : undefined}
                        className="stmt__noun"
                        style={{ "--k": i } as CSSProperties}
                        onPointerMove={i < COUNT ? pointerOn(i) : undefined}
                        onPointerLeave={i < COUNT ? pointerOff : undefined}
                        onClick={i < COUNT ? () => jump(i) : undefined}
                      >
                        {noun}
                      </span>
                      {glue}
                    </span>
                    {i < nouns.length - 1 ? rest : <span className="stmt__tail">{rest}</span>}
                  </Fragment>
                );
              })}
            </p>

            {/* The rail: five segments on one hairline, filled by the scroll
                itself rather than by the index, so a half-read noun shows a
                half-filled segment. Each stop is a real link to the place in
                the page where its noun is lit. */}
            <ol className="stmt__rail" aria-label={statement.causes}>
              {nouns.slice(0, COUNT).map((noun, i) => (
                <li key={i} style={{ "--k": i } as CSSProperties}>
                  <a
                    href={`#statement-${i + 1}`}
                    aria-current={stage === i ? "step" : undefined}
                    data-on={shown === i ? "true" : undefined}
                    className="stmt__stop"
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
                    <span className="stmt__stop-label">{label(noun)}</span>
                  </a>
                </li>
              ))}
            </ol>
          </div>

          <div className="stmt__stage" aria-hidden>
            <div className="stmt__bloom" data-shown={phase === "focus" ? shown : undefined} />
            <Tilt className="stmt__tilt">
              <PointerLight className="stmt__frame">
                <div className="stmt__bezel" />
                <div className="stmt__plate">
                  {MEDIA.map((media, i) => (
                    <div
                      key={i}
                      data-i={i}
                      data-pos={layerPos(i)}
                      className="stmt__layer"
                      style={{ "--k": i } as CSSProperties}
                    >
                      <div className="stmt__media">
                        {media.kind === "photo" ? (
                          near ? (
                            <Image
                              src={media.src}
                              alt=""
                              fill
                              loading="lazy"
                              /* The frame is a column on a desktop and the full
                                 measure on anything narrower; the 8% the photo
                                 is overscanned for parallax is in the figure. */
                              sizes="(min-width: 1024px) 36rem, 100vw"
                              className="stmt__img"
                              style={{ objectPosition: media.position, transformOrigin: media.position }}
                              onLoad={(event) => {
                                event.currentTarget.dataset.loaded = "true";
                              }}
                            />
                          ) : null
                        ) : media.kind === "config" ? (
                          <ConfigSheet />
                        ) : (
                          <PrivilegeGrid />
                        )}
                      </div>
                      <span className="stmt__spine">{label(nouns[i] ?? "")}</span>
                    </div>
                  ))}
                  {/* Light crossing the glass as the picture behind it
                      changes. Keyed, so it plays once per change. */}
                  <div key={`${phase}${shown}`} className="stmt__sheen" />
                </div>
                <div className="stmt__glare" />
                {/* Keyed by the suspect, so the corners lock on afresh to each. */}
                <div key={phase === "focus" ? shown : "rest"} className="stmt__reticle">
                  <i />
                  <i />
                  <i />
                  <i />
                </div>
                <div className="stmt__chip">
                  <span className="stmt__dot" />
                  {phase === "focus" ? (
                    <span key={shown} className="stmt__chip-text">
                      {label(nouns[shown] ?? "")}
                    </span>
                  ) : null}
                </div>
              </PointerLight>
            </Tilt>
          </div>
        </div>
      </div>

      <div ref={runway} className="stmt__runway" aria-hidden />
    </section>
  );
}

/* ---------------------------------------------------------------------------
   The two drawn frames. Both are a sheet of dark glass in a dark room, lit
   from the upper left, with a second sheet out of focus behind it so the
   camera has something to not be looking at. One element in each is the
   suspect, and it is the only thing in the frame that moves.
   ------------------------------------------------------------------------- */

const INK = "#f1f3f5";
const ACCENT = "#6cbcd6";

function Room({ id, children }: { id: string; children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 400 500"
      preserveAspectRatio="xMidYMid slice"
      className="stmt__svg"
      focusable="false"
    >
      <defs>
        <radialGradient id={`${id}-light`} cx="18%" cy="10%" r="95%">
          <stop offset="0" stopColor={ACCENT} stopOpacity="0.3" />
          <stop offset="0.5" stopColor={ACCENT} stopOpacity="0.06" />
          <stop offset="1" stopColor={ACCENT} stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${id}-sheet`} x1="0" y1="0" x2="0.3" y2="1">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0.1" />
          <stop offset="1" stopColor="#ffffff" stopOpacity="0.025" />
        </linearGradient>
        <linearGradient id={`${id}-edge`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0.55" />
          <stop offset="0.35" stopColor="#ffffff" stopOpacity="0.08" />
          <stop offset="1" stopColor={ACCENT} stopOpacity="0.25" />
        </linearGradient>
        <filter id={`${id}-soft`} x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="6" />
        </filter>
      </defs>
      <rect width="400" height="500" fill="#0f1114" />
      <rect width="400" height="500" fill={`url(#${id}-light)`} />
      {/* The sheet behind, out of focus. */}
      <g filter={`url(#${id}-soft)`} opacity="0.5" transform="translate(238 18) rotate(6)">
        <rect width="200" height="150" rx="16" fill={`url(#${id}-sheet)`} stroke="#ffffff" strokeOpacity="0.12" />
        <rect x="20" y="22" width="90" height="9" rx="4.5" fill={INK} fillOpacity="0.4" />
        <rect x="20" y="52" width="150" height="7" rx="3.5" fill={INK} fillOpacity="0.16" />
        <rect x="20" y="74" width="120" height="7" rx="3.5" fill={INK} fillOpacity="0.16" />
        <rect x="20" y="96" width="136" height="7" rx="3.5" fill={INK} fillOpacity="0.16" />
      </g>
      <g transform="translate(44 74) rotate(-3.5)">
        <rect width="312" height="372" rx="22" fill={`url(#${id}-sheet)`} />
        <rect
          x="0.5"
          y="0.5"
          width="311"
          height="371"
          rx="21.5"
          fill="none"
          stroke={`url(#${id}-edge)`}
        />
        {children}
      </g>
    </svg>
  );
}

/** A label: a bright line for the name and a dim one under it. */
function Lines({ y, w, sub }: { y: number; w: number; sub: number }) {
  return (
    <>
      <rect x="24" y={y} width={w} height="8" rx="4" fill={INK} fillOpacity="0.5" />
      <rect x="24" y={y + 15} width={sub} height="6" rx="3" fill={INK} fillOpacity="0.16" />
    </>
  );
}

function Hex({ x, y }: { x: number; y: number }) {
  return (
    <path
      d={`M${x + 10} ${y} L${x + 18.7} ${y + 5} L${x + 18.7} ${y + 15} L${x + 10} ${y + 20} L${x + 1.3} ${y + 15} L${x + 1.3} ${y + 5} Z`}
      fill="none"
      stroke={ACCENT}
      strokeWidth="1.6"
    />
  );
}

function ConfigSheet() {
  const rows = [
    { w: 118, sub: 74 },
    { w: 92, sub: 58 },
    { w: 134, sub: 88 },
    { w: 80, sub: 52 },
    { w: 108, sub: 66 },
    { w: 98, sub: 60 },
  ];
  const y0 = 86;
  const pitch = 46;

  return (
    <Room id="stmt-cfg">
      <Hex x={24} y={24} />
      <rect x="54" y="25" width="120" height="10" rx="5" fill={INK} fillOpacity="0.78" />
      <rect x="54" y="41" width="78" height="6" rx="3" fill={INK} fillOpacity="0.22" />
      <rect x="230" y="25" width="58" height="20" rx="10" fill={ACCENT} fillOpacity="0.12" stroke={ACCENT} strokeOpacity="0.45" />
      <circle cx="243" cy="35" r="3" fill={ACCENT} />
      <rect x="252" y="32" width="26" height="6" rx="3" fill={ACCENT} fillOpacity="0.55" />

      {rows.map((row, r) => {
        const y = y0 + r * pitch;
        return (
          <g key={r}>
            <Lines y={y} w={row.w} sub={row.sub} />
            {r < rows.length - 1 ? (
              <rect x="24" y={y + 34} width="264" height="1" fill="#ffffff" fillOpacity="0.07" />
            ) : null}
          </g>
        );
      })}

      {/* Row 1: on. */}
      <rect x="244" y={y0 - 2} width="44" height="24" rx="12" fill={ACCENT} fillOpacity="0.85" />
      <circle cx="276" cy={y0 + 10} r="9" fill={INK} />
      {/* Row 2: off. */}
      <rect x="244.5" y={y0 + pitch - 1.5} width="43" height="23" rx="11.5" fill="#ffffff" fillOpacity="0.04" stroke="#ffffff" strokeOpacity="0.22" />
      <circle cx="256" cy={y0 + pitch + 10} r="8" fill={INK} fillOpacity="0.45" />
      {/* Row 3: the suspect, a switch that will not settle. */}
      <g className="stmt__suspect">
        <rect className="stmt__halo" x="236" y={y0 + 2 * pitch - 10} width="60" height="40" rx="20" fill="none" stroke={ACCENT} strokeWidth="1.5" />
        <rect x="244" y={y0 + 2 * pitch - 2} width="44" height="24" rx="12" fill="#ffffff" fillOpacity="0.06" stroke={ACCENT} strokeOpacity="0.9" />
        <rect className="stmt__flip-fill" x="244" y={y0 + 2 * pitch - 2} width="44" height="24" rx="12" fill={ACCENT} />
        <circle className="stmt__flip-knob" cx="256" cy={y0 + 2 * pitch + 10} r="9" fill={INK} />
      </g>
      {/* Row 4: a segmented choice. */}
      {[0, 1, 2].map((s) => (
        <rect
          key={s}
          x={212 + s * 26}
          y={y0 + 3 * pitch - 1}
          width="24"
          height="22"
          rx="6"
          fill={s === 1 ? ACCENT : "#ffffff"}
          fillOpacity={s === 1 ? 0.8 : 0.05}
          stroke="#ffffff"
          strokeOpacity={s === 1 ? 0 : 0.18}
        />
      ))}
      {/* Row 5: a threshold. */}
      <rect x="206" y={y0 + 4 * pitch + 9} width="82" height="3" rx="1.5" fill="#ffffff" fillOpacity="0.18" />
      <rect x="206" y={y0 + 4 * pitch + 9} width="50" height="3" rx="1.5" fill={ACCENT} />
      <circle cx="256" cy={y0 + 4 * pitch + 10.5} r="7" fill={INK} />
      {/* Row 6: a list. */}
      <rect x="200.5" y={y0 + 5 * pitch - 1.5} width="87" height="23" rx="7" fill="#ffffff" fillOpacity="0.04" stroke="#ffffff" strokeOpacity="0.2" />
      <rect x="210" y={y0 + 5 * pitch + 7} width="44" height="6" rx="3" fill={INK} fillOpacity="0.4" />
      <path
        d={`M269 ${y0 + 5 * pitch + 7} l5 5 l5 -5`}
        fill="none"
        stroke={INK}
        strokeOpacity="0.55"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Room>
  );
}

/** One privilege, drawn the way Dynamics draws them: a circle filled by how
    far the access reaches, from none to the whole organisation. */
function Depth({ cx, cy, f }: { cx: number; cy: number; f: number }) {
  const r = 8.5;
  const a = f * 2 * Math.PI;
  const x = (cx + r * Math.sin(a)).toFixed(2);
  const y = (cy - r * Math.cos(a)).toFixed(2);
  return (
    <>
      <circle cx={cx} cy={cy} r={r} fill="#ffffff" fillOpacity="0.035" stroke="#ffffff" strokeOpacity="0.26" />
      {f >= 1 ? (
        <circle cx={cx} cy={cy} r={r} fill={ACCENT} fillOpacity="0.9" />
      ) : f > 0 ? (
        <path
          d={`M${cx} ${cy}V${cy - r}A${r} ${r} 0 ${f > 0.5 ? 1 : 0} 1 ${x} ${y}Z`}
          fill={ACCENT}
          fillOpacity="0.9"
        />
      ) : null}
    </>
  );
}

function PrivilegeGrid() {
  const cols = [156, 186, 216, 246, 276];
  const grid = [
    [1, 1, 0.75, 0.5, 0.25],
    [1, 1, 1, 0.5, 0.5],
    [0.5, 1, -1, 0.25, 0],
    [0.25, 0.5, 0.25, 0, 0],
    [1, 1, 0.5, 0.5, 0.25],
    [0, 0.25, 0, 0, 0],
  ];
  const widths = [96, 74, 108, 64, 88, 70];
  const y0 = 104;
  const pitch = 40;
  const glyph = { fill: "none", stroke: INK, strokeOpacity: 0.5, strokeWidth: 1.5, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };

  return (
    <Room id="stmt-sec">
      {/* A shield, and the role's name beside it. */}
      <path d="M34 22 l10 4 v8 c0 7 -4.5 11 -10 13 c-5.5 -2 -10 -6 -10 -13 v-8 z" fill="none" stroke={ACCENT} strokeWidth="1.6" strokeLinejoin="round" />
      <rect x="54" y="25" width="104" height="10" rx="5" fill={INK} fillOpacity="0.78" />
      <rect x="54" y="41" width="66" height="6" rx="3" fill={INK} fillOpacity="0.22" />

      {/* Column heads: create, read, write, delete, share. */}
      <path d={`M${cols[0]} 66 v10 M${cols[0] - 5} 71 h10`} {...glyph} />
      <path d={`M${cols[1] - 7} 71 q7 -7 14 0 q-7 7 -14 0 z`} {...glyph} />
      <circle cx={cols[1]} cy="71" r="2" fill={INK} fillOpacity="0.5" />
      <path d={`M${cols[2] - 5} 76 l1 -4 l7 -7 l3 3 l-7 7 z`} {...glyph} />
      <path d={`M${cols[3] - 4} 67 l8 8 M${cols[3] + 4} 67 l-8 8`} {...glyph} />
      <circle cx={cols[4] - 4} cy="71" r="2.5" {...glyph} />
      <circle cx={cols[4] + 5} cy="67" r="2.5" {...glyph} />
      <circle cx={cols[4] + 5} cy="75" r="2.5" {...glyph} />
      <path d={`M${cols[4] - 2} 70 l5 -2 M${cols[4] - 2} 72 l5 2`} {...glyph} />
      <rect x="24" y="86" width="264" height="1" fill="#ffffff" fillOpacity="0.1" />

      {grid.map((row, r) => {
        const y = y0 + r * pitch;
        return (
          <g key={r}>
            <rect x="24" y={y - 4} width={widths[r]} height="8" rx="4" fill={INK} fillOpacity="0.45" />
            {row.map((f, c) =>
              f < 0 ? (
                <g key={c} className="stmt__suspect">
                  <circle className="stmt__halo" cx={cols[c]} cy={y} r="14" fill="none" stroke={ACCENT} strokeWidth="1.5" />
                  <circle cx={cols[c]} cy={y} r="8.5" fill="#ffffff" fillOpacity="0.03" stroke={ACCENT} strokeWidth="1.6" strokeDasharray="2.4 2.6" />
                </g>
              ) : (
                <Depth key={c} cx={cols[c]} cy={y} f={f} />
              ),
            )}
            {r < grid.length - 1 ? (
              <rect x="24" y={y + 19.5} width="264" height="1" fill="#ffffff" fillOpacity="0.06" />
            ) : null}
          </g>
        );
      })}

      {/* The legend: how far each step of the circle reaches. */}
      {[0, 0.25, 0.5, 0.75, 1].map((f, i) => (
        <Depth key={i} cx={36 + i * 26} cy={y0 + grid.length * pitch + 4} f={f} />
      ))}
      <rect x="170" y={y0 + grid.length * pitch + 1} width="96" height="6" rx="3" fill={INK} fillOpacity="0.18" />
    </Room>
  );
}
