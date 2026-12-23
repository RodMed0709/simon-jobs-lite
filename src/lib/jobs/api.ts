/** Browser only. Sends the words to look for and the country, nothing else of the resume. */

import { jobsResponseSchema, type JobsRequest, type JobsResponse } from "./schema";

export type JobsFailure = "limit" | "failed";

export async function requestJobs(body: JobsRequest, signal: AbortSignal): Promise<JobsResponse | JobsFailure> {
  const response = await fetch("/api/jobs", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ words: body.words, country: body.country }), signal });
  if (response.status === 429) return "limit";
  if (!response.ok) return "failed";
  return jobsResponseSchema.safeParse(await response.json()).data ?? "failed";
}
