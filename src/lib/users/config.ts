/** Whether people have to register, and whether this deployment has what that needs. */

type Env = Record<string, string | undefined>;

/** Off unless asked for. A typo such as "ON " or "yes" turns it on: the mistake must not open the door. */
export function accountsOn(env: Env = process.env): boolean {
  return !["", "off", "0", "false", "no"].includes((env.ACCOUNTS ?? "").trim().toLowerCase());
}

/** Who answers for the data. They come from variables so that nobody's address is ever in this public repository. */
export function responsible(env: Env = process.env) {
  const read = (name: string) => env[name]?.trim() || null;
  return { name: read("PRIVACY_NAME"), address: read("PRIVACY_ADDRESS"), email: read("PRIVACY_EMAIL") };
}

/** Downloads of a resume of one's own that each inbox gets. Null when the variable is not a whole number. */
export function downloadsPerEmail(env: Env = process.env): number | null {
  const value = env.DOWNLOADS_PER_EMAIL?.trim();
  if (!value) return 5;
  return /^\d{1,6}$/.test(value) ? Number(value) : null;
}

/** In production, registration without a table, a sender, its SES tenant or a complete privacy notice registers nobody. */
export function accountsReady(env: Env = process.env): boolean {
  if (env.NODE_ENV !== "production") return true;
  return Boolean(downloadsPerEmail(env) !== null && env.USERS_TABLE && env.MAIL_FROM && env.MAIL_TENANT && Object.values(responsible(env)).every(Boolean));
}
