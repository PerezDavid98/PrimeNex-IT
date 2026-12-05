import Image from "next/image";
import type { Dictionary } from "@/lib/i18n/dictionaries";
import { site } from "@/lib/content";
import { Symptoms } from "./symptoms";
import { PointerLight } from "./ui/pointer-light";

/**
 * Glass over a photograph.
 *
 * Glass needs something behind it or it is an expensive way to draw a flat
 * panel, and the faceted SVG that used to sit here was too quiet to refract.
 * This architecture frame does the job properly: near-black down the left
 * where the words go, so the type keeps full contrast, and lit geometry on the
 * right for the panel to catch. Its angular faces also rhyme with the logo's,
 * which is why this frame and not a landscape.
 *
 * The SVG facets are gone with it. The photograph already carries the
 * geometry, and two geometric layers fight rather than compound.
 *
 * The live field is drawn over the photograph, not under it: the ground, the
 * photograph and its scrim sit beneath the field's canvas (see field.css), so
 * the network moves across the whole first screen, building included. That is
 * why this section is deliberately not a stacking context: an isolated hero
 * would hold all of its layers above the canvas.
 */
export function Hero({
  hero,
  cta,
  symptoms,
}: {
  hero: Dictionary["hero"];
  cta: Dictionary["cta"];
  symptoms: Dictionary["symptoms"];
}) {
  return (
    <section id="top" className="relative overflow-hidden">
      <Image
        src="/img/hero-architecture.jpg"
        alt=""
        fill
        preload
        fetchPriority="high"
        sizes="100vw"
        className="object-cover object-right"
      />

      {/* The scrim. Contrast on the type cannot depend on which part of a
          photograph happens to be behind it, so the ground is darkened to a
          known value first and the image reads through it. */}
      <div aria-hidden className="hero-scrim" />

      <PointerLight className="lit absolute inset-0" />

      <div className="shell relative z-10 pt-28 pb-8 md:pt-36 md:pb-20">
        <div /* Lighter padding on a phone: the panel's own inset was taking 56px
              off the headline's measure and pushing four of the six languages
              to a fifth line. */
          className="glass glass-edge settle max-w-[54rem] rounded-[1.5rem] border border-white/15 bg-white/[0.07] p-5 sm:rounded-[1.75rem] sm:p-8 md:p-11">
          <p className="t-ref">{site.location}</p>
          <h1 className="t-display mt-5 max-w-[20ch]">{hero.headline}</h1>
          <p className="t-lede mt-6 max-w-[52ch]">{hero.lede}</p>

          <div className="mt-8 flex flex-wrap gap-3">
            <a href="#contact" className="btn btn-solid">
              {cta.startProject}
            </a>
            <a href="#services" className="btn btn-onNight">
              {cta.services}
            </a>
          </div>
        </div>

        <div className="mt-12 md:mt-16">
          <Symptoms symptoms={symptoms} onNight />
        </div>
      </div>
    </section>
  );
}
