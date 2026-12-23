import { errorResponse, isAllowedOrigin, readJson, RequestError } from "../../../lib/ai/http";
import { jobsRequestSchema, jobSources } from "../../../lib/jobs/schema";
import { findJobs } from "../../../lib/jobs/search";
import { checkLimit } from "../../../lib/limits";

export const maxDuration = 30;

/** Current openings for a few words. No AI here, and the resume never arrives: the browser does the matching. */
export async function POST(request: Request) {
  if (!isAllowedOrigin(request)) return errorResponse("bad_request", 403);
  try {
    const input = jobsRequestSchema.safeParse(await readJson(request));
    if (!input.success) return errorResponse("bad_request");

    const limit = await checkLimit(request, "jobs", input.data);
    if (!limit.ok) return errorResponse(limit.error, limit.status);

    const found = await findJobs(input.data);
    if (found.down.length === jobSources.length) return errorResponse("model_error");
    return Response.json(found, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return errorResponse(error instanceof RequestError ? error.code : "model_error");
  }
}
