import type { Dictionary } from "@/lib/i18n/dictionaries";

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
 */
export function Partners({ partners }: { partners: Dictionary["partners"] }) {
  return (
    <section className="night relative py-16 md:py-20">
      <div className="shell">
        <div className="grid gap-x-14 gap-y-10 lg:grid-cols-[1fr_22rem]">
          <div>
            <h2 className="t-h3 text-paper">{partners.title}</h2>
            <p className="t-body mt-3 max-w-[44ch]">{partners.note}</p>

            <ul className="mt-8 flex flex-wrap items-center gap-x-10 gap-y-4">
              {partners.companies.map((company) => (
                <li
                  key={company}
                  className="text-[1.25rem] font-semibold tracking-[-0.02em] text-paper/80 transition-colors duration-200 hover:text-paper md:text-[1.5rem]"
                >
                  {company}
                </li>
              ))}
            </ul>
          </div>

          {/* The credential, in a glass panel of its own. */}
          <div className="glass glass-edge rounded-[1.25rem] border border-white/15 bg-white/[0.06] p-6">
            <p className="t-ref">{partners.certLabel}</p>
            <p className="mt-3 text-[1.0625rem] leading-snug font-semibold text-paper">
              {partners.certName}
            </p>
            <a
              href={partners.certUrl}
              target="_blank"
              rel="noreferrer"
              className="link-night mt-4 inline-flex min-h-11 items-center text-[0.9375rem]"
            >
              {partners.verify}
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
