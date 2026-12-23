/** What the account routes share. Nothing here logs a name, an address or a code. */

import { isAllowedOrigin, readJson, RequestError } from "../ai/http";
import { checkLimit, type LimitKind } from "../limits";
import { accountsOn } from "./config";
import type { Account, User, UsersError } from "./schema";
import { services, type Services } from "./services";

const STATUS: Record<UsersError, number> = {
  bad_request: 400, bad_name: 400, bad_email: 400, throwaway: 400, wrong_code: 400, code_expired: 400,
  signed_out: 401, too_many: 429, mail_failed: 502, unavailable: 503,
};

const headers = (cookies: string[]) => {
  const all = new Headers({ "Cache-Control": "no-store" });
  for (const cookie of cookies) all.append("Set-Cookie", cookie);
  return all;
};

export const answer = (body: object, ...cookies: string[]) => Response.json(body, { headers: headers(cookies) });
export const refuse = (error: UsersError, ...cookies: string[]) => Response.json({ error }, { status: STATUS[error], headers: headers(cookies) });

export const accountOf = (user: User): Account => ({ name: user.name, email: user.email, since: user.createdAt, news: user.newsSince !== null });

/** With registration off these routes do not exist. Failures answer without details. */
export async function withAccounts(request: Request, handle: (services: Services) => Promise<Response>): Promise<Response> {
  if (!accountsOn()) return new Response(null, { status: 404 });
  // Reading changes nothing, and browsers send no Origin with it.
  if (request.method !== "GET" && !isAllowedOrigin(request)) return Response.json({ error: "bad_request" }, { status: 403 });
  try {
    const found = services();
    return found ? await handle(found) : refuse("unavailable");
  } catch (error) {
    if (error instanceof RequestError) return refuse("bad_request");
    console.error(JSON.stringify({ event: "accounts_failed", name: error instanceof Error ? error.name : "unknown" }));
    return refuse("unavailable");
  }
}

/** Null when this address may go on. */
export async function overLimit(request: Request, kind: Extract<LimitKind, "mail" | "confirm">): Promise<Response | null> {
  const limit = await checkLimit(request, kind, null);
  return limit.ok ? null : refuse(limit.status === 429 ? "too_many" : "unavailable");
}

export { readJson };
