/** Asking for a code and trading it for a session. Whether an address was already registered never shows. */

import { randomInt, timingSafeEqual } from "node:crypto";
import { resolveMx } from "node:dns/promises";
import type { Lang } from "../cv/schema";
import { keyedHash } from "../limits";
import { CODE_MINUTES } from "./mailer";
import type { User } from "./schema";
import type { Services } from "./services";
import { CODE_COOKIE, keepOpen, newSession, newToken, seconds, setCookie, sha256, userId } from "./session";

const CODE_SECONDS = CODE_MINUTES * 60;
const MAX_TRIES = 5;

/** The address goes inside the hash, so a code only works with the address it was sent to and neither is stored. */
const codeHash = (challenge: string, email: string, code: string) => keyedHash("code", `${challenge}|${email}|${code}`);

/** False only when the domain surely gets no mail: it does not exist, or says so itself. Any doubt counts as yes. */
export async function takesMail(email: string, lookUp: typeof resolveMx = resolveMx): Promise<boolean> {
  try {
    const servers = await Promise.race([
      lookUp(email.slice(email.lastIndexOf("@") + 1)),
      new Promise<null>((done) => setTimeout(done, 2000, null).unref()),
    ]);
    return servers === null || !(servers.length === 1 && ["", "."].includes(servers[0].exchange));
  } catch (error) {
    return (error as { code?: unknown }).code !== "ENOTFOUND";
  }
}

/** Sends a code and returns the cookie that ties it to this browser. It never looks at who is registered. */
export async function askCode({ store, mailer }: Services, email: string, lang: Lang, now = new Date()): Promise<string> {
  const challenge = newToken();
  const code = String(randomInt(1_000_000)).padStart(6, "0");
  const hash = codeHash(challenge, email, code);
  if (!hash) throw new Error("LIMITS_SECRET");
  await store.addCode(sha256(challenge), hash, seconds(now) + CODE_SECONDS);
  await mailer.sendCode(email, code, lang);
  return setCookie(CODE_COOKIE, challenge, CODE_SECONDS);
}

export type Confirmation = { name: string; email: string; lang: Lang; phone: string | null; news: boolean; code: string };
type Confirmed = { ok: true; user: User; cookie: string } | { ok: false; error: "wrong_code" | "code_expired" };

export async function confirmCode({ store }: Services, challenge: string | null, input: Confirmation, now = new Date()): Promise<Confirmed> {
  if (!challenge || !/^[\w-]{43}$/.test(challenge)) return { ok: false, error: "code_expired" };
  const key = sha256(challenge);
  // The try is counted before comparing: asking many times at once gives no extra tries.
  const expected = await store.tryCode(key, seconds(now), MAX_TRIES);
  const given = codeHash(challenge, input.email, input.code);
  if (!expected || !given) return { ok: false, error: "code_expired" };
  if (!timingSafeEqual(Buffer.from(expected, "hex"), Buffer.from(given, "hex"))) return { ok: false, error: "wrong_code" };
  if (!(await store.useCode(key))) return { ok: false, error: "code_expired" };

  // Only now, with the inbox proven, does it matter whether they were here before.
  const id = userId(input.email);
  const before = await store.get(id);
  const today = now.toISOString();
  const session = newSession(id, now);
  const user: User = {
    name: input.name,
    email: input.email,
    lang: input.lang,
    createdAt: before?.createdAt || today,
    confirmedAt: today,
    // Leaving it blank on a second visit deletes nothing either.
    phone: input.phone ?? before?.phone ?? null,
    // An unticked box on a second visit is not a goodbye: the account page has the switch for that.
    newsSince: before?.newsSince ?? (input.news ? today : null),
    sessions: { ...keepOpen(before?.sessions ?? {}, now), [session.hash]: session.ends },
  };
  await store.put(id, user);
  return { ok: true, user, cookie: session.cookie };
}
