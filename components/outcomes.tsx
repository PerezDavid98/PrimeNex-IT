import type { CSSProperties } from "react";
import type { Dictionary } from "@/lib/i18n/dictionaries";
import { Tilt } from "./ui/tilt";
import { CountUp } from "./ui/count-up";

/**
 * What the client gets, stated as outcomes rather than features.
 *
 * The reference article the client sent lists modules (invoicing, budget
 * versions, contract oversight) and never says why any of it matters. The
 * generic claims underneath it are sound though, and they are the ones here:
 * real-time control instead of a monthly reconstruction, the tools the team
 * already knows, and modules added one at a time rather than a forced
 * replacement. The fourth is ours and the CV backs it.
 *
 * Each pane carries a small instrument that runs on its own and says the same
 * thing as its heading without words: a live trace, a team's own tools, a
 * module docking, one thread from specification to production. They are
 * decoration and are hidden from assistive technology, and they hold still
 * for a reader who asked for reduced motion.
 */
type Counted = keyof Dictionary["outcomes"]["counted"];

export function Outcomes({
  outcomes,
  counts,
}: {
  outcomes: Dictionary["outcomes"];
  /** Figures counted from what the page itself lists (service lines,
      capabilities, the companies under "who we work with", the
      certification), so they can never drift from it. */
  counts: Record<Counted, number>;
}) {
  const counted = (Object.keys(outcomes.counted) as Counted[])
    .filter((key) => counts[key] > 0)
    .map((key) => ({ value: String(counts[key]), label: outcomes.counted[key] }));
  const stats = [...outcomes.stats, ...counted];

  return (
    <section data-nav="services" className="bg-band py-16 md:py-24">
      <div className="shell">
        <h2 className="t-h2 max-w-[24ch]">{outcomes.title}</h2>

        {/* The figures first: numbers the reader can take in at a glance,
            each counting up from zero every time it comes into view. */}
        <ul className="oc-stats mt-10 md:mt-12">
          {stats.map((stat, i) => (
            <li key={stat.label} className="oc-stat">
              <CountUp value={stat.value} delay={(i % 4) * 90} className="oc-stat__value t-fig" />
              <span className="oc-stat__label">{stat.label}</span>
            </li>
          ))}
        </ul>

        {/* Two even columns, every pane the same height, tops aligned.
            Each group stays a div of the list, which is what keeps it a
            definition list; the glass is drawn by its pseudo-elements. */}
        <dl className="oc-grid mt-6 md:mt-8">
          {outcomes.items.map((item, i) => (
            <Tilt key={item.title} max={7} className="d3__body d3-glass d3-light oc">
              <dt className="oc__title t-h3 d3-z d3-z3d">
                <Glyph index={i} />
                {item.title}
              </dt>
              <dd className="oc__body d3-z">{item.body}</dd>
            </Tilt>
          ))}
        </dl>
      </div>
    </section>
  );
}

/* One period of the trace is 48 units wide and three are drawn, so sliding it
   left by one period lands exactly where it started. */
const TRACE =
  "M0 20H12L15 9L19 31L22 20H31L34 16L37 20H60L63 9L67 31L70 20H79L82 16L85 20H108L111 9L115 31L118 20H127L130 16L133 20H144";

function Glyph({ index }: { index: number }) {
  const common = {
    "aria-hidden": true,
    focusable: "false" as const,
    viewBox: "0 0 96 40",
  };

  switch (index % 4) {
    /* Control in real time: a trace being written, live, at the right edge. */
    case 0:
      return (
        <svg {...common} className="oc__glyph og--pulse d3-z">
          <path className="og__rule" d="M0 8.5H96M0 31.5H96" />
          <g className="og__trace">
            <path className="og__line" d={TRACE} />
          </g>
          <circle className="og__dot" cx="88" cy="20" r="2.6" />
        </svg>
      );

    /* The tools the team already knows: a dock, each one coming up in turn. */
    case 1:
      return (
        <svg {...common} className="oc__glyph d3-z">
          <path className="og__rule" d="M2 33.5H94" />
          {[0, 1, 2, 3].map((k) => (
            <g key={k} className="og__tile" style={{ "--k": k } as CSSProperties}>
              <rect className="og__tile-base" x={6 + k * 22} y="13" width="16" height="16" rx="4" />
              <rect className="og__tile-lit" x={6 + k * 22} y="13" width="16" height="16" rx="4" />
            </g>
          ))}
        </svg>
      );

    /* Add what you need, when you need it: the next module slides into its
       slot and the rest never move. */
    case 2:
      return (
        <svg {...common} className="oc__glyph d3-z">
          {[0, 1, 2].map((k) => (
            <rect key={k} className="og__module" x={4 + k * 21} y="12" width="16" height="16" rx="3.5" />
          ))}
          <rect className="og__slot" x="67" y="12" width="16" height="16" rx="3.5" />
          <rect className="og__module og__module--new" x="67" y="12" width="16" height="16" rx="3.5" />
        </svg>
      );

    /* One owner from analysis to production: a single thread, travelled end
       to end, with no hand-off in the middle. */
    default:
      return (
        <svg {...common} className="oc__glyph d3-z">
          <path className="og__line" d="M12 20H84" strokeOpacity="0.45" />
          <path className="og__rule" d="M36 15V25M60 15V25" />
          <circle className="og__line" cx="8" cy="20" r="4" />
          <circle className="og__dot" cx="88" cy="20" r="4" />
          <circle className="og__dot og__runner" cx="10" cy="20" r="2.4" />
        </svg>
      );
  }
}
