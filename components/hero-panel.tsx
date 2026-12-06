"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import type { Dictionary } from "@/lib/i18n/dictionaries";
import { ChevronDown } from "./ui/icons";
import { PointerLight } from "./ui/pointer-light";

/**
 * "Where we step in": the five places an ERP fault lives, as a panel you can
 * open.
 *
 * The five rows used to be links down to a section that no longer exists,
 * and when that section went they were left as plain text: the one block on
 * the page that answered nothing when you touched it. Naming the five places
 * is still the point, but a reader who recognises their own problem in one
 * of them wants the next sentence, not a scroll to somewhere else. So each
 * row opens on the spot and says what we actually go and look at there.
 *
 * That is the wide screen. On a phone it is a deck.
 *
 * Opening a row on a phone moved two lines of small grey text one line
 * further down, which is not enough of a change for anyone to be sure they
 * caused it: the chevron promised something and the screen looked the same.
 * So below 1024px there is nothing to open. The five causes are cards you
 * swipe, each carrying its name, its line, and what we go and look at, with
 * dots under them for where you are.
 *
 * What is deliberately true underneath:
 *   - all five details are in the document at every width; on a wide screen
 *     CSS takes the closed ones out, which takes them out of the
 *     accessibility tree too;
 *   - on a wide screen each row is a real disclosure button that reports its
 *     own state, so Tab reaches it and Enter or Space works without anything
 *     custom; on a phone it is not a button at all, because there is nothing
 *     left for it to do and a control that does nothing is worse than none;
 *   - which of the two it is depends on a media query read after mount, so
 *     only the element type changes. The layout is the stylesheet's, and it
 *     is right in the first frame;
 *   - without JavaScript the phone deck is complete and the wide screen has
 *     the first row open and the rest in the HTML.
 */

export function HeroPanel({ panel }: { panel: Dictionary["hero"]["panel"] }) {
  const [open, setOpen] = useState<number | null>(0);
  const [phone, setPhone] = useState(false);
  const uid = useId();
  const deck = useRef<HTMLUListElement | null>(null);
  const driving = useRef(0);

  /* Read after mount, so the server and the first client render agree. It
     decides semantics only: what the reader sees is the stylesheet's. */
  useEffect(() => {
    const narrow = window.matchMedia("(max-width: 1023px)");
    const read = () => setPhone(narrow.matches);
    read();
    narrow.addEventListener("change", read);
    return () => narrow.removeEventListener("change", read);
  }, []);

  /** A press on a dot brings its card over. */
  const show = useCallback((i: number) => {
    setOpen(i);
    const node = deck.current;
    const slide = node?.children[i] as HTMLElement | undefined;
    const first = node?.firstElementChild as HTMLElement | undefined;
    if (!node || !slide || !first || node.scrollWidth <= node.clientWidth) return;
    window.clearTimeout(driving.current);
    driving.current = window.setTimeout(() => {
      driving.current = 0;
    }, 600);
    node.scrollTo({ left: slide.offsetLeft - first.offsetLeft, behavior: "smooth" });
  }, []);

  /* A swipe moves the dots: whichever card is nearest the middle is the one
     being read. */
  useEffect(() => {
    const node = deck.current;
    if (!node) return;

    let frame = 0;
    const onScroll = () => {
      if (driving.current) return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (node.scrollWidth <= node.clientWidth) return;
        const rect = node.getBoundingClientRect();
        const middle = rect.left + rect.width / 2;
        let nearest = 0;
        let best = Infinity;
        for (const [i, slide] of [...node.children].entries()) {
          const box = slide.getBoundingClientRect();
          const gap = Math.abs(box.left + box.width / 2 - middle);
          if (gap < best) {
            best = gap;
            nearest = i;
          }
        }
        setOpen(nearest);
      });
    };

    node.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(driving.current);
      node.removeEventListener("scroll", onScroll);
    };
  }, []);

  return (
    <PointerLight className="hero__panel glass glass-edge lit">
      <div className="hero__panel-head">
        <h2 className="t-h3">{panel.title}</h2>
        <span className="hero__chip">{panel.chip}</span>
      </div>

      <ul
        className="hero__list"
        ref={deck}
        /* A region that scrolls has to be reachable without a finger, so
           on a phone the deck itself takes focus and the arrow keys move
           it. On a wide screen it does not scroll and is not a tab stop. */
        tabIndex={phone ? 0 : undefined}
      >
        {panel.items.map((item, i) => {
          const isOpen = i === open;
          const buttonId = `${uid}-cause-${i}`;
          const panelId = `${uid}-detail-${i}`;

          const head = (
            <>
              <span aria-hidden className="hero__icon">
                <Glyph index={i} />
              </span>
              <span className="hero__row-text">
                <span className="hero__row-title">{item.title}</span>
                <span className="hero__row-body">{item.body}</span>
              </span>
            </>
          );

          return (
            <li key={item.title} className="hero__row" data-on={isOpen ? "true" : undefined}>
              {phone ? (
                <div className="hero__row-btn">{head}</div>
              ) : (
                <button
                  type="button"
                  id={buttonId}
                  aria-expanded={isOpen}
                  aria-controls={panelId}
                  onClick={() => setOpen(isOpen ? null : i)}
                  className="hero__row-btn"
                >
                  {head}
                  <ChevronDown className="hero__chevron" />
                </button>
              )}

              <div
                role={phone ? undefined : "region"}
                id={phone ? undefined : panelId}
                aria-labelledby={phone ? undefined : buttonId}
                data-open={phone || isOpen}
                className="hero__detail"
              >
                <p className="hero__detail-text">{item.detail}</p>
              </div>
            </li>
          );
        })}
      </ul>

      {/* Only drawn on a phone, where the causes are a deck. */}
      <div className="hero__dots">
        {panel.items.map((item, i) => (
          <button
            key={item.title}
            type="button"
            aria-current={i === open ? "true" : undefined}
            onClick={() => show(i)}
            className="hero__dot"
          >
            <span className="hero__dot-label">{item.title}</span>
          </button>
        ))}
      </div>
    </PointerLight>
  );
}


