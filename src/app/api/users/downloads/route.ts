import { takeDownload } from "../../../../lib/users/downloads";
import { answer, readJson, refuse, withAccounts } from "../../../../lib/users/http";
import { downloadSchema } from "../../../../lib/users/schema";
import { openSession } from "../../../../lib/users/session";

/** Counts a file that the browser has already made and is about to hand over. The resume itself never comes here. */
export const POST = (request: Request) =>
  withAccounts(request, async ({ store }) => {
    const input = downloadSchema.safeParse(await readJson(request));
    if (!input.success) return refuse("bad_request");
    const session = await openSession(request, store);
    if (!session) return refuse("signed_out");
    const left = await takeDownload(store, session.user.email, input.data.id);
    return left === null ? refuse("no_downloads") : answer({ left });
  });
