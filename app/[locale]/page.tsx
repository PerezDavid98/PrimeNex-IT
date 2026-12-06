import { notFound } from "next/navigation";
import { isLocale, type Locale } from "@/lib/i18n/config";
import { getDictionary } from "@/lib/i18n/dictionaries";
import { site, whatsappHref } from "@/lib/content";
import { SiteHeader } from "@/components/site-header";
import { Hero } from "@/components/hero";
import { Symptoms } from "@/components/symptoms";
import { Outcomes } from "@/components/outcomes";
import { TechStrip } from "@/components/tech-strip";
import { Services } from "@/components/services";
import { Capabilities } from "@/components/capabilities";
import { About } from "@/components/about";
import { Contact } from "@/components/contact";
import { SiteFooter } from "@/components/site-footer";
import { ChannelDock } from "@/components/ui/channels";
import { TechField } from "@/components/ui/tech-field";

export default async function Home({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale: raw } = await params;
  if (!isLocale(raw)) notFound();
  const locale = raw as Locale;

  const dict = getDictionary(locale);
  const waHref = whatsappHref(dict.whatsapp.prefill);

  return (
    <>
      {/* The live field behind everything. First in the document so it is
          painted first; fixed, so it takes no space. */}
      <TechField />

      <SiteHeader
        locale={locale}
        nav={dict.nav}
        cta={dict.cta}
        a11y={dict.a11y}
        phone={site.phone}
        email={site.email}
      />

      <main id="main">
        <Hero hero={dict.hero} />
        {/* The qualifying hook, out of the hero and standing on its own: the
            first screen now ends on the five places a fault lives, and the
            symptoms are the reader's own answer to it. */}
        <Symptoms symptoms={dict.symptoms} />
        <Services services={dict.services} />
        <Outcomes
          outcomes={dict.outcomes}
          counts={{
            services: dict.services.groups.length,
            capabilities: dict.capabilities.items.length,
            companies: dict.partners.companies.length,
            certifications: dict.partners.certs.length,
          }}
        />
        <Capabilities capabilities={dict.capabilities} />
        <About about={dict.about} partners={dict.partners} />
        {/* Every platform and tool, last: the close of the page before the
            one action, at the client's request. */}
        <TechStrip tech={dict.techStrip} />
        <Contact
          contact={dict.contact}
          whatsappHref={waHref}
          whatsappLabel={dict.whatsapp.label}
        />
      </main>

      <SiteFooter
        locale={locale}
        footer={dict.footer}
        nav={dict.nav}
        serviceTabs={dict.services.groups.map((g) => g.tab)}
        whatsappHref={waHref}
        whatsappLabel={dict.whatsapp.label}
      />

      <ChannelDock whatsappHref={waHref} whatsappLabel={dict.whatsapp.label} a11y={dict.a11y} />
    </>
  );
}
