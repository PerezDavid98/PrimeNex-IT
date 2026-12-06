import { ArrowRight } from "./icons";

/**
 * The button that asks for the work.
 *
 * There is one of these in the hero, one under the capabilities, one in the
 * header and one at the foot of the page, and until now they were four
 * buttons: four labels for the same thing, two of them with an arrow and two
 * without, and of the two arrows one pointed right and the other pointed out
 * of the page. A reader who meets the same button twice and finds it changed
 * stops believing that two things that look alike do the same thing.
 *
 * So it is one component with one label, one mark, and one destination,
 * written down once.
 */
export function Cta({
  label,
  href = "#contact",
  className,
  onClick,
  tabIndex,
}: {
  label: string;
  href?: string;
  className?: string;
  onClick?: () => void;
  tabIndex?: number;
}) {
  return (
    <a
      href={href}
      onClick={onClick}
      tabIndex={tabIndex}
      className={["btn btn-solid", className].filter(Boolean).join(" ")}
    >
      {label}
      <ArrowRight />
    </a>
  );
}
