import { notFound } from "next/navigation";
import { isLocale, type Locale } from "@/lib/i18n/config";
import { getDictionary } from "@/lib/i18n/dictionaries";
import { pathFor } from "@/lib/routes";
import { buildPageSchema } from "@/lib/schema";
import { Hero } from "@/components/hero";
import { Symptoms } from "@/components/symptoms";
import { SectionIndex } from "@/components/section-index";

/**
 * The front door.
 *
 * What it says and nothing else: here is what we do, here is how you know
 * you need it, here is where to go. Everything that used to be stacked under
 * this on one endless scroll now has a page of its own, named in the menu.
 */
export default async function Home({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale: raw } = await params;
  if (!isLocale(raw)) notFound();
  const locale = raw as Locale;

  const dict = getDictionary(locale);

  return (
    <main id="main">
      <Hero hero={dict.hero} ctaHref={pathFor("contact", locale)} />

      {/* The qualifying hook: six things a reader recognises in their own
          company, and their yes is what earns the next click. */}
      <Symptoms symptoms={dict.symptoms} />

      <SectionIndex
        locale={locale}
        nav={dict.nav}
        services={dict.services}
        capabilities={dict.capabilities}
        about={dict.about}
      />

      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(buildPageSchema(locale, "home")) }}
      />
    </main>
  );
}
