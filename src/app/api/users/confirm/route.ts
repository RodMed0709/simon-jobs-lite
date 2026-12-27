import { mailConfirmed } from "../../../../lib/limits";
import { downloadsLeft } from "../../../../lib/users/downloads";
import { parseEmail } from "../../../../lib/users/email";
import { accountOf, answer, badField, overLimit, readJson, refuse, withAccounts } from "../../../../lib/users/http";
import { confirmSchema } from "../../../../lib/users/schema";
import { CODE_COOKIE, readCookie, setCookie } from "../../../../lib/users/session";
import { confirmCode } from "../../../../lib/users/sign-up";

/** Trades a code for a session. This is the only place where an account is created. */
export const POST = (request: Request) =>
  withAccounts(request, async (services) => {
    const input = confirmSchema.safeParse(await readJson(request));
    if (!input.success) return refuse(badField(input.error));
    const email = parseEmail(input.data.email);
    if (!email) return refuse("bad_email");
    const over = await overLimit(request, "confirm");
    if (over) return over;

    // Before the code is used up: if this fails, the same code still works.
    const left = await downloadsLeft(services.store, email);
    const done = await confirmCode(services, readCookie(request, CODE_COOKIE), { ...input.data, email });
    if (!done.ok) return refuse(done.error);
    await mailConfirmed(request);
    return answer({ account: await accountOf(services.store, done.user, left) }, done.cookie, setCookie(CODE_COOKIE, "", 0));
  });
