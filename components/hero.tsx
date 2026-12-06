import Image from "next/image";
import type { Dictionary } from "@/lib/i18n/dictionaries";
import { HeroPanel } from "./hero-panel";

/**
 * The first screen, read as a diagnosis rather than a brochure.
 *
 * The left column is the claim and the route: what we do, in one sentence,
 * then the three steps that sentence turns into. The right column answers the
 * question that claim provokes, "where, exactly?", with the five places an
 * ERP fault actually lives, each one opening on what we go and look at there
 * (see hero-panel.tsx). A link on each would only have sent the reader
 * somewhere that repeats the same five words.
 *
 * Behind all of it, the architecture frame: near-black down the left where
 * the words go, lit geometry on the right for the glass to catch, and angular
 * faces that rhyme with the logo's. Contrast on the type never depends on
 * which part of a photograph happens to fall behind it, because the scrim
 * darkens the ground to a known value first and the image reads through it.
 *
 * The order of the layers is set in field.css, not here: the night, then the
 * photograph, then the scrim, then the live field over all three, then this
 * markup. They are negative z-indexes in the root stacking context, which is
 * why the hero is deliberately not a stacking context itself.
 */

export function Hero({ hero }: { hero: Dictionary["hero"] }) {
  /* Two sentences, two lines. Left to the browser they balance into four
     ragged ones at the column's width; a sentence per line is the shape the
     headline was written in. Split on the server only, and a language that
     does not space its sentences simply keeps one line. */
  const lines = hero.headline
    .split(". ")
    .map((line, i, all) => (i < all.length - 1 ? `${line}.` : line));

  return (
    <section id="top" className="hero">
      <Image
        src="/img/hero-architecture.jpg"
        alt=""
        fill
        preload
        fetchPriority="high"
        sizes="100vw"
        className="object-cover object-right"
      />
      <div aria-hidden className="hero-scrim" />
      <div aria-hidden className="hero__wash" />

      <div className="shell hero__shell">
        <div className="hero__copy settle">
          <p className="hero__kicker">{hero.kicker}</p>
          <h1 className="t-display hero__headline">
            {lines.map((line) => (
              <span key={line} className="hero__line">
                {line}
              </span>
            ))}
          </h1>
          <p className="t-lede hero__lede">{hero.lede}</p>

          <div className="hero__actions">
            <a href="#contact" className="btn btn-solid hero__cta">
              {hero.cta}
              <Arrow />
            </a>
          </div>

          {/* The route, as a sequence: three stops on one rule. Marked up as
              an ordered list because that is what it is. */}
          <ol className="hero__steps">
            {hero.steps.map((step, i) => (
              <li key={step} className="hero__step">
                <span aria-hidden className="hero__step-num">
                  {String(i + 1).padStart(2, "0")}
                </span>
                <span className="hero__step-label">{step}</span>
              </li>
            ))}
          </ol>

          <p className="hero__note">{hero.note}</p>
        </div>

        <HeroPanel panel={hero.panel} />
      </div>
    </section>
  );
}

function Arrow() {
  return (
    <svg aria-hidden focusable="false" viewBox="0 0 24 24" className="hero__cta-arrow">
      <path d="M5 12h13M13 6l6 6-6 6" />
    </svg>
  );
}
