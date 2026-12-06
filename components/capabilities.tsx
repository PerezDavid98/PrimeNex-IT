"use client";

import Image from "next/image";
import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from "react";
import type { Dictionary } from "@/lib/i18n/dictionaries";
import { STACK_LOGOS } from "@/lib/stack-logos";
import { Cta } from "./ui/cta";

/**
 * Capabilities, as a catalogue you can open.
 *
 * Seven areas of experience down the left, the tools of the open one in the
 * middle, grouped the way an engineer would group them, and what that adds up
 * to on the right. No photograph: a picture of a server rack says nothing
 * about whether anyone here can write an Azure Function, and the list of
 * named tools says it outright.
 *
 * All seven panels are in the document at every width, so every tool reaches
 * a crawler. On a wide screen the closed ones are taken out by CSS, which also
 * takes them out of the accessibility tree, and the column beside them is a
 * real vertical tab list: the arrow keys walk it, Home and End jump, and the
 * open tab is the only one in the tab order.
 *
 * On a phone the same markup is a deck. Seven named areas in a column, each
 * one opening a panel somewhere below it, asked the reader to hold the link
 * between the thing they pressed and the thing that changed; the two were
 * rarely on the screen together, so pressing an area looked like it did
 * nothing. The panels become cards you swipe through instead, one at a time,
 * each carrying the name of its own area, with dots under them for where you
 * are. Nothing to connect, because there is only ever one thing to read.
 */

/** The areas with a mark of their own. The rest are drawn, by position,
    because their names are translated and an index is not. */
const LOGOS: (string | null)[] = [
  "/logos/dynamics-365.svg",
  "/logos/salesforce.svg",
  null,
  null,
  null,
  null,
  null,
];

