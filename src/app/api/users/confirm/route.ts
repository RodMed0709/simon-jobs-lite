import { mailConfirmed } from "../../../../lib/limits";
import { parseEmail } from "../../../../lib/users/email";
import { accountOf, answer, overLimit, readJson, refuse, withAccounts } from "../../../../lib/users/http";
import { confirmSchema } from "../../../../lib/users/schema";
import { CODE_COOKIE, readCookie, setCookie } from "../../../../lib/users/session";
import { confirmCode } from "../../../../lib/users/sign-up";

/** Trades a code for a session. This is the only place where an account is created. */
export const POST = (request: Request) =>
  withAccounts(request, async (services) => {
    const input = confirmSchema.safeParse(await readJson(request));
    if (!input.success) {
      const field = input.error.issues[0]?.path[0];
      return refuse(field === "code" ? "wrong_code" : field === "name" ? "bad_name" : "bad_request");
    }
    const email = parseEmail(input.data.email);
    if (!email) return refuse("bad_email");
    const over = await overLimit(request, "confirm");
    if (over) return over;

    const done = await confirmCode(services, readCookie(request, CODE_COOKIE), { ...input.data, email });
    if (!done.ok) return refuse(done.error);
    await mailConfirmed(request);
    return answer({ account: accountOf(done.user) }, done.cookie, setCookie(CODE_COOKIE, "", 0));
  });
