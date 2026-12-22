import type { Metadata, Viewport } from "next";
import { Atkinson_Hyperlegible_Next, Bricolage_Grotesque, IBM_Plex_Sans, Source_Serif_4 } from "next/font/google";
import { es } from "@/i18n/es";
import "./globals.css";

const display = Bricolage_Grotesque({ variable: "--font-display", subsets: ["latin"], axes: ["wdth", "opsz"] });
const body = Atkinson_Hyperlegible_Next({ variable: "--font-body", subsets: ["latin"] });
// The two families the exported files use, so the page looks like the download.
const serif = Source_Serif_4({ variable: "--font-classic", subsets: ["latin"], style: ["normal", "italic"], axes: ["opsz"], preload: false });
const sans = IBM_Plex_Sans({ variable: "--font-modern", subsets: ["latin"], weight: ["300", "400", "500", "600"], preload: false });

export const metadata: Metadata = {
  title: es.title,
  description: es.home.lead,
  icons: { icon: { url: "/brand/simon.svg", type: "image/svg+xml" } },
};

export const viewport: Viewport = { themeColor: "#ffffff", interactiveWidget: "resizes-content" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // Some browser extensions add attributes to <html> before React starts.
    <html lang="es-MX" className={`${display.variable} ${body.variable} ${serif.variable} ${sans.variable}`} suppressHydrationWarning>
      <body>{children}</body>
    </html>
  );
}
