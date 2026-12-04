import type { CSSProperties } from "react";
import type { Dictionary } from "@/lib/i18n/dictionaries";
import { SectionHeading } from "./ui/section-heading";
import { Tilt } from "./ui/tilt";

/**
 * Capabilities as a register: what the discipline is, and what it covers.
 *
 * Read down, one shelf per discipline, rather than scanned across a grid of
 * cards. What each covers used to be a run of words joined by dots; it is now
 * a list of tokens set on the shelf, which is what it always was, and when the
 * pointer reaches a shelf its tokens rise off it one after the next.
 */
export function Capabilities({
  capabilities,
}: {
  capabilities: Dictionary["capabilities"];
}) {
  return (
    <section id="capabilities" className="scroll-mt-20 py-16 md:py-24">
      <div className="shell">
        <SectionHeading title={capabilities.title}>{capabilities.lede}</SectionHeading>

        <div className="mt-12 md:mt-16">
          <dl className="cap-list">
            {capabilities.items.map((item) => (
              <Tilt key={item.title} max={3} className="d3__body d3-glass d3-light cap">
                <dt className="cap__head d3-z">
                  <span className="t-h3 block">{item.title}</span>
                  <span className="cap__caption">{item.caption}</span>
                </dt>
                <dd className="d3-z3d">
                  <ul className="cap__chips d3-z3d">
                    {item.includes.map((tool, i) => (
                      <li
                        key={tool}
                        className="cap__chip d3-z"
                        style={{ "--i": i } as CSSProperties}
                      >
                        {tool}
                      </li>
                    ))}
                  </ul>
                </dd>
              </Tilt>
            ))}
          </dl>
        </div>
      </div>
    </section>
  );
}
