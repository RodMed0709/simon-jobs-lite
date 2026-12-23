/** Says whether this deployment has what it needs, without calling the AI or naming what is missing. */

import { getModel } from "../../../lib/ai/model";
import { limitsReady } from "../../../lib/limits";
import { accountsOn, accountsReady } from "../../../lib/users/config";

export const dynamic = "force-dynamic";

const works = (check: () => unknown) => {
  try {
    return Boolean(check());
  } catch {
    return false;
  }
};

export function GET() {
  const checks = { ai: works(getModel), limits: works(limitsReady), accounts: works(() => !accountsOn() || accountsReady()) };
  const ok = Object.values(checks).every(Boolean);
  return Response.json({ status: ok ? "ok" : "unavailable", checks }, { status: ok ? 200 : 503, headers: { "Cache-Control": "no-store" } });
}
