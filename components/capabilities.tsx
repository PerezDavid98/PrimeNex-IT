import type { Dictionary } from "@/lib/i18n/dictionaries";
import { STACK_LOGOS } from "@/lib/stack-logos";
import { ScrollStory, type StoryStep } from "./ui/scroll-story";

/**
 * Capabilities, read like the statement: one discipline per turn of the
 * scroll, its tools as tokens beside a frame that opens the discipline's
 * photograph with the same tools' marks floating over it.
 *
 * The tokens carry the names; the marks in the frame are decoration.
 */
const PHOTOS = [
  { src: "/img/reporting.jpg", position: "50% 50%" },
  { src: "/img/advisory.jpg", position: "50% 50%" },
  { src: "/img/records.jpg", position: "50% 44%" },
  { src: "/img/supply-chain.jpg", position: "47% 50%" },
  { src: "/img/analysis.jpg", position: "50% 50%" },
  { src: "/img/integration.jpg", position: "74% 80%" },
  { src: "/img/inventory.jpg", position: "50% 50%" },
];

const MAX_MARKS = 9;

export function Capabilities({
  capabilities,
}: {
  capabilities: Dictionary["capabilities"];
}) {
  const steps: StoryStep[] = capabilities.items.map((item, i) => {
    const marks = [
      ...new Set(
        [item.title, ...item.includes]
          .map((name) => STACK_LOGOS[name]?.src)
          .filter((src): src is string => Boolean(src)),
      ),
    ].slice(0, MAX_MARKS);

    return {
      label: item.title,
      title: item.title,
      kicker: item.caption,
      chips: item.includes.map((name) => ({ name, logo: STACK_LOGOS[name]?.src })),
      photo: PHOTOS[i % PHOTOS.length],
      marks,
    };
  });

  return (
    <ScrollStory
      id="capabilities"
      title={capabilities.title}
      lede={capabilities.lede}
      railLabel={capabilities.label}
      steps={steps}
    />
  );
}
