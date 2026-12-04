"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { SECTION_IDS, site } from "@/lib/content";
import type { Dictionary } from "@/lib/i18n/dictionaries";
import type { Locale } from "@/lib/i18n/config";
import { Wordmark } from "./ui/wordmark";
import { LocaleSwitcher } from "./ui/locale-switcher";

export function SiteHeader({
  locale,
  nav,
  cta,
  a11y,
  phone,
  email,
}: {
  locale: Locale;
  nav: Dictionary["nav"];
  cta: Dictionary["cta"];
  a11y: Dictionary["a11y"];
  phone: string;
  email: string;
}) {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState<string | null>(null);
  const navRef = useRef<HTMLElement>(null);

  const items = SECTION_IDS.map((id) => ({ id, label: nav[id] }));

  /* One pane of glass for the whole nav, not one per link. It is moved to
     whichever link the pointer or the focus is on, so travelling along the
     nav reads as the same pane sliding under your hand rather than four
     separate hovers blinking on and off. Position and width are written
     straight to custom properties: no React render per hover.

     When the pane is hidden it must not slide in from wherever it was last
     seen, so the first placement happens with the travel transition off
     and the pane simply springs up in place. */
  const movePill = useCallback((link: HTMLElement) => {
    const el = navRef.current;
    if (!el) return;
    const shown = el.dataset.pill === "on";
    if (!shown) el.style.setProperty("--pill-travel", "0s");
    el.style.setProperty("--pill-x", `${link.offsetLeft}px`);
    el.style.setProperty("--pill-w", `${link.offsetWidth}px`);
    if (!shown) {
      void el.offsetWidth;
      el.style.removeProperty("--pill-travel");
    }
    el.dataset.pill = "on";
  }, []);

  const hidePill = useCallback(() => {
    const el = navRef.current;
    if (el) el.dataset.pill = "off";
  }, []);

  /* Which section is being read: the one crossing the middle of the
     viewport. Marked with a dot under its link, and announced as the
     current location. */
  useEffect(() => {
    const targets = SECTION_IDS.map((id) => document.getElementById(id)).filter(
      (node): node is HTMLElement => node !== null,
    );
    if (!targets.length) return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) setCurrent(entry.target.id);
        }
      },
      { rootMargin: "-45% 0px -50% 0px" },
    );
    targets.forEach((node) => observer.observe(node));
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [open]);

  return (
    <header
      /* Dark over the dark hero, paper once past it — otherwise a white bar
         sits on top of a near-black band and reads as a mistake. */
      data-solid={scrolled}
      className="site-header glass-edge fixed inset-x-0 top-0 z-50 transition-colors duration-300"
    >
      <div className="shell flex h-16 items-center justify-between gap-4 md:h-[4.5rem]">
        <a href={`/${locale}`} aria-label={a11y.home} className="flex min-h-11 shrink-0 items-center">
          <Wordmark onNight={!scrolled} />
        </a>

        <nav
          ref={navRef}
          aria-label={a11y.mainNav}
          data-pill="off"
          className="nav hidden lg:flex"
          onPointerLeave={hidePill}
          onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget as Node | null)) hidePill();
          }}
        >
          <span aria-hidden className="nav-pill" />
          {items.map((item) => (
            <a
              key={item.id}
              href={`#${item.id}`}
              aria-current={current === item.id ? "location" : undefined}
              onPointerEnter={(event) => movePill(event.currentTarget)}
              onFocus={(event) => movePill(event.currentTarget)}
              className="nav-link"
            >
              <span className="nav-link__label">{item.label}</span>
            </a>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          <LocaleSwitcher
            active={locale}
            label={a11y.language}
            changeLabel={a11y.changeLanguage}
          />

          <a href="#contact" className="btn btn-solid hidden lg:inline-flex">
            {cta.startProject}
          </a>

          <button
            type="button"
            onClick={() => setOpen((value) => !value)}
            aria-expanded={open}
            aria-controls="mobile-nav"
            aria-label={open ? a11y.closeMenu : a11y.openMenu}
            className="header-link flex min-h-11 min-w-11 items-center justify-end gap-2 lg:hidden"
          >
            <span className="hidden min-[380px]:inline">{open ? a11y.close : a11y.menu}</span>
            <span aria-hidden className="relative block h-2.5 w-4">
              <span
                className={`absolute left-0 block h-px w-4 bg-current transition-all duration-200 ${
                  open ? "top-1 rotate-45" : "top-0"
                }`}
              />
              <span
                className={`absolute left-0 block h-px w-4 bg-current transition-all duration-200 ${
                  open ? "top-1 -rotate-45" : "top-2.5"
                }`}
              />
            </span>
          </button>
        </div>
      </div>

      <div
        id="mobile-nav"
        data-open={open}
        aria-hidden={!open}
        /* text-ink explicitly: the drawer lives inside the header, and the
           header is white-on-transparent over the hero, so without this the
           links inherit white and vanish on their own pale background. */
        className="drawer fixed inset-x-0 top-16 bottom-0 z-40 overflow-y-auto border-t border-rule bg-paper/85 text-ink md:top-[4.5rem] lg:hidden"
      >
        <nav aria-label={a11y.mobileNav} className="shell flex flex-col py-4">
          {items.map((item, i) => (
            <a
              key={item.id}
              href={`#${item.id}`}
              onClick={() => setOpen(false)}
              tabIndex={open ? undefined : -1}
              className={`flex min-h-11 items-center px-4 py-5 ${i % 2 === 0 ? "bg-band" : ""}`}
            >
              <span className="t-h3">{item.label}</span>
            </a>
          ))}
          <a
            href="#contact"
            onClick={() => setOpen(false)}
            tabIndex={open ? undefined : -1}
            className="btn btn-solid mt-6"
          >
            {cta.startProject}
          </a>
          <p className="t-body mt-8 text-[0.9375rem]">
            {site.location}
            <br />
            <a href={`tel:${site.phoneHref}`} tabIndex={open ? undefined : -1} className="inline-flex min-h-11 items-center">
              {phone}
            </a>
            <br />
            <a href={`mailto:${email}`} tabIndex={open ? undefined : -1} className="inline-flex min-h-11 items-center">
              {email}
            </a>
          </p>
        </nav>
      </div>
    </header>
  );
}
