/** Addresses without anything a person may have written in them. */

const PAGES = ["/", "/editor", "/account", "/privacy"];

/** One of our pages. A mistyped address can hold anything, so the rest are all the same one. */
export function cleanPage(origin: string, pathname: string): string {
  const path = pathname.replace(/(?<=.)\/+$/, "");
  return origin + (PAGES.includes(path) ? path : "/other");
}

/** Where the visit came from: of another site, only its name. */
export function cleanReferrer(origin: string, referrer: string): string {
  if (!URL.canParse(referrer)) return "";
  const from = new URL(referrer);
  if (!/^https?:$/.test(from.protocol)) return "";
  return from.origin === origin ? cleanPage(origin, from.pathname) : `${from.origin}/`;
}
