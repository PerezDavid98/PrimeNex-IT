import Image from "next/image";
import type { Dictionary } from "@/lib/i18n/dictionaries";
import { Tilt } from "./ui/tilt";

/**
 * The four practices as photographs under floating glass.
 *
 * Laid out wide, narrow, narrow, wide, so the two rows cross over and the eye
 * zigzags rather than reading four equal boxes in a strip. Each caption is a
 * pane of glass over its own photograph, which is the one place glass earns
 * its cost: there is real detail behind it to soften.
 *
 * The photographs are decorative: each tile's heading names the practice and
 * the line under it says what it covers, so the image adds nothing a reader
 * needs. That is why alt is empty: announcing "two people looking at a
 * warehouse" before the words "ERP and supply chain" would be noise, not
 * information.
 */
const MEDIA = [
  { src: "/img/analysis.jpg", position: "object-center", wide: true },
  { src: "/img/advisory.jpg", position: "object-center", wide: false },
  /* The orange warehouse and the wooden desk of charts were chosen for a
     white page and they fought a dark one: both are high-key and warm, and
     on black they read as two lit windows rather than two photographs. The
     replacements are already dark (a receding warehouse aisle and a fibre
     patch panel whose cable happens to be this brand's own steel-teal), so
     the scrim has almost nothing left to do. */
  { src: "/img/inventory.jpg", position: "object-center", wide: false },
  { src: "/img/integration.jpg", position: "object-[center_30%]", wide: true },
];

/* The frame is oversized for the drift, so the request is a little larger
   than the tile. Every tile is below the fold on every screen, which is why
   none of them is preloaded: a preload here would only compete with the
   hero's photograph, which is the page's actual LCP. */
const SIZES_WIDE = "(min-width: 1024px) 900px, (min-width: 640px) 50vw, 100vw";
const SIZES_NARROW = "(min-width: 1024px) 460px, (min-width: 640px) 50vw, 100vw";

export function Practices({ services }: { services: Dictionary["services"] }) {
  return (
    <section data-nav="services" className="py-16 md:py-24">
      <div className="shell">
        <div className="max-w-[46rem]">
          <h2 className="t-h2">{services.title}</h2>
          <p className="t-lede mt-5">{services.lede}</p>
        </div>

        <ul className="pr-grid mt-12">
          {services.groups.map((group, i) => {
            const media = MEDIA[i % MEDIA.length];
            return (
              <li key={group.tab} className={media.wide ? "pr-cell pr-cell--wide" : "pr-cell"}>
                <Tilt className="pr" max={media.wide ? 5 : 8}>
                  <a href="#services" className="d3__body d3-light pr__card">
                    <span className="pr__media">
                      <span className="pr__photo">
                        <Image
                          src={media.src}
                          alt=""
                          fill
                          loading="lazy"
                          sizes={media.wide ? SIZES_WIDE : SIZES_NARROW}
                          className={`object-cover ${media.position}`}
                        />
                      </span>
                    </span>

                    <span className="pr__cap d3-z d3-z3d">
                      <span className="pr__title t-h3 d3-z">{group.tab}</span>
                      <span className="pr__meta d3-z">{group.headline}</span>
                    </span>
                  </a>
                </Tilt>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
