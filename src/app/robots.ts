import type { MetadataRoute } from "next";
import { headers } from "next/headers";
import { siteOrigin } from "@/lib/site";

/** A test version is kept out by its own `noindex`, which a crawler can only read if it may visit. */
export default async function robots(): Promise<MetadataRoute.Robots> {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/account"] },
    sitemap: `${siteOrigin(await headers())}/sitemap.xml`,
  };
}
