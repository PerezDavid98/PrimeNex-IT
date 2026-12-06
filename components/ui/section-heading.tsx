import type { ReactNode } from "react";

/**
 * A section opens with a rule and a heading. No eyebrow label above it: the
 * heading already says what the section is, and a second tracked-out line
 * restating it in miniature is the commonest piece of template chrome there
 * is.
 */
export function SectionHeading({
  title,
  children,
  lead = false,
}: {
  title: string;
  children?: ReactNode;
  /** True where this section opens a page of its own: then its title is the
      page's heading, not a heading inside somebody else's. The size does not
      change, only what it is. */
  lead?: boolean;
}) {
  const H = lead ? "h1" : "h2";

  return (
    <header className="rule-head pt-7">
      <H className="t-h2">{title}</H>
      {children ? <div className="t-lede mt-5">{children}</div> : null}
    </header>
  );
}
