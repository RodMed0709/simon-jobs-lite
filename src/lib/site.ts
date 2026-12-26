/** Where this copy of the page lives. Read from the visit, so the test version and anybody's own copy name themselves. */

type Headers = { get(name: string): string | null };

export function siteOrigin(headers: Headers): string {
  const host = headers.get("host")?.toLowerCase() ?? "";
  if (!/^[a-z0-9.-]+(:\d+)?$/.test(host)) return "http://localhost:3000";
  return `${/^(localhost|127\.0\.0\.1)(:|$)/.test(host) ? "http" : "https"}://${host}`;
}

/** The addresses Amplify gives to every deployment, and a computer of one's own, stay out of the search engines. */
export function isPublicSite(origin: string): boolean {
  const { hostname } = new URL(origin);
  return hostname.includes(".") && !hostname.endsWith(".amplify.app") && !/^[\d.]+$/.test(hostname);
}
