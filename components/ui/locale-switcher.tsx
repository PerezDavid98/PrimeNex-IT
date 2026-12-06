"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, type CSSProperties } from "react";
import { locales, type Locale } from "@/lib/i18n/config";
import { LOCALE_COOKIE } from "@/lib/i18n/negotiate";
import { pageOfSlug, pathFor, type PageKey } from "@/lib/routes";

/**
 * Language switcher.
 *
 * Built on <details> holding real <a> links, for three reasons that a custom
 * dropdown or a <select> would each give up:
 *   1. Crawlers follow links, so Google discovers all six locales from any page.
 *   2. It works before hydration and with JavaScript disabled.
 *   3. <details> brings its own keyboard model and disclosure semantics, so
 *      there is no hand-rolled focus trap to get wrong.
 *
 * Escape-to-close and click-outside are progressive enhancement layered on top.
 *
 * The visitor's choice persists without needing JavaScript at click time: being
 * on /de is itself the signal, and an effect writes the cookie the proxy reads
 * at "/". Accept-Language is a hint; this is the explicit answer, and it wins.
 */
export function LocaleSwitcher({
  active,
  label,
  changeLabel,
}: {
  active: Locale;
  label: string;
  changeLabel: string;
}) {
  const ref = useRef<HTMLDetailsElement>(null);
  const current = locales.find((l) => l.code === active) ?? locales[0];

  /* Changing language keeps the reader where they are. The addresses are
     translated, so /es/capacidades and /de/kompetenzen are the same page;
     without this, every language change dropped them back at the front
     door, which on the old single page was invisible and is not any more. */
  const here = usePathname();
  const page: PageKey | "home" = (() => {
    const slug = here.split("/").filter(Boolean)[1];
    if (!slug) return "home";
    return pageOfSlug(active, slug) ?? "home";
  })();

  useEffect(() => {
    // 1 year, Lax: a language preference is not sensitive and must survive
    // arriving from an external link.
    document.cookie = `${LOCALE_COOKIE}=${active};path=/;max-age=31536000;samesite=lax`;
  }, [active]);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;

    const close = () => node.removeAttribute("open");

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || !node.hasAttribute("open")) return;
      close();
      node.querySelector("summary")?.focus();
    };

    const onPointerDown = (event: PointerEvent) => {
      if (node.hasAttribute("open") && !node.contains(event.target as Node)) close();
    };

    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, []);

  return (
    <details ref={ref} className="lang">
      <summary className="lang__trigger">
        {/* Named in its own language wherever there is room for it, and by its
            code where there is not — "Português" is nine characters and pushes
            the header off a 320px screen. The full endonym is always in the
            open list and always in the accessible name.

            Never a flag: flags are countries, and no flag stands for a
            language — Spanish is not Spain, and 中文 is not one country.

            Its name is built from what it shows, not laid over it: someone
            steering by voice says the word on the button, so where the code
            is what shows, the code is in the name too. */}
        <span className="sr-only">{label}: </span>
        <span className="hidden min-[480px]:inline">{current.label}</span>
        <span className="min-[480px]:hidden">
          {current.code.toUpperCase()}
          <span className="sr-only"> {current.label}</span>
        </span>
        <span className="sr-only">. {changeLabel}</span>
        <ChevronGlyph />
      </summary>

      <ul className="lang__list">
        {locales.map((locale, i) => {
          const isActive = locale.code === active;
          return (
            /* The index drives the stagger: each row arrives a beat after the
               one above it, which is the whole interaction. It is a custom
               property rather than six hand-written delays because the list
               is generated. */
            <li key={locale.code} style={{ "--i": i } as CSSProperties}>
              <a
                href={pathFor(page, locale.code)}
                hrefLang={locale.hreflang}
                lang={locale.htmlLang}
                aria-current={isActive ? "true" : undefined}
                className="lang__option"
              >
                {/* Each language named in its own language, always. */}
                <span className="lang__name">{locale.label}</span>

                {/* The code, set in the reference column the way every other
                    table on this site sets its reference. It is uppercase
                    because ISO 639 is uppercase, not because small caps were
                    going spare.

                    The current language is marked three ways that survive
                    greyscale: the accent bar at the left edge, the heavier
                    weight, and aria-current for anything that is listening.
                    Never colour alone. */}
                <span aria-hidden className="lang__code">
                  {locale.code.toUpperCase()}
                </span>
              </a>
            </li>
          );
        })}
      </ul>

    </details>
  );
}

function ChevronGlyph() {
  return (
    <svg
      width="9"
      height="6"
      viewBox="0 0 11 7"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.3"
      aria-hidden
      focusable="false"
      className="lang__chevron shrink-0"
    >
      <path d="M1 1l4.5 4.5L10 1" />
    </svg>
  );
}
