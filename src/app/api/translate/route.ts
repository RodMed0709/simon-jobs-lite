import { errorResponse, isAllowedOrigin, logModelError, logUsage, readJson, RequestError } from "../../../lib/ai/http";
import { getModel } from "../../../lib/ai/model";
import { parseTranslateRequest, translateCv } from "../../../lib/ai/translate";
import type { TranslateResponse } from "../../../lib/cv/contracts";
import { checkLimit } from "../../../lib/limits";
import { looksLikeSample, whoAsks } from "../../../lib/users/access";

export const maxDuration = 60;

export async function POST(request: Request) {
  if (!isAllowedOrigin(request)) return errorResponse("bad_request", 403);
  try {
    const input = parseTranslateRequest(await readJson(request));
    const model = getModel();

    const access = await whoAsks(request, input.cv);
    if (!access.ok) return errorResponse(access.error, access.status);
    const limit = await checkLimit(request, "translate", input, { payer: access.payer, sample: looksLikeSample(input.cv) });
    if (!limit.ok) return errorResponse(limit.error, limit.status);

    const { cv, usage, restored } = await translateCv(model, input, request.signal);
    for (const one of usage) logUsage("translate", one);
    await limit.settle(usage);
    return Response.json({ cv, kept: restored } satisfies TranslateResponse, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof RequestError) return errorResponse(error.code);
    logModelError("translate", error);
    return errorResponse("model_error");
  }
}
