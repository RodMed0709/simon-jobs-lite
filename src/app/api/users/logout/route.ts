import { answer, withAccounts } from "../../../../lib/users/http";
import { openSession, SESSION_COOKIE, setCookie } from "../../../../lib/users/session";

/** Ends this session on the server too, so a copy of the cookie stops working. */
export const POST = (request: Request) =>
  withAccounts(request, async ({ store }) => {
    const session = await openSession(request, store);
    if (session) await store.endSession(session.id, session.hash);
    return answer({ account: null }, setCookie(SESSION_COOKIE, "", 0));
  });
