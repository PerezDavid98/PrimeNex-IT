import type { Dictionary } from "@/lib/i18n/dictionaries";
import { Tilt } from "./ui/tilt";

/**
 * The service inventory, as four sheets of glass laid one over the next.
 *
 * The content is a list of what is on offer under each practice, so each
 * practice is a heading over a definition list, the same as before: no tabs
 * hiding three quarters of it. What changed is the material. The sheets
 * overlap a little, so each one visibly lies on the one before it, and a sheet
 * is a reading surface, so it never tilts: the light follows the pointer
 * across it and the entry under the pointer lifts out of it.
 */
export function Services({ services }: { services: Dictionary["services"] }) {
  return (
    <section id="services" className="scroll-mt-20 py-16 md:py-24">
      <div className="shell grid gap-x-14 lg:grid-cols-[20rem_1fr]">
        {/* The heading holds its place while the four practices scroll past
            it, so the page reads as layered rather than as one long fall. */}
        <div className="lg:sticky lg:top-28 lg:self-start lg:pt-7">
          <h2 className="t-h2">{services.title}</h2>
          <p className="t-body mt-5">{services.lede}</p>
        </div>

        <div className="mt-12 lg:mt-0">
          {services.groups.map((group) => (
            <Tilt
              key={group.tab}
              as="article"
              max={0}
              className="d3__body d3-glass d3-light sv-sheet"
            >
              <div className="max-w-[40rem]">
                <h3 className="t-h3">{group.tab}</h3>
                <p className="sv-headline">{group.headline}</p>
                <p className="t-body mt-3 text-[0.9375rem]">{group.blurb}</p>
              </div>

              <dl className="sv-items">
                {group.items.map((item) => (
                  <div key={item.title} className="sv-item">
                    <dt className="t-h4">{item.title}</dt>
                    <dd>{item.body}</dd>
                  </div>
                ))}
              </dl>
            </Tilt>
          ))}
        </div>
      </div>
    </section>
  );
}
