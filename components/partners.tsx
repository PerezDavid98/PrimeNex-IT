import type { CSSProperties } from "react";
import type { Dictionary } from "@/lib/i18n/dictionaries";
import { Tilt } from "./ui/tilt";

/**
 * Collaborations and the held credential.
 *
 * Worded to say exactly what is true and no more. The companies are named as
 * teams this practice works with; the certification is named in full, with a
 * link to Microsoft's own page for it so a reader can check what it covers.
 *
 * What this section deliberately does not say is that PrimeNex IT is a
 * Microsoft Partner. That is a formal designation in Microsoft's partner
 * programme, it is the first thing a competitor checks, and claiming it
 * without holding it is the kind of thing Microsoft acts on. If the
 * designation is held, this is one line to change.
 *
 * The same caution is why the companies are nameplates and not logos. Their
 * marks belong to them, none is licensed to this site, and a drawn imitation
 * would be worse than the name. So each name is set as a plate of glass with
 * a live indicator, and the certification is a card with a foil that turns
 * with it, the way a printed credential does. When the companies supply
 * their marks, the plate is where each one goes.
 */
export function Partners({ partners }: { partners: Dictionary["partners"] }) {
  return (
    <section className="night relative pt-10 pb-16 md:py-20">
      <div className="shell">
        <div className="grid gap-x-14 gap-y-10 lg:grid-cols-[1fr_22rem] lg:items-center">
          <div>
            <h2 className="t-h3">{partners.title}</h2>
            <p className="t-body mt-3 max-w-[44ch]">{partners.note}</p>

            <ul className="pt-list mt-8">
              {partners.companies.map((company, i) => (
                <li key={company} className="max-w-full" style={{ "--i": i } as CSSProperties}>
                  <Tilt className="pt" max={12}>
                    <span className="d3__body d3-glass d3-light pt__plate">
                      <span aria-hidden className="pt__node d3-z" />
                      <span className="pt__name d3-z">{company}</span>
                    </span>
                  </Tilt>
                </li>
              ))}
            </ul>
          </div>

          <Tilt className="cred" max={9}>
            <div className="d3__body d3-glass d3-light cred__card">
              <span aria-hidden className="cred__clip">
                <span className="cred__foil" />
              </span>

              {/* A seal cut from the company's own hexagon, not anyone's
                  badge: the credential is named in words underneath. */}
              <svg
                aria-hidden
                focusable="false"
                viewBox="0 0 44 44"
                className="cred__seal d3-z"
              >
                <path
                  d="M22 3.5 38.02 12.75 38.02 31.25 22 40.5 5.98 31.25 5.98 12.75Z"
                  fill="rgb(108 188 214 / 0.1)"
                  stroke="currentColor"
                  strokeWidth="1.4"
                  strokeLinejoin="round"
                />
                <path
                  d="M22 9.5 32.83 15.75 32.83 28.25 22 34.5 11.17 28.25 11.17 15.75Z"
                  fill="none"
                  stroke="currentColor"
                  strokeOpacity="0.35"
                  strokeWidth="1"
                  strokeLinejoin="round"
                />
                <path
                  d="M16.5 22.4 20.3 26.2 27.8 18.2"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>

              <p className="t-ref pr-14">{partners.certLabel}</p>
              <p className="cred__name d3-z mt-3 pr-12 text-[1.0625rem] leading-snug font-semibold text-ink">
                {partners.certName}
              </p>
              <a
                href={partners.certUrl}
                target="_blank"
                rel="noreferrer"
                className="cred__verify d3-z link-night mt-4 inline-flex min-h-11 items-center text-[0.9375rem]"
              >
                {partners.verify}
              </a>
            </div>
          </Tilt>
        </div>
      </div>
    </section>
  );
}
