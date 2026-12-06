import type { Dictionary } from "@/lib/i18n/dictionaries";
import { SectionHeading } from "./ui/section-heading";
import { HoverTabs } from "./ui/hover-tabs";
import { Partners } from "./partners";

export function About({
  about,
  partners,
  lead = false,
}: {
  lead?: boolean;
  about: Dictionary["about"];
  partners: Dictionary["partners"];
}) {
  return (
    <section id="about" className="scroll-mt-20 section-y">
      <div className="shell">
        <SectionHeading title={about.title} lead={lead} />

        {/* Mission and vision: two panes of the same glass. */}
        <div className="mt-12 grid gap-5 md:mt-16 lg:grid-cols-2 lg:gap-6">
          {[
            { label: about.missionLabel, body: about.mission },
            { label: about.visionLabel, body: about.vision },
          ].map((block) => (
            <div key={block.label} className="about-card">
              <h3 className="t-h3">{block.label}</h3>
              <p className="t-body mt-4 max-w-[60ch]">{block.body}</p>
            </div>
          ))}
        </div>

        <div className="mt-16 md:mt-24">
          <div className="rule-entry grid gap-x-12 gap-y-3 pt-5 lg:grid-cols-[18rem_1fr]">
            <h3 className="t-h3">{about.objectivesLabel}</h3>
            <p className="t-body text-[0.9375rem]">{about.objectivesLede}</p>
          </div>

          {/* The objectives open under the pointer: the list is the control,
              and the panel beside it shows the one being rested on. It also
              walks itself, because a reader on a phone has no pointer and a
              reader on a laptop has no reason to guess that the list moves;
              either way they would otherwise read the first of five and
              scroll on. It stops the moment anyone takes hold of it. */}
          <HoverTabs
            id="objective"
            label={about.objectivesLabel}
            items={about.objectives.map((objective) => ({
              title: objective.title,
              body: objective.body,
            }))}
            numeral
            count
            autoplay
            className="mt-8 grid gap-5 lg:mt-10 lg:grid-cols-[minmax(0,25rem)_1fr] lg:gap-8"
          />
        </div>

        {/* Who we work with and what we hold: the evidence under everything
            above it, which is why it sits here and not between the symptoms
            and the services. */}
        <div className="mt-16 md:mt-24">
          <Partners partners={partners} />
        </div>

        {/* The commitment, set as a printed pull quote. */}
        <blockquote className="rule-head mt-16 pt-8 md:mt-24">
          <p className="t-h2 max-w-[46rem] italic">{about.commitment}</p>
        </blockquote>
      </div>
    </section>
  );
}
