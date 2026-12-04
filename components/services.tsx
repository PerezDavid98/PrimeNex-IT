import type { Dictionary } from "@/lib/i18n/dictionaries";
import { ScrollStory, type StoryStep } from "./ui/scroll-story";

/**
 * The four practices, read like the statement: the section pins and the
 * scroll turns one practice at a time, its photograph opening out of a
 * lineup of four. Each practice is its name, one line, and the three things
 * it covers, as keywords rather than paragraphs.
 *
 * The photographs are decorative: every practice is named in the text.
 */
const PHOTOS = [
  { src: "/img/analysis.jpg", position: "50% 50%" },
  { src: "/img/advisory.jpg", position: "50% 50%" },
  { src: "/img/inventory.jpg", position: "50% 50%" },
  { src: "/img/integration.jpg", position: "50% 30%" },
];

export function Services({ services }: { services: Dictionary["services"] }) {
  const steps: StoryStep[] = services.groups.map((group, i) => ({
    label: group.tab,
    title: group.tab,
    kicker: group.headline,
    points: group.items.map((item) => item.title),
    photo: PHOTOS[i % PHOTOS.length],
  }));

  return (
    <ScrollStory
      id="services"
      title={services.title}
      lede={services.lede}
      railLabel={services.label}
      steps={steps}
    />
  );
}
