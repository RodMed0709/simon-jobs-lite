/** Whether this deployment measures visits, and what the security policy has to open for it. */

type Env = Record<string, string | undefined>;

/** The GA4 id, or null. It ends up in a script address, so anything that does not look like one counts as missing. */
export function measurementId(env: Env = process.env): string | null {
  const id = env.GA_MEASUREMENT_ID?.trim() ?? "";
  return /^G-[A-Z0-9]{4,20}$/.test(id) ? id : null;
}

const TAG = "https://www.googletagmanager.com";
// Google's list without ads features, with analytics.google.com in the place of all of google.com.
const MEASURING = `${TAG} https://*.google-analytics.com`;
const RECEIVING = `${MEASURING} https://analytics.google.com https://*.analytics.google.com`;

/** The Content-Security-Policy of every page. Google is in it only when there is an id. */
export function csp(id: string | null, development = false): string {
  const open = (hosts: string) => (id ? ` ${hosts}` : "");
  // Next writes inline scripts, and the PDF is laid out with WebAssembly in the browser.
  return [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'${development ? " 'unsafe-eval'" : ""}${open(TAG)}`,
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob:${open(MEASURING)}`,
    "font-src 'self' data:",
    `connect-src 'self' data: blob:${development ? " ws:" : ""}${open(RECEIVING)}`,
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");
}
