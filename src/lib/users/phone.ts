/** What counts as a phone number here. No network and no country rules, so the browser uses it too. */

export const MAX_PHONE = 30;
/** Digits with the marks people write between them, and a plus only at the start. */
const PHONE = /^\+?[\d(][\d ().\-/]*$/;

/** The number as it was typed, tidied. Null when it was left blank, undefined when it is not a phone. */
export function parsePhone(value: string): string | null | undefined {
  if (value.length > 200) return undefined;
  // Numbers copied from a contact list bring invisible marks, and dashes and spaces of other kinds.
  const phone = value.normalize("NFKC").replace(/\p{Cf}/gu, "").replace(/[\u2010-\u2015\u2212]/g, "-").trim().replace(/ +/g, " ");
  if (!phone) return null;
  const digits = phone.replace(/\D/g, "").length;
  // Fifteen is the most any country uses.
  return phone.length <= MAX_PHONE && PHONE.test(phone) && digits >= 6 && digits <= 15 ? phone : undefined;
}
