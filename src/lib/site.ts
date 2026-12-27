/** Where this copy of the page lives. Read from the visit, so the test version and anybody's own copy name themselves. */

type Headers = { get(name: string): string | null };

export function siteOrigin(headers: Headers): string {
  const host = headers.get("host")?.toLowerCase().replace(/\.(?=:|$)/, "") ?? "";
  const origin = `${/^(localhost|127\.0\.0\.1)(:|$)/.test(host) ? "http" : "https"}://${host}`;
  return /^[a-z0-9.-]+(:\d+)?$/.test(host) && URL.canParse(origin) ? origin : "http://localhost:3000";
}

/** The addresses Amplify gives to every deployment, and a computer of one's own, stay out of the search engines. */
export function isPublicSite(origin: string): boolean {
  const { hostname } = new URL(origin);
  return hostname.includes(".") && !hostname.endsWith(".amplify.app") && !/^[\d.]+$/.test(hostname);
}
