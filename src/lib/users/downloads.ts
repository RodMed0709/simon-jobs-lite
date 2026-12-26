/** How many times one inbox may download a resume of its own. */

import { keyedHash } from "../limits";
import { downloadsPerEmail } from "./config";
import { mailbox } from "./email";
import { seconds } from "./session";
import type { UserStore } from "./store";

/** Counted from the last download. The privacy notice says it. */
const KEEP_SECONDS = 365 * 24 * 60 * 60;

/** The count belongs to the inbox, not to the account: deleting one and coming back, or adding "+2", gives no more. */
function keyOf(email: string): string {
  const key = keyedHash("downloads", mailbox(email));
  if (!key) throw new Error("LIMITS_SECRET");
  return key;
}

function most(): number {
  const max = downloadsPerEmail();
  if (max === null) throw new Error("DOWNLOADS_PER_EMAIL");
  return max;
}

export const downloadsLeft = async (store: UserStore, email: string) => Math.max(0, most() - (await store.countOf(keyOf(email))));

/** Counts one file and says how many are left, or null when there were none. The same `file` again is not counted twice. */
export async function takeDownload(store: UserStore, email: string, file: string, now = new Date()): Promise<number | null> {
  const max = most();
  const count = await store.countDownload(keyOf(email), file, max, seconds(now) + KEEP_SECONDS);
  return count === null ? null : Math.max(0, max - count);
}
