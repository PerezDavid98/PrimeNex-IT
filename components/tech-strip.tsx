import type { Dictionary } from "@/lib/i18n/dictionaries";
import { VENDOR_MARKS } from "@/lib/vendor-marks";

/**
 * The technology register.
 *
 * Forty-three names set as a list is a wall, which is what the client saw.
 * Set as a register of cells, each carrying a mark, the same forty-three read
 * as an inventory you can scan — and an inventory is what it is.
 *
 * Where a vendor's mark is public domain it is used. Where it is not, the
 * entry carries the mark of its own group instead. That is not a compromise
 * dressed up: Simple Icons withdrew the Microsoft, Azure, Power BI, SQL
 * Server, Oracle, Java and Salesforce marks at those vendors' request, so the
 * three platforms this practice lives on cannot be shown without a brand
 * licence from each. The group marks are cut from this company's own hexagon,
 * so the cells that carry one still belong to something rather than looking
 * like the ones that were left empty.
 *
 * Cells, not cards: hairline rules, no radius, no shadow. A card would make
 * forty-three of them into forty-three identical rounded boxes, which is the
 * single most generated-looking thing a page can do.
 */

/** Item name to public-domain mark. Product names are identical in all six
    locales — verified — so keying on the string is safe. */
const MARK_OF: Record<string, keyof typeof VENDOR_MARKS> = {
  HubSpot: "hubspot",
  TypeScript: "typescript",
  Python: "python",
  MySQL: "mysql",
  "Git / GitHub": "github",
  Docker: "docker",
  Jenkins: "jenkins",
};

/* Deliberately NOT mapped, though their marks are public domain and sitting in
   VENDOR_MARKS: .NET, PHP and WooCommerce are wordmarks, not symbols. At the
   size of a register cell they are an illegible smudge that spells the word
   printed next to it. The group hexagon says more. */

/* One hexagon, five cuts. Platforms get a core, languages a slash, integration
   a join, data the ledger's own banded rows, delivery an upward chevron. */
const HEX = "M12 1.5 L21.1 6.75 L21.1 17.25 L12 22.5 L2.9 17.25 L2.9 6.75 Z";
const CUTS = [
  "M12 7.5 L16.3 10 L16.3 14 L12 16.5 L7.7 14 L7.7 10 Z",
  "M9 15.5 L15 8.5",
  "M6.5 12 L11 12 M13 12 L17.5 12 M11 9.5 L13 14.5",
  "M7.5 9.5 H16.5 M7.5 12 H16.5 M7.5 14.5 H16.5",
  "M8 13.5 L12 9.5 L16 13.5",
];

function GroupMark({ group, className = "" }: { group: number; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden focusable="false" className={className}>
      <path d={HEX} fill="none" stroke="currentColor" strokeWidth="1.1" opacity="0.55" />
      <path
        d={CUTS[group % CUTS.length]}
        fill={group % CUTS.length === 0 ? "currentColor" : "none"}
        stroke="currentColor"
        strokeWidth="1.3"
        strokeLinecap="round"
      />
    </svg>
  );
}

function VendorMark({ slug, className = "" }: { slug: keyof typeof VENDOR_MARKS; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden focusable="false" className={className}>
      <path d={VENDOR_MARKS[slug].d} fill="currentColor" />
    </svg>
  );
}

export function TechStrip({ tech }: { tech: Dictionary["techStrip"] }) {
  return (
    <section className="py-16 md:py-24">
      <div className="shell">
        <h2 className="t-h2 max-w-[18ch]">{tech.title}</h2>

        <div className="mt-10 md:mt-14">
          {tech.groups.map((group, gi) => (
            <section key={group.label} className="reg">
              <h3 className="reg__head">
                <GroupMark group={gi} className="reg__head-mark" />
                {group.label}
              </h3>

              <ul className="reg__grid">
                {group.items.map((item) => {
                  const slug = MARK_OF[item];
                  return (
                    <li key={item} className="reg__cell">
                      <span className="reg__mark">
                        {slug ? (
                          <VendorMark slug={slug} className="h-full w-full" />
                        ) : (
                          <GroupMark group={gi} className="h-full w-full" />
                        )}
                      </span>
                      <span className="reg__name">{item}</span>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      </div>
    </section>
  );
}
