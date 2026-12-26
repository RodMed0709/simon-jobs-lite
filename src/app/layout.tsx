import type { Metadata, Viewport } from "next";
import { IBM_Plex_Sans, Outfit, Source_Serif_4 } from "next/font/google";
import { cookies, headers } from "next/headers";
import { AnalyticsProvider } from "@/components/analytics/analytics";
import { LangProvider } from "@/components/chrome";
import { loadDictionary } from "@/i18n";
import { LANG_COOKIE, pickLang } from "@/i18n/pick";
import type { AnalyticsState } from "@/lib/analytics/analytics";
import { CHOICE_COOKIE, isChoice } from "@/lib/analytics/choice";
import { measurementId } from "@/lib/analytics/config";
import { htmlLang, localeOf } from "@/lib/lang";
import { isPublicSite, siteOrigin } from "@/lib/site";
import { accountsOn } from "@/lib/users/config";
import "./globals.css";

const ui = Outfit({ variable: "--font-ui", subsets: ["latin"] });
// The two families the exported files use, so the page looks like the download.
const serif = Source_Serif_4({ variable: "--font-classic", subsets: ["latin"], style: ["normal", "italic"], axes: ["opsz"], preload: false });
const sans = IBM_Plex_Sans({ variable: "--font-modern", subsets: ["latin"], weight: ["400", "600"], preload: false });

async function visitLang() {
  return pickLang((await cookies()).get(LANG_COOKIE)?.value, (await headers()).get("accept-language"));
}

/** Whether to ask about measuring, or what the person already answered. */
async function measuring(): Promise<AnalyticsState> {
  const choice = (await cookies()).get(CHOICE_COOKIE)?.value;
  return { id: measurementId(), choice: isChoice(choice) ? choice : null, signal: (await headers()).get("sec-gpc") === "1" };
}

export async function generateMetadata(): Promise<Metadata> {
  const lang = await visitLang();
  const t = await loadDictionary(lang);
  const origin = siteOrigin(await headers());
  const page = { title: t.title, description: t.home.lead };
  const image = { url: `/brand/share-${lang}.png`, width: 1200, height: 630, alt: t.title };
  return {
    ...page,
    metadataBase: new URL(origin),
    applicationName: t.appName,
    robots: isPublicSite(origin) ? undefined : { index: false, follow: false },
    openGraph: { ...page, type: "website", siteName: t.appName, url: "/", locale: localeOf[lang].replace("-", "_"), images: [image] },
    twitter: { ...page, card: "summary_large_image", images: [image] },
    icons: {
      icon: [
        { url: "/brand/icon.svg", type: "image/svg+xml" },
        { url: "/brand/icon-48.png", type: "image/png", sizes: "48x48" },
      ],
      apple: "/brand/apple-icon.png",
    },
  };
}

// Same value as --surface: the browser bar cannot read CSS variables.
export const viewport: Viewport = { themeColor: "#f8f7f2", interactiveWidget: "resizes-content" };

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const lang = await visitLang();
  return (
    // Some browser extensions add attributes to <html> before React starts.
    <html lang={htmlLang(lang)} className={`${ui.variable} ${serif.variable} ${sans.variable}`} suppressHydrationWarning>
      <body>
        <LangProvider lang={lang} registering={accountsOn()}>
          <AnalyticsProvider first={await measuring()}>{children}</AnalyticsProvider>
        </LangProvider>
      </body>
    </html>
  );
}
