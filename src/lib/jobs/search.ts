/** Server only. Asks every source, remembers the answers for hours and goes on when one is down. */

import { plain } from "../text";
import { jobSources, type Job, type JobSource, type JobsRequest, type JobsResponse } from "./schema";
import { askSource } from "./sources";

/** Both sites ask to keep answers. Himalayas itself only renews them every hour or more. */
const KEEP_MS = 3 * 60 * 60 * 1000;
/** A source that failed rests before we ask again. */
const REST_MS = 60 * 1000;
const MAX_KEPT = 60;

type Kept = { until: number; jobs: Promise<Job[] | null> };
/** In memory, so each server process has its own. */
const kept = new Map<string, Kept>();
const resting = new Map<JobSource, number>();

export function forgetJobs(): void {
  kept.clear();
  resting.clear();
}

function ask(source: JobSource, request: JobsRequest, now: number): Promise<Job[] | null> {
  const words = [...new Set(request.words.map((word) => word.toLowerCase()))].sort();
  const key = JSON.stringify([source, request.country, words]);
  const known = kept.get(key);
  if (known && known.until > now) return known.jobs;
  if ((resting.get(source) ?? 0) > now) return Promise.resolve(null);

  const jobs = askSource(source, { ...request, words }, now).catch((error: unknown) => {
    kept.delete(key);
    resting.set(source, now + REST_MS);
    // The words come from somebody's resume: they are not logged.
    console.warn(JSON.stringify({ event: "jobs_source_down", source, name: error instanceof Error ? error.name : "unknown" }));
    return null;
  });
  kept.delete(key);
  kept.set(key, { until: now + KEEP_MS, jobs });
  if (kept.size > MAX_KEPT) kept.delete(kept.keys().next().value!);
  return jobs;
}

export async function findJobs(request: JobsRequest, now = Date.now()): Promise<JobsResponse> {
  const answers = await Promise.all(jobSources.map((source) => ask(source, request, now)));
  const seen = new Set<string>();
  const jobs = answers.flatMap((answer) => answer ?? []).filter(({ title, company }) => {
    const key = plain(`${title}|${company}`);
    return !seen.has(key) && seen.add(key);
  });
  return { jobs, down: jobSources.filter((_, i) => answers[i] === null) };
}