/**
 * One mark per cause, drawn on the same 24px grid with the same stroke, so
 * the column reads as one set rather than five borrowed icons: a parameter
 * dial, a branching flow, a shield, a store of records, and three systems
 * joined at a point.
 */
function Glyph({ index }: { index: number }) {
  const common = {
    "aria-hidden": true,
    focusable: "false" as const,
    viewBox: "0 0 24 24",
  };

  switch (index) {
    /* Configuration: the dial everything else is set against. */
    case 0:
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="3.1" />
          <path d="M12 2.6v2.3M12 19.1v2.3M4.35 7.3l2 1.15M17.65 15.55l2 1.15M4.35 16.7l2-1.15M17.65 8.45l2-1.15" />
          <path d="M12 4.9 19.1 9v6L12 19.1 4.9 15V9Z" strokeOpacity="0.45" />
        </svg>
      );

    /* A business process: one input, branching into the steps it becomes. */
    case 1:
      return (
        <svg {...common}>
          <rect x="9" y="2.8" width="6" height="4.6" rx="1.3" />
          <rect x="2.8" y="16.6" width="6" height="4.6" rx="1.3" />
          <rect x="15.2" y="16.6" width="6" height="4.6" rx="1.3" />
          <path d="M12 7.4v3.3M5.8 16.6v-2.6h12.4v2.6M12 11v3" />
        </svg>
      );

    /* A security role: the shield, and the one thing it is checked against. */
    case 2:
      return (
        <svg {...common}>
          <path d="M12 2.9 19.4 6v5.4c0 4.5-3.1 7.7-7.4 9.7-4.3-2-7.4-5.2-7.4-9.7V6Z" />
          <path d="m8.8 11.9 2.2 2.3 4.2-4.4" />
        </svg>
      );

    /* Master data: the record every other system refers back to. */
    case 3:
      return (
        <svg {...common}>
          <ellipse cx="12" cy="6.1" rx="7.1" ry="3.2" />
          <path d="M4.9 6.1v11.8c0 1.77 3.18 3.2 7.1 3.2s7.1-1.43 7.1-3.2V6.1" />
          <path d="M4.9 12c0 1.77 3.18 3.2 7.1 3.2s7.1-1.43 7.1-3.2" />
        </svg>
      );

    /* An integration: separate systems meeting at one agreed point. */
    default:
      return (
        <svg {...common}>
          <circle cx="12" cy="4.9" r="2.4" />
          <circle cx="5.1" cy="18.3" r="2.4" />
          <circle cx="18.9" cy="18.3" r="2.4" />
          <path d="M12 7.3v4.4M12 11.7 6.4 16.4M12 11.7l5.6 4.7" />
        </svg>
      );
  }
}
