import type { CSSProperties } from "react";
import type { Dictionary } from "@/lib/i18n/dictionaries";
import { site } from "@/lib/content";
import { SectionHeading } from "./ui/section-heading";
import { WhatsAppGlyph } from "./ui/channels";
import { Tilt } from "./ui/tilt";

/**
 * Contact, without a form.
 *
 * There was a six-field form here with country selection and per-field
 * validation. It is gone, at the client's instruction, and the instruction is
 * right: a form on a site this size asks a stranger to fill in six boxes and
 * then wait, while WhatsApp puts them in a conversation in one tap, on the
 * channel this market actually uses. It also removes the delivery problem
 * entirely. There is no longer anything to configure and nothing that can
 * silently swallow a lead.
 *
 * The one action is lit from behind in its own green and comes forward to
 * meet the pointer. Everything else is a card of glass beside it.
 */
export function Contact({
  contact,
  whatsappHref,
  whatsappLabel,
  lead = false,
}: {
  contact: Dictionary["contact"];
  whatsappHref: string;
  whatsappLabel: string;
  lead?: boolean;
}) {
  /* Three rows, and every one of them reaches a person.

     The mailbox is real now: info@primenexit.net is routed to a mailbox
     that is read, so the row is back. It was off the card while the company
     had no address of its own, because a contact row that bounces costs
     more than a missing one.

     No office row, though. A city on a contact card invites the reader to
     weigh the company by where it sits, and the work is remote in any case;
     the address stays in the structured data, which is where a search
     engine wants it and where a visitor never looks. */
  const rows = [
    { label: contact.rows.phone, value: site.phone, href: `tel:${site.phoneHref}` },
    { label: contact.rows.email, value: site.email, href: `mailto:${site.email}` },
    { label: contact.rows.linkedin, value: "primenex-it", href: site.linkedin, external: true },
  ];

  return (
    <section id="contact" className="scroll-mt-20 section-y">
      <div className="shell">
        <SectionHeading title={contact.title} lead={lead}>
          {contact.lede}
        </SectionHeading>

        <div className="mt-12 grid gap-x-12 gap-y-12 md:mt-16 lg:grid-cols-[1fr_24rem] lg:items-start">
          {/* The one action, at the size of an action. min-w-0 because a grid
              item defaults to min-width:auto, and without it the longest
              unbreakable string in this column sets the column's width and
              pushes the page off a 320px screen. */}
          <div className="min-w-0">
            <div className="ct-cta">
              <a
                href={whatsappHref}
                target="_blank"
                rel="noreferrer"
                className="wa-cta ct-wa"
              >
                <span className="wa-cta__glyph">
                  <WhatsAppGlyph className="h-[1.0625rem] w-[1.0625rem]" />
                </span>
                <span className="wa-cta__label">{contact.whatsappCta}</span>
                {/* The typing indicator, which only runs while the pointer is on
                    the bubble. Decoration, and marked as such: a screen reader
                    announcing three dots would be announcing nothing. */}
                <span aria-hidden className="wa-cta__dots">
                  <i />
                  <i />
                  <i />
                </span>
              </a>
            </div>
          </div>

          {/* Everything else, as a card of entries. */}
          <Tilt className="ct-card min-w-0" max={6}>
            <div className="d3__body d3-glass d3-light ct-card__body">
              <dl className="d3-z3d">
                {rows.map((row, i) => (
                  <div
                    key={row.label}
                    className="ct-row d3-z"
                    style={{ "--i": i } as CSSProperties}
                  >
                    <dt className="text-[0.9375rem] font-semibold">{row.label}</dt>
                    <dd className="min-w-0 text-[0.9375rem] [overflow-wrap:anywhere]">
                      {row.href ? (
                        <a
                          href={row.href}
                          target={row.external ? "_blank" : undefined}
                          rel={row.external ? "noreferrer" : undefined}
                          className="link inline-flex min-h-11 items-center"
                        >
                          {row.value}
                        </a>
                      ) : (
                        row.value
                      )}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          </Tilt>
        </div>
      </div>
    </section>
  );
}
