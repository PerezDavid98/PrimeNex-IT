import { site, whatsappHref } from "@/lib/content";
import { localeCodes, localeMeta } from "@/lib/i18n/config";
import { getDictionary } from "@/lib/i18n/dictionaries";
import { localeUrl, pageUrl } from "@/lib/i18n/seo";
import { PAGE_KEYS } from "@/lib/routes";

/* Written once at build time: the site is a static export. */
export const dynamic = "force-static";

/**
 * /llms.txt: the site in plain Markdown for language models and AI search,
 * following the llms.txt convention. Who the company is, what it does, the
 * tools it works in and how to reach it, in English, with every language's
 * page linked. Built from the same dictionaries as the page, so it says
 * exactly what the page says and cannot drift from it.
 */
export function GET() {
  const en = getDictionary("en");
  const lines = [
    `# ${site.name}`,
    "",
    `> ${en.meta.description}`,
    "",
    en.about.mission,
    "",
    "## Services",
    ...en.services.groups.map((group) => `- ${group.tab}: ${group.items.map((item) => item.title).join("; ")}`),
    "",
    "## Capabilities",
    ...en.capabilities.items.map((item) => `- ${item.title}: ${item.groups.flatMap((group) => group.items).join(", ")}`),
    "",
    "## Technologies",
    ...en.techStrip.groups.map((group) => `- ${group.label}: ${group.items.join(", ")}`),
    "",
    "## Contact",
    `- WhatsApp: ${whatsappHref(en.whatsapp.prefill)}`,
    `- Phone: ${site.phone}`,
    `- Email: ${site.email}`,
    `- LinkedIn: ${site.linkedin}`,
    `- Location: ${site.location}`,
    "",
    "## Pages",
    `- [Home](${localeUrl("en")})`,
    ...PAGE_KEYS.map((key) => `- [${en.nav[key]}](${pageUrl(key, "en")})`),
    "",
    "## Languages",
    ...localeCodes.map((code) => `- [${localeMeta(code).label}](${localeUrl(code)})`),
    "",
  ];

  return new Response(lines.join("\n"), {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}
