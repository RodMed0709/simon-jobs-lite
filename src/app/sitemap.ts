import type { MetadataRoute } from "next";
import { headers } from "next/headers";
import { siteOrigin } from "@/lib/site";
import { accountsOn } from "@/lib/users/config";

/** The editor is not here: without a resume in the browser it is an empty page. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const origin = siteOrigin(await headers());
  return [{ url: `${origin}/` }, ...(accountsOn() ? [{ url: `${origin}/privacy` }] : [])];
}
