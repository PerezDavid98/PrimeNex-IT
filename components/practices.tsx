import Image from "next/image";
import type { Dictionary } from "@/lib/i18n/dictionaries";
import { Tilt } from "./ui/tilt";

/**
 * The four practices as photographed tiles — the workhorse pattern on the
 * reference site, and the reason its pages feel substantial rather than empty.
 *
 * The photographs are decorative: each tile's heading names the practice and
 * the line under it says what it covers, so the image adds nothing a reader
 * needs. That is why alt is empty — announcing "two people looking at a
 * warehouse" before the words "ERP and supply chain" would be noise, not
 * information.
 */
const MEDIA = [
  { src: "/img/analysis.jpg", position: "object-center" },
  { src: "/img/advisory.jpg", position: "object-center" },
  /* The orange warehouse and the wooden desk of charts were chosen for a
     white page and they fought a dark one: both are high-key and warm, and
     on black they read as two lit windows rather than two photographs. The
     replacements are already dark — a receding warehouse aisle and a fibre
     patch panel whose cable happens to be this brand's own steel-teal — so
     the scrim has almost nothing left to do. */
  { src: "/img/inventory.jpg", position: "object-center" },
  { src: "/img/integration.jpg", position: "object-[center_30%]" },
];

export function Practices({ services }: { services: Dictionary["services"] }) {
  return (
    <section className="py-16 md:py-24">
      <div className="shell">
        <div className="max-w-[46rem]">
          <h2 className="t-h2">{services.title}</h2>
          <p className="t-lede mt-5">{services.lede}</p>
        </div>

        <ul className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {services.groups.map((group, i) => (
            <li key={group.tab}>
              <Tilt className="tilt h-full">
              <a href="#services" className="tile h-full">
                <span className="tile__media">
                  <Image
                    src={MEDIA[i].src}
                    alt=""
                    fill
                    /* The first tile is the first image a phone sees and is the
                       page's LCP candidate once the headline is painted, so it
                       is fetched eagerly and the rest stay lazy. */
                    priority={i === 0}
                    loading={i === 0 ? undefined : "lazy"}
                    sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
                    className={`object-cover ${MEDIA[i].position}`}
                  />
                </span>
                <span className="tile__body">
                  <span className="t-h3 block">{group.tab}</span>
                  <span className="t-body mt-2.5 block text-[0.9375rem]">
                    {group.headline}
                  </span>
                </span>
              </a>
              </Tilt>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
