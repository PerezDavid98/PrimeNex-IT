import type { Dictionary } from "@/lib/i18n/dictionaries";
import type { Locale } from "@/lib/i18n/config";
import { site } from "@/lib/content";
import { PAGE_KEYS, pathFor } from "@/lib/routes";
import { Wordmark } from "./ui/wordmark";
import { Cta } from "./ui/cta";

export function SiteFooter({
  locale,
  footer,
  nav,
  serviceTabs,
  whatsappHref,
  whatsappLabel,
}: {
  locale: Locale;
  footer: Dictionary["footer"];
  nav: Dictionary["nav"];
  serviceTabs: string[];
  whatsappHref: string;
  whatsappLabel: string;
}) {
  return (
    <footer className="night mt-12">
      <div className="shell">
        {/* The closing line is a sentence, not a display slab with an arrow. */}
        <div className="max-w-[40rem] section-y">
          <p className="t-h2">{footer.readyLine}</p>
          <p className="t-body mt-5">{footer.blurb}</p>
          <Cta label={footer.readyLabel} href={pathFor("contact", locale)} className="mt-7" />
        </div>

        <div className="grid gap-x-10 gap-y-9 border-t border-white/15 py-12 sm:grid-cols-2 lg:grid-cols-4">
          {/* The wordmark stands alone here. The address used to sit under
              it, and an address is the one line on a footer that tells a
              reader how small a company is before they have read a word of
              what it does. It is still in the structured data, where a
              search engine reads it and a visitor does not. */}
          <div>
            <Wordmark size="md" onNight />
          </div>

          <nav aria-label={footer.servicesLabel}>
            <h2 className="t-h4">{footer.servicesLabel}</h2>
            <ul className="mt-3 space-y-1">
              {serviceTabs.map((tab) => (
                <li key={tab}>
                  <a href={pathFor("services", locale)} className="link-night inline-flex min-h-11 min-w-11 items-center text-[0.9375rem]">
                    {tab}
                  </a>
                </li>
              ))}
            </ul>
          </nav>

          <nav aria-label={footer.companyLabel}>
            <h2 className="t-h4">{footer.companyLabel}</h2>
            <ul className="mt-3 space-y-1">
              {PAGE_KEYS.map((id) => (
                <li key={id}>
                  <a href={pathFor(id, locale)} className="link-night inline-flex min-h-11 min-w-11 items-center text-[0.9375rem]">
                    {nav[id]}
                  </a>
                </li>
              ))}
            </ul>
          </nav>

          <div>
            <h2 className="t-h4">{footer.contactLabel}</h2>
            <ul className="mt-3 space-y-1 text-[0.9375rem] text-ink/70">
              <li>
                <a href={`tel:${site.phoneHref}`} className="link-night inline-flex min-h-11 min-w-11 items-center">
                  {site.phone}
                </a>
              </li>
              <li>
                <a
                  href={whatsappHref}
                  target="_blank"
                  rel="noreferrer"
                  className="link-night inline-flex min-h-11 min-w-11 items-center"
                >
                  {whatsappLabel}
                </a>
              </li>
              <li>
                <a
                  href={`mailto:${site.email}`}
                  className="link-night inline-flex min-h-11 min-w-11 items-center [overflow-wrap:anywhere]"
                >
                  {site.email}
                </a>
              </li>
              <li>
                <a
                  href={site.linkedin}
                  target="_blank"
                  rel="noreferrer"
                  className="link-night inline-flex min-h-11 min-w-11 items-center"
                >
                  LinkedIn
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-3 border-t border-white/15 py-6 text-[0.875rem] text-ink/55">
          <p>
            © {new Date().getFullYear()} {site.name}. {footer.rights} · {site.domain} ·{" "}
            <span className="t-fig">{locale}</span>
          </p>

          {/* Two of the technology marks are licensed CC BY-SA, which asks
              for credit and a link to the licence. One quiet word opens it. */}
          <button type="button" popoverTarget="logo-credits" className="credits-btn">
            {footer.credits}
          </button>
          <div id="logo-credits" popover="auto" className="credits">
            <p>
              PHP: Colin Viebrock,{" "}
              <a href="https://creativecommons.org/licenses/by-sa/4.0/" rel="license noreferrer" target="_blank" className="link-night">
                CC BY-SA 4.0
              </a>
            </p>
            <p className="mt-2">
              Jenkins:{" "}
              <a href="https://www.jenkins.io/" rel="noreferrer" target="_blank" className="link-night">
                jenkins.io
              </a>
              ,{" "}
              <a href="https://creativecommons.org/licenses/by-sa/3.0/" rel="license noreferrer" target="_blank" className="link-night">
                CC BY-SA 3.0
              </a>
            </p>
          </div>
        </div>
      </div>
    </footer>
  );
}
