/**
 * The icon set.
 *
 * Four marks, and each one means a single thing wherever it appears:
 *
 *   ArrowRight   goes on with this page. Every button that takes the reader
 *                to the next step, in the hero, in the practices, in the
 *                capabilities panel, is this mark and no other.
 *   ArrowOut     leaves the site.
 *   ChevronDown  opens or closes something in place.
 *   ChevronRight moves along a list.
 *
 * They used to be local to the file that drew them: five arrows across four
 * components, two of them on the same button in two places. Two marks that
 * differ are read as two different things, so the same button in two parts
 * of a page has to carry the same one.
 *
 * Geometry is here; size and colour are in icons.css, and a section may
 * narrow or recolour a mark through a class of its own. Which mark it is
 * stays with the meaning.
 */

const base = {
  "aria-hidden": true,
  focusable: "false" as const,
  viewBox: "0 0 24 24",
};

function mark(className?: string, kind?: string) {
  return [`i i-${kind}`, className].filter(Boolean).join(" ");
}

/** Forward, on this page. */
export function ArrowRight({ className }: { className?: string }) {
  return (
    <svg {...base} className={mark(className, "arrow")}>
      <path d="M5 12h13M13 6l6 6-6 6" />
    </svg>
  );
}

/** Away, to another site. */
export function ArrowOut({ className }: { className?: string }) {
  return (
    <svg {...base} className={mark(className, "out")}>
      <path d="M8 16 16 8M9.5 8H16v6.5" />
    </svg>
  );
}

/** Opens and closes in place. */
export function ChevronDown({ className }: { className?: string }) {
  return (
    <svg {...base} className={mark(className, "down")}>
      <path d="m7 10 5 5 5-5" />
    </svg>
  );
}

/** Along a list. */
export function ChevronRight({ className }: { className?: string }) {
  return (
    <svg {...base} className={mark(className, "next")}>
      <path d="m10 7 5 5-5 5" />
    </svg>
  );
}
