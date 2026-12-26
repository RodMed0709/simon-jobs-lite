import type { Metadata } from "next";
import { cookies, headers } from "next/headers";
import { Home } from "@/components/home/home";
import { loadDictionary } from "@/i18n";
import { LANG_COOKIE, pickLang } from "@/i18n/pick";
import { htmlLang, langs } from "@/lib/lang";
import { siteOrigin } from "@/lib/site";

// Here and not in the layout: every other page would say that this one is its original.
export const metadata: Metadata = { alternates: { canonical: "/" } };

export default async function Page() {
  const visit = await headers();
  const t = await loadDictionary(pickLang((await cookies()).get(LANG_COOKIE)?.value, visit.get("accept-language")));
  const app = {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    name: t.appName,
    url: `${siteOrigin(visit)}/`,
    description: t.home.lead,
    applicationCategory: "BusinessApplication",
    operatingSystem: "Any",
    browserRequirements: "Requires JavaScript",
    inLanguage: langs.map(htmlLang),
    isAccessibleForFree: true,
    offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
    license: "https://www.apache.org/licenses/LICENSE-2.0",
  };
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(app).replace(/</g, "\\u003c") }} />
      <Home />
    </>
  );
}
