/** What counts as an email address here, which ones are refused and what a typo probably meant. No network, so the browser uses it too. */

/** Plain ASCII and a single address: no quotes, commas, spaces, angle brackets or line breaks, so nothing can add a header or a second recipient. */
const ADDRESS = /^[a-z0-9_+-]+(?:[.'&=~][a-z0-9_+-]+)*@(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{0,61}[a-z0-9]$/;

/** The address in lower case, or null. */
export function parseEmail(value: string): string | null {
  const email = value.trim().toLowerCase();
  return email.length <= 254 && email.indexOf("@") <= 64 && ADDRESS.test(email) ? email : null;
}

const domainOf = (email: string) => email.slice(email.lastIndexOf("@") + 1);

/** Reserved for documents and tests: a message to them always bounces. */
const RESERVED = /(?:^|\.)(?:example\.(?:com|net|org)|test|example|invalid|localhost|local)$/;

/**
 * Inboxes anybody can open, gone in minutes. The list is short on purpose: it stops the habit, not a determined person.
 * Services that forward to a real inbox (Hide My Email, Firefox Relay, SimpleLogin, DuckDuckGo) are welcome.
 */
const THROWAWAY = new Set([
  "10minutemail.com", "20minutemail.com", "discard.email", "dispostable.com", "emailondeck.com", "fakeinbox.com", "getnada.com",
  "grr.la", "guerrillamail.com", "guerrillamail.net", "guerrillamail.org", "guerrillamailblock.com", "inboxkitten.com", "maildrop.cc",
  "mailinator.com", "mailnesia.com", "mintemail.com", "moakt.com", "mohmal.com", "sharklasers.com", "spam4.me", "temp-mail.org",
  "tempail.com", "tempmail.com", "tempmailo.com", "throwawaymail.com", "trashmail.com", "yopmail.com", "yopmail.fr", "yopmail.net",
]);

export const isReserved = (email: string) => RESERVED.test(domainOf(email));

export function isThrowaway(email: string): boolean {
  const labels = domainOf(email).split(".");
  return labels.some((_, i) => THROWAWAY.has(labels.slice(i).join(".")));
}

/** One key for the variants that reach the same inbox, so "a+1@" and "a+2@" share the limit of messages. */
export function mailbox(email: string): string {
  const [local, domain] = [email.slice(0, email.lastIndexOf("@")), domainOf(email)];
  const plain = local.split("+")[0] || local;
  return domain === "gmail.com" || domain === "googlemail.com" ? `${plain.replaceAll(".", "")}@gmail.com` : `${plain}@${domain}`;
}

const COMMON = ["gmail.com", "hotmail.com", "outlook.com", "yahoo.com", "yahoo.com.mx", "icloud.com", "live.com.mx", "prodigy.net.mx"];
/** Real domains one letter away from a common one. */
const REAL = new Set(["mail.com", "ymail.com", "email.com", "live.com", "gmx.com"]);

/** One letter missing, extra, changed or swapped with its neighbour. */
function oneSlip(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let start = 0;
  while (start < a.length && a[start] === b[start]) start++;
  const [restA, restB] = [a.slice(start), b.slice(start)];
  return (
    restA.slice(1) === restB.slice(1) || restA.slice(1) === restB || restA === restB.slice(1) ||
    (restA[0] === restB[1] && restA[1] === restB[0] && restA.slice(2) === restB.slice(2))
  );
}

/** "ana@gmial.com" gives "ana@gmail.com". Null when nothing looks wrong: it is only a question, never a correction. */
export function suggestEmail(value: string): string | null {
  const email = parseEmail(value);
  if (!email) return null;
  const domain = domainOf(email);
  if (COMMON.includes(domain) || REAL.has(domain)) return null;
  const meant = COMMON.find((common) => oneSlip(domain, common));
  return meant ? `${email.slice(0, -domain.length)}${meant}` : null;
}
