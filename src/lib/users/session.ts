/**
 * Sessions are random tokens kept as hashes inside the person's own item, not signed cookies: signing out, deleting the
 * account or an old copy of the cookie take effect at once, and there is no signing key to leak.
 */

import { createHash, randomBytes } from "node:crypto";
import type { User } from "./schema";
import type { UserStore } from "./store";

export const SESSION_SECONDS = 60 * 24 * 60 * 60;
/** After this long, a visit gets a new token. */
const RENEW_SECONDS = 7 * 24 * 60 * 60;
/** Two tabs may ask at once: the old token works a little longer. */
const OVERLAP_SECONDS = 60;
const MAX_SESSIONS = 5;

const production = () => process.env.NODE_ENV === "production";
// Browsers accept a "__Host-" cookie only over HTTPS and from this exact host, so no subdomain can plant one.
const cookieName = (name: string) => (production() ? `__Host-${name}` : name);
export const SESSION_COOKIE = "simon-session";
export const CODE_COOKIE = "simon-code";

export const sha256 = (text: string) => createHash("sha256").update(text).digest("hex");
export const userId = (email: string) => sha256(`user|${email}`);
export const newToken = () => randomBytes(32).toString("base64url");
export const seconds = (now: Date) => Math.floor(now.getTime() / 1000);

export function setCookie(name: string, value: string, maxAge: number): string {
  return `${cookieName(name)}=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${production() ? "; Secure" : ""}`;
}

/** Null when it is missing or appears twice. */
export function readCookie(request: Request, name: string): string | null {
  const start = `${cookieName(name)}=`;
  const found = (request.headers.get("cookie") ?? "").split(";").map((part) => part.trim()).filter((part) => part.startsWith(start));
  return found.length === 1 ? found[0].slice(start.length) : null;
}

export type Session = { id: string; hash: string; ends: number; user: User };

export async function openSession(request: Request, store: UserStore, now = new Date()): Promise<Session | null> {
  const match = /^([0-9a-f]{64})\.([\w-]{43})$/.exec(readCookie(request, SESSION_COOKIE) ?? "");
  if (!match) return null;
  const [, id, token] = match;
  const user = await store.get(id);
  const hash = sha256(token);
  // Looking up the hash of 256 random bits gives nothing away through timing.
  const ends = user && Object.hasOwn(user.sessions, hash) ? user.sessions[hash] : 0;
  return user && ends > seconds(now) ? { id, hash, ends, user } : null;
}

/** The sessions still open, newest first, with room for one more. */
export function keepOpen(sessions: User["sessions"], now: Date): User["sessions"] {
  const open = Object.entries(sessions).filter(([, ends]) => ends > seconds(now)).sort(([, a], [, b]) => b - a);
  return Object.fromEntries(open.slice(0, MAX_SESSIONS - 1));
}

export function newSession(id: string, now: Date) {
  const token = newToken();
  return { hash: sha256(token), ends: seconds(now) + SESSION_SECONDS, cookie: setCookie(SESSION_COOKIE, `${id}.${token}`, SESSION_SECONDS) };
}

/** A new cookie for a session that has been open for a week, or null when it is not time yet. */
export async function renewed(session: Session, store: UserStore, now = new Date()): Promise<string | null> {
  const left = session.ends - seconds(now);
  // Below the overlap it was replaced already, by another tab.
  if (left > SESSION_SECONDS - RENEW_SECONDS || left <= OVERLAP_SECONDS) return null;
  const next = newSession(session.id, now);
  return (await store.renew(session.id, session.hash, seconds(now) + OVERLAP_SECONDS, next.hash, next.ends)) ? next.cookie : null;
}
