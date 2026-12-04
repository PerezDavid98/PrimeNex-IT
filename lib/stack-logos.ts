/**
 * Marks for the technology register, keyed by the item strings of
 * techStrip.groups. Those strings are identical in all six locale files.
 *
 * "logo" is the vendor's own mark, in colour, framed in a square viewBox
 * with optical padding, so every file renders at the same box size.
 * "glyph" is drawn for a concept that has no logo (24px grid, accent stroke).
 * Sources and licence terms for every file: docs/third-party-logos.md
 * (kept out of public/, so it is not served with the site).
 */
export type StackLogo = { src: string; kind: "logo" | "glyph" };

export const STACK_LOGOS: Record<string, StackLogo> = {
  "Dynamics 365": { src: "/logos/dynamics-365.svg", kind: "logo" },
  "Business Central": { src: "/logos/dynamics-365-business-central.svg", kind: "logo" },
  "Finance & Operations": { src: "/logos/dynamics-365-finance-operations.svg", kind: "logo" },
  "Customer Engagement": { src: "/logos/dynamics-365-sales.svg", kind: "logo" },
  "Salesforce": { src: "/logos/salesforce.svg", kind: "logo" },
  "Service Cloud": { src: "/logos/salesforce-service-cloud.svg", kind: "logo" },
  "Oracle NetSuite": { src: "/logos/oracle-netsuite.svg", kind: "logo" },
  "HubSpot": { src: "/logos/hubspot.svg", kind: "logo" },
  "Alegra": { src: "/logos/alegra.svg", kind: "logo" },
  "WooCommerce": { src: "/logos/woocommerce.svg", kind: "logo" },
  "Power Apps": { src: "/logos/power-apps.svg", kind: "logo" },
  "Power Automate": { src: "/logos/power-automate.svg", kind: "logo" },
  "C# / .NET": { src: "/logos/csharp.svg", kind: "logo" },
  "AL": { src: "/logos/dynamics-365-business-central.svg", kind: "logo" },
  "X++": { src: "/logos/dynamics-365-finance-operations.svg", kind: "logo" },
  "Apex": { src: "/logos/salesforce.svg", kind: "logo" },
  "TypeScript": { src: "/logos/typescript.svg", kind: "logo" },
  "Python": { src: "/logos/python.svg", kind: "logo" },
  "PHP": { src: "/logos/php.svg", kind: "logo" },
  "SQL": { src: "/logos/glyph-sql.svg", kind: "glyph" },
  "Java": { src: "/logos/java.svg", kind: "logo" },
  "Lightning Web Components": { src: "/logos/lightning-web-components.svg", kind: "logo" },
  "Flow Builder": { src: "/logos/glyph-flow.svg", kind: "glyph" },
  "Omni-Channel": { src: "/logos/glyph-omni-channel.svg", kind: "glyph" },
  "Einstein Bots": { src: "/logos/glyph-bot.svg", kind: "glyph" },
  "REST APIs": { src: "/logos/glyph-rest-api.svg", kind: "glyph" },
  "SOAP": { src: "/logos/glyph-soap.svg", kind: "glyph" },
  "Webhooks": { src: "/logos/glyph-webhook.svg", kind: "glyph" },
  "SQL Server": { src: "/logos/sql-server.svg", kind: "logo" },
  "Azure SQL": { src: "/logos/azure-sql.svg", kind: "logo" },
  "Oracle": { src: "/logos/oracle.svg", kind: "logo" },
  "MySQL": { src: "/logos/mysql.svg", kind: "logo" },
  "Power BI": { src: "/logos/power-bi.svg", kind: "logo" },
  "ETL": { src: "/logos/glyph-etl.svg", kind: "glyph" },
  "Azure Functions": { src: "/logos/azure-functions.svg", kind: "logo" },
  "Logic Apps": { src: "/logos/azure-logic-apps.svg", kind: "logo" },
  "App Service": { src: "/logos/azure-app-service.svg", kind: "logo" },
  "Front Door": { src: "/logos/azure-front-door.svg", kind: "logo" },
  "Azure DevOps": { src: "/logos/azure-devops.svg", kind: "logo" },
  "Git / GitHub": { src: "/logos/github.svg", kind: "logo" },
  "CI/CD": { src: "/logos/glyph-ci-cd.svg", kind: "glyph" },
  "Docker": { src: "/logos/docker.svg", kind: "logo" },
  "Jenkins": { src: "/logos/jenkins.svg", kind: "logo" },
};
