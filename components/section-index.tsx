import type { Dictionary } from "@/lib/i18n/dictionaries";
import type { Locale } from "@/lib/i18n/config";
import { pathFor, type PageKey } from "@/lib/routes";
import { ArrowRight } from "./ui/icons";

/**
 * The front door's directory: three ways in, named and numbered.
 *
 * The site used to be one document. Everything it had to say was below the
 * hero, in order, and the menu scrolled you to a place in the middle of it.
 * A reader looking for what we can actually do had to read past the problems
 * they already know they have, past the results, and past the certifications
 * to find out, and nothing on the way told them how much further it went.
 *
 * Now the front page says what there is and lets them choose. Each card is a
 * page: what it is called, what is on it, and the arrow every forward link on
 * this site carries.
 *
 * The words are the ones each page already uses for itself, so there is no
 * second copy of the pitch to keep in step with the first.
 */
export function SectionIndex({
  locale,
  nav,
  services,
  capabilities,
  about,
}: {
  locale: Locale;
  nav: Dictionary["nav"];
  services: Dictionary["services"];
  capabilities: Dictionary["capabilities"];
  about: Dictionary["about"];
}) {
  const cards: { key: PageKey; title: string; line: string }[] = [
    { key: "services", title: services.title, line: services.lede },
    { key: "capabilities", title: capabilities.title, line: capabilities.lede },
    { key: "about", title: about.title, line: about.mission },
  ];

  return (
    <section className="wf section-y">
      <div className="shell">
        <ul className="wf__list">
          {cards.map((card, i) => (
            <li key={card.key} className="wf__item">
              <a href={pathFor(card.key, locale)} className="wf__card">
                <span aria-hidden className="wf__num">
                  {String(i + 1).padStart(2, "0")}
                </span>
                <span className="wf__label">{nav[card.key]}</span>
                <span className="wf__title t-h3">{card.title}</span>
                <span className="wf__line">{card.line}</span>
                <ArrowRight className="wf__arrow" />
              </a>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
