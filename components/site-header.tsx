"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { SECTION_IDS, site, type SectionId } from "@/lib/content";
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
  const [current, setCurrent] = useState<SectionId | null>(null);
  const navRef = useRef<HTMLElement>(null);
  const hovering = useRef(false);

  const items = SECTION_IDS.map((id) => ({ id, label: nav[id] }));

  /* One pane of glass for the whole nav, not one per link. It is moved to
     whichever link the pointer or the focus is on, so travelling along the
     nav reads as the same pane sliding under your hand rather than four
     separate hovers blinking on and off. Position and width are written
     straight to custom properties: no React render per hover.

     When the pane is hidden it must not slide in from wherever it was last
     seen, so the first placement happens with the travel transition off
     and the pane simply springs up in place. */
  const placePill = useCallback((link: HTMLElement, mode: "on" | "rest") => {
    const el = navRef.current;
    if (!el) return;
    const shown = el.dataset.pill === "on" || el.dataset.pill === "rest";
    if (!shown) el.style.setProperty("--pill-travel", "0s");
    el.style.setProperty("--pill-x", `${link.offsetLeft}px`);
    el.style.setProperty("--pill-w", `${link.offsetWidth}px`);
    if (!shown) {
      void el.offsetWidth;
      el.style.removeProperty("--pill-travel");
    }
    el.dataset.pill = mode;
  }, []);

  const movePill = useCallback(
    (link: HTMLElement) => {
      hovering.current = true;
      placePill(link, "on");
    },
    [placePill],
  );

  /* When the pointer leaves, the pane goes home: it settles under the
     section being read, so the header always says where the reader is,
     and only sinks away above the first section. */
  const restPill = useCallback(() => {
    hovering.current = false;
    const el = navRef.current;
    if (!el) return;
    const link = el.querySelector<HTMLElement>('a[aria-current="location"]');
    if (link) placePill(link, "rest");
    else el.dataset.pill = "off";
  }, [placePill]);

  useEffect(() => {
    if (!hovering.current) restPill();
  }, [current, restPill]);

  /* Which section is being read: the one crossing a line 40% of the way
     down the viewport. Every section answers to one of the four links,
     through its id or a data-nav naming the link it belongs to, so the
     header follows the reader through the whole page rather than only
     the four anchors. Measured once per frame while scrolling. */
  useEffect(() => {
    const sections = [...document.querySelectorAll<HTMLElement>("main > section")];
    if (!sections.length) return;
    const ids: readonly string[] = SECTION_IDS;
    /* A section that names no link belongs to the one before it (the
       Statement reads as part of Services); above the first link, none. */
    let previous: SectionId | null = null;
    const owners = sections.map((section) => {
      const value = section.dataset.nav ?? section.id;
      if (section.id === "top") previous = null;
      else if (ids.includes(value)) previous = value as SectionId;
      return previous;
    });
    const linkOf = (section: HTMLElement) => owners[sections.indexOf(section)] ?? null;
    let raf = 0;
    const measure = () => {
      raf = 0;
      const line = window.innerHeight * 0.4;
      let found: SectionId | null = null;
      for (const section of sections) {
        const box = section.getBoundingClientRect();
        if (box.top <= line && box.bottom > line) {
          found = linkOf(section);
          break;
        }
      }
      // The last section may be too short to ever reach the line.
      const doc = document.documentElement;
      if (window.scrollY > 0 && window.scrollY + window.innerHeight >= doc.scrollHeight - 4) found = "contact";
      setCurrent(found);
    };
    const onScroll = () => {
      if (!raf) raf = window.requestAnimationFrame(measure);
    };
    measure();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      if (raf) window.cancelAnimationFrame(raf);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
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
    <>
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
            onPointerLeave={restPill}
            onBlur={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget as Node | null)) restPill();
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
              {/* On a phone the links live in the drawer, so the button itself
                  says where the reader is: the section's name with a lit point,
                  and "Menu" only above the first section. */}
              <span key={open ? "open" : (current ?? "menu")} className="where hidden min-[380px]:inline-flex">
                {!open && current ? <span aria-hidden className="where__dot" /> : null}
                {open ? a11y.close : current ? nav[current] : a11y.menu}
              </span>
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
      </header>

      <div
        id="mobile-nav"
        data-open={open}
        aria-hidden={!open}
        /* Beside the header, not inside it: the header's backdrop-filter
           makes it the containing block for anything fixed within it, which
           held this panel to the header's own height, 1px tall once inset.
           text-ink explicitly, so the links never take the header's colour. */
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
    </>
  );
}
