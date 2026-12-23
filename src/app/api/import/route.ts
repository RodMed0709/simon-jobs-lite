import { errorResponse, isAllowedOrigin, logModelError, logUsage, readJson, RequestError } from "../../../lib/ai/http";
import { importCv, parseImportRequest } from "../../../lib/ai/import";
import { getModel } from "../../../lib/ai/model";
import type { ImportResponse } from "../../../lib/cv/contracts";
import { checkLimit } from "../../../lib/limits";
import { whoAsks } from "../../../lib/users/access";

export const maxDuration = 60;

export async function POST(request: Request) {
  if (!isAllowedOrigin(request)) return errorResponse("bad_request", 403);
  try {
    const input = parseImportRequest(await readJson(request));
    const model = getModel();

    const access = await whoAsks(request, null);
    if (!access.ok) return errorResponse(access.error, access.status);
    const limit = await checkLimit(request, "import", input, { payer: access.payer });
    if (!limit.ok) return errorResponse(limit.error, limit.status);

    const { cv, usage } = await importCv(model, input, request.signal);
    logUsage("import", usage);
    await limit.settle([usage]);
    return Response.json({ cv } satisfies ImportResponse, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof RequestError) return errorResponse(error.code);
    logModelError("import", error);
    return errorResponse("model_error");
  }
}
