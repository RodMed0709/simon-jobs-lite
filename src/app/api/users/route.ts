import { accountOf, answer, badField, readJson, refuse, withAccounts } from "../../../lib/users/http";
import { editSchema } from "../../../lib/users/schema";
import { openSession, renewed, SESSION_COOKIE, setCookie } from "../../../lib/users/session";

/** Who is signed in, for the page. */
export const GET = (request: Request) =>
  withAccounts(request, async ({ store }) => {
    const session = await openSession(request, store);
    if (!session) return answer({ account: null });
    const cookie = await renewed(session, store);
    return answer({ account: await accountOf(store, session.user) }, ...(cookie ? [cookie] : []));
  });

/** Corrects the name or the phone, or starts or stops the news. */
export const PATCH = (request: Request) =>
  withAccounts(request, async ({ store }) => {
    const input = editSchema.safeParse(await readJson(request));
    if (!input.success) return refuse(badField(input.error));
    const session = await openSession(request, store);
    if (!session) return refuse("signed_out");
    const { name, phone, news } = input.data;
    const newsSince = news ? (session.user.newsSince ?? new Date().toISOString()) : null;
    const change = { ...(name === undefined ? {} : { name }), ...(phone === undefined ? {} : { phone }), ...(news === undefined ? {} : { newsSince }) };
    if (!(await store.edit(session.id, change))) return refuse("signed_out");
    return answer({ account: await accountOf(store, { ...session.user, ...change }) });
  });

/** Deletes the person with every session. Only the count of downloads stays, under a hash of the inbox. */
export const DELETE = (request: Request) =>
  withAccounts(request, async ({ store }) => {
    const session = await openSession(request, store);
    if (!session) return refuse("signed_out");
    await store.remove(session.id);
    return answer({ account: null }, setCookie(SESSION_COOKIE, "", 0));
  });
