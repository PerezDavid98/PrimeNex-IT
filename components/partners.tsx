import type { CSSProperties } from "react";
import type { Dictionary } from "@/lib/i18n/dictionaries";
import { Tilt } from "./ui/tilt";

/**
 * Collaborations and the held credentials, inside "who we are".
 *
 * This used to be a dark band of its own between the symptoms and the
 * services, where it interrupted the argument: a reader who had just
 * recognised their own problem was handed a list of company names before
 * being told what we would do about it. Who we work with and what we hold is
 * not the pitch, it is the evidence behind it, so it belongs in the section
 * that answers "who are you", after the objectives and before the closing
 * commitment.
 *
 * The credentials are grouped by who issues them and set as one line each.
 * Eleven of them as eleven large cards filled a screen with near-identical
 * rectangles, and a wall like that gets counted rather than read. Grouped,
 * the shape of the practice is what you see first, and every credential is
 * still named, all eleven of them.
 *
 * The issuer is written once, as the heading of its group, and never again
 * inside it: a row says "Power Platform Developer Associate", not "Microsoft
 * Certified: Power Platform Developer Associate" under a heading that already
 * reads Microsoft. The same words, said once instead of seven times, and each
 * row drops from three lines to one.
 *
 * Worded to say exactly what is true and no more. The companies are named as
 * teams this practice works with, and each credential is named in full and
 * links to the issuer's own page. Where the issuer has retired the page for
 * one of them, as HubSpot did with CMS for Developers, the link goes to that
 * issuer's certifications page rather than to a notice saying the course no
 * longer exists: the reader still lands at the issuer, which is the point of
 * the link. The dictionary still allows a null url for a credential with
 * nowhere sensible to go.
 *
 * What this section deliberately does not say is that PrimeNex IT is a
 * Microsoft Partner. That is a formal designation in Microsoft's partner
 * programme, it is the first thing a competitor checks, and claiming it
 * without holding it is the kind of thing Microsoft acts on. If the
 * designation is held, this is one line to change.
 *
 * The same caution is why the companies are nameplates and not logos. Their
 * marks belong to them, none is licensed to this site, and a drawn imitation
 * would be worse than the name. When the companies supply their marks, the
 * plate is where each one goes.
 */

type Cert = Dictionary["partners"]["certs"][number];

export function Partners({ partners }: { partners: Dictionary["partners"] }) {
  /* Grouped in the order the issuers first appear, so the dictionary decides
     what leads and the component never hard-codes a vendor's name. */
  const groups: { issuer: string; items: Cert[] }[] = [];
  for (const cert of partners.certs) {
    const group = groups.find((g) => g.issuer === cert.issuer);
    if (group) group.items.push(cert);
    else groups.push({ issuer: cert.issuer, items: [cert] });
  }

  return (
    <div className="pt-block">
      <div className="rule-entry grid gap-x-12 gap-y-3 pt-5 lg:grid-cols-[18rem_1fr]">
        <h3 className="t-h3">{partners.title}</h3>
        <p className="t-body text-[0.9375rem]">{partners.note}</p>
      </div>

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

      <h3 className="t-h3 mt-14">{partners.certLabel}</h3>

      <div className="certs mt-6">
        {groups.map((group) => (
          <section key={group.issuer} className="certs__group">
            <h4 className="certs__issuer">{group.issuer}</h4>

            <ul className="certs__list">
              {group.items.map((cert) => (
                <li key={cert.name} className="certs__row">
                  <Seal />
                  {cert.url ? (
                    <a
                      href={cert.url}
                      target="_blank"
                      rel="noreferrer"
                      className="certs__link"
                    >
                      {cert.name}
                      {/* What the link does, for a reader who cannot see
                          that it is one. */}
                      <span className="sr-only"> {partners.verify}</span>
                    </a>
                  ) : (
                    <span className="certs__name">{cert.name}</span>
                  )}
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}

/** A seal cut from the company's own hexagon, not anyone's badge: the
    credential is named in words beside it. */
function Seal() {
  return (
    <svg aria-hidden focusable="false" viewBox="0 0 44 44" className="certs__seal">
      <path
        d="M22 3.5 38.02 12.75 38.02 31.25 22 40.5 5.98 31.25 5.98 12.75Z"
        fill="rgb(108 188 214 / 0.1)"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path
        d="M16.5 22.4 20.3 26.2 27.8 18.2"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
