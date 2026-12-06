import type { Dictionary } from "@/lib/i18n/dictionaries";

/**
 * The qualifying hook: six things a reader recognises in their own company.
 *
 * Each line is a sentence they answer "yes" to, and that yes is what earns
 * the next scroll. Which is exactly why all six are on the screen at once.
 *
 * It used to be a scroll track: one line at a time, advancing on a timer,
 * with a rule under it and a segment sliding along to show how far through
 * you were. The mechanism was sound and the reader still lost. Five of the
 * six were hidden behind a wait, and the one on screen was whichever the
 * clock had reached, so a reader whose problem was the fourth line had to
 * stay for fifteen seconds to find that out. The progress bar under it is
 * also the single most recognisable ornament of a page nobody wrote.
 *
 * So: no track, no timer, no controls, no state, no client bundle. Six
 * sentences, hairlines between them, two columns where there is room. The
 * section renders on the server and is finished when it arrives.
 */

export function Symptoms({ symptoms }: { symptoms: Dictionary["symptoms"] }) {
  return (
    <section className="sym">
      <div className="shell">
        <p className="sym__label t-h4">{symptoms.label}</p>

        <ul className="sym__list">
          {symptoms.items.map((item) => (
            <li key={item} className="sym__row">
              {item}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