export function Capabilities({
  capabilities,
  ctaHref,
  lead = false,
}: {
  capabilities: Dictionary["capabilities"];
  ctaHref: string;
  /** True on the capabilities page, where this title is the page's heading. */
  lead?: boolean;
}) {
  const Title = lead ? "h1" : "h2";
  const items = capabilities.items;
  const total = items.length;
  const [active, setActive] = useState(0);
  const [phone, setPhone] = useState(false);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const deck = useRef<HTMLDivElement | null>(null);
  /* Set while the deck is being scrolled by a press on a dot, so the scroll
     it produces does not read back as the reader having swiped. */
  const driving = useRef(0);

  /* Read after mount, so the server and the first client render agree. It
     decides one attribute; the layout is the stylesheet's. */
  useEffect(() => {
    const narrow = window.matchMedia("(max-width: 1023px)");
    const read = () => setPhone(narrow.matches);
    read();
    narrow.addEventListener("change", read);
    return () => narrow.removeEventListener("change", read);
  }, []);

  const open = useCallback((i: number) => {
    setActive(i);
    tabs.current[i]?.focus();
  }, []);

  /** A press on a dot brings its card over, on a phone. */
  const show = useCallback((i: number) => {
    setActive(i);
    const node = deck.current;
    const slide = node?.children[i] as HTMLElement | undefined;
    if (!node || !slide || node.scrollWidth <= node.clientWidth) return;
    window.clearTimeout(driving.current);
    driving.current = window.setTimeout(() => {
      driving.current = 0;
    }, 600);
    /* Offsets are measured from the deck's padding box, and the track is
       padded to the page gutter, so the first card's own offset is what has
       to come off the target. */
    const first = node.firstElementChild as HTMLElement;
    node.scrollTo({ left: slide.offsetLeft - first.offsetLeft, behavior: "smooth" });
  }, []);

  /* A swipe moves the dots. The card nearest the middle of the deck is the
     one being read, which is true whichever way the finger went and however
     far short of a full card it stopped. */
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
        setActive(nearest);
      });
    };

    node.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(driving.current);
      node.removeEventListener("scroll", onScroll);
    };
  }, []);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const keys: Record<string, number> = {
      ArrowDown: active + 1,
      ArrowRight: active + 1,
      ArrowUp: active - 1,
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
    <section id="capabilities" data-nav="capabilities" className="cap">
      <div className="shell">
        <p className="cap__kicker">{capabilities.kicker}</p>

        <div className="cap__grid">
          <div className="cap__side">
            <p className="cap__side-label">{capabilities.sideLabel}</p>
            <div
              role="tablist"
              aria-orientation="vertical"
              aria-label={capabilities.label}
              className="cap__list"
              onKeyDown={onKeyDown}
            >
              {items.map((item, i) => (
                <button
                  key={item.title}
                  type="button"
                  role="tab"
                  id={`capabilities-tab-${i}`}
                  aria-selected={i === active}
                  aria-controls={`capabilities-panel-${i}`}
                  tabIndex={i === active ? 0 : -1}
                  ref={(node) => {
                    tabs.current[i] = node;
                  }}
                  onClick={() => show(i)}
                  className="cap__tab"
                >
                  <AreaMark index={i} />
                  <span className="cap__tab-label">{item.title}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="cap__main">
            <Title className="t-h2 cap__title">{capabilities.title}</Title>
            <p className="cap__lede">{capabilities.lede}</p>

            <div
              className="cap__deck"
              ref={deck}
              /* A region that scrolls has to be reachable without a finger,
                 so on a phone the deck itself takes focus and the arrow keys
                 move it. On a wide screen it does not scroll. */
              tabIndex={phone ? 0 : undefined}
            >
              {items.map((item, i) => (
                <div
                  key={item.title}
                  role="tabpanel"
                  id={`capabilities-panel-${i}`}
                  aria-labelledby={`capabilities-tab-${i}`}
                  data-open={i === active}
                  className="cap__panel"
                >
                  <h3 className="cap__area">
                    {item.title}
                    <span className="cap__area-caption">{item.caption}</span>
                  </h3>

                  {item.groups.map((group) => (
                    <div key={group.label} className="cap__group">
                      <p className="cap__group-label">{group.label}</p>
                      <ul className="cap__chips">
                        {group.items.map((name) => (
                          <li key={name} className="cap__chip">
                            {STACK_LOGOS[name] ? (
                              <Image
                                src={STACK_LOGOS[name].src}
                                alt=""
                                width={20}
                                height={20}
                                className="cap__chip-mark"
                              />
                            ) : (
                              <span aria-hidden className="cap__chip-dot" />
                            )}
                            {name}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </div>

          <aside className="cap__aside">
            <p className="cap__statement">{capabilities.statement}</p>
            <p className="cap__statement-body">{capabilities.statementBody}</p>

            {/* How the pieces sit together, in three stops. */}
            <ol className="cap__flow">
              {capabilities.flow.map((stop, i) => (
                <li key={stop} className="cap__flow-node">
                  <FlowMark index={i} />
                  {stop}
                </li>
              ))}
            </ol>

            <Cta label={capabilities.cta} href={ctaHref} className="cap__cta" />
          </aside>
        </div>
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------------------
   The marks. Two areas have a vendor's own; the other five are drawn on the
   same 24px grid with the same stroke, so the column reads as one set.
   ------------------------------------------------------------------------- */

function AreaMark({ index }: { index: number }) {
  const src = LOGOS[index % LOGOS.length];
  if (src) {
    return <Image src={src} alt="" width={22} height={22} className="cap__mark cap__mark--logo" />;
  }

  const common = {
    "aria-hidden": true,
    focusable: "false" as const,
    viewBox: "0 0 24 24",
    className: "cap__mark",
  };

  switch (index % LOGOS.length) {
    /* ERP and CRM platforms: the store they all write to. */
    case 2:
      return (
        <svg {...common}>
          <ellipse cx="12" cy="6.1" rx="7.1" ry="3.2" />
          <path d="M4.9 6.1v11.8c0 1.77 3.18 3.2 7.1 3.2s7.1-1.43 7.1-3.2V6.1" />
          <path d="M4.9 12c0 1.77 3.18 3.2 7.1 3.2s7.1-1.43 7.1-3.2" />
        </svg>
      );

    /* Finance and supply chain: the document the process runs on. */
    case 3:
      return (
        <svg {...common}>
          <path d="M6 3.2h8.2L19 8v12.8H6Z" />
          <path d="M14 3.4V8h4.6M9 12.4h6M9 16h4" />
        </svg>
      );

    /* Data and reporting: the figures, read as a chart. */
    case 4:
      return (
        <svg {...common}>
          <path d="M4 20.2h16" />
          <rect x="5.4" y="12" width="3.6" height="6" rx="1" />
          <rect x="10.8" y="7.6" width="3.6" height="10.4" rx="1" />
          <rect x="16.2" y="10" width="3.6" height="8" rx="1" />
        </svg>
      );

    /* The technical layer: code. */
    case 5:
      return (
        <svg {...common}>
          <path d="m8.4 8.6-4.2 3.6 4.2 3.6M15.6 8.6l4.2 3.6-4.2 3.6M13.4 5.4l-2.8 13.2" />
        </svg>
      );

    /* Ecommerce: the basket at the front of the ledger. */
    default:
      return (
        <svg {...common}>
          <path d="M3.4 4.2h2.4l2.1 10.1h9.3l1.8-7.1H7" />
          <circle cx="9.6" cy="18.6" r="1.5" />
          <circle cx="16.6" cy="18.6" r="1.5" />
        </svg>
      );
  }
}

function FlowMark({ index }: { index: number }) {
  const common = {
    "aria-hidden": true,
    focusable: "false" as const,
    viewBox: "0 0 24 24",
    className: "cap__flow-mark",
  };

  /* The systems of record, what moves between them, the operation that runs
     on top. */
  if (index === 0) {
    return (
      <svg {...common}>
        <ellipse cx="12" cy="6.1" rx="7.1" ry="3.2" />
        <path d="M4.9 6.1v11.8c0 1.77 3.18 3.2 7.1 3.2s7.1-1.43 7.1-3.2V6.1" />
      </svg>
    );
  }

  if (index === 1) {
    return (
      <svg {...common}>
        <circle cx="12" cy="4.9" r="2.4" />
        <circle cx="5.1" cy="18.3" r="2.4" />
        <circle cx="18.9" cy="18.3" r="2.4" />
        <path d="M12 7.3v4.4M12 11.7 6.4 16.4M12 11.7l5.6 4.7" />
      </svg>
    );
  }

  return (
    <svg {...common}>
      <circle cx="12" cy="12" r="8.4" />
      <path d="m8.4 12.2 2.5 2.5 4.7-5" />
    </svg>
  );
}


