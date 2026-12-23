import { takeMail } from "../../../../lib/limits";
import { isReserved, isThrowaway, mailbox, parseEmail } from "../../../../lib/users/email";
import { answer, overLimit, readJson, refuse, withAccounts } from "../../../../lib/users/http";
import { askSchema } from "../../../../lib/users/schema";
import { notSent } from "../../../../lib/users/mailer";
import { askCode, takesMail } from "../../../../lib/users/sign-up";

/** Sends a code to an address. The answer is the same whether or not it is registered: nobody looks. */
export const POST = (request: Request) =>
  withAccounts(request, async (services) => {
    const input = askSchema.safeParse(await readJson(request));
    if (!input.success) return refuse(input.error.issues[0]?.path[0] === "name" ? "bad_name" : "bad_request");
    const email = parseEmail(input.data.email);
    if (!email || isReserved(email)) return refuse("bad_email");
    if (isThrowaway(email)) return refuse("throwaway");

    const over = await overLimit(request, "mail");
    if (over) return over;
    if (!(await takesMail(email))) return refuse("bad_email");
    // Last, so that only messages that really go out use up the day.
    const turn = await takeMail(request, mailbox(email));
    if (!turn.ok) return refuse(turn.error === "limit_ip" ? "too_many" : "unavailable");

    try {
      return answer({ sent: true }, await askCode(services, email, input.data.lang));
    } catch (error) {
      if (notSent(error)) await turn.notSent();
      console.error(JSON.stringify({ event: "code_not_sent", name: error instanceof Error ? error.name : "unknown" }));
      return refuse("mail_failed");
    }
  });
