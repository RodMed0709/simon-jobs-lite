/**
 * Server only. The two job sites we ask, each through its public API. What each one allows is in docs/JOBS.md.
 * Addresses are fixed here: nothing the person writes can change the host.
 */

import { z } from "zod";
import { MAX_AD_CHARS } from "../advice/schema";
import { fitAd, htmlToText, oneLine } from "./plain-text";
import { COUNTRIES, jobSchema, type Job, type JobSource, type JobsRequest } from "./schema";

const TIMEOUT_MS = 8000;
const MAX_BYTES = 3 * 1024 * 1024;
const PER_SOURCE = 50;

async function getJson(url: URL): Promise<unknown> {
  // A redirect could lead anywhere, so it counts as a failure.
  const response = await fetch(url, { redirect: "error", cache: "no-store", headers: { accept: "application/json" }, signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!response.ok || !response.body) {
    await response.body?.cancel();
    throw new Error(`status ${response.status}`);
  }
  const chunks: Uint8Array[] = [];
  let size = 0;
  const reader = response.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BYTES) {
      await reader.cancel().catch(() => {});
      throw new Error("too large");
    }
    chunks.push(value);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

type Raw = { id: string; title: string; company: string; places: string[]; levels: string[]; published: number; expires: number | null; url: string; html: string };

function toJob(source: JobSource, raw: Raw, now: number): Job | null {
  if (raw.expires !== null && raw.expires <= now) return null;
  const title = oneLine(raw.title, 200);
  const company = oneLine(raw.company, 160);
  // The title and the company go with the text when it is compared with the resume.
  const head = `${title}\n${company}\n\n`;
  const { text, cut } = fitAd(htmlToText(raw.html), MAX_AD_CHARS - head.length);
  const date = new Date(raw.published);
  const parsed = jobSchema.safeParse({
    id: `${source}:${raw.id}`,
    source,
    title,
    company,
    places: raw.places.map((place) => oneLine(place, 80)),
    levels: raw.levels.map((level) => oneLine(level, 60)),
    published: Number.isNaN(date.getTime()) ? "" : date.toISOString(),
    url: raw.url,
    text: head + text,
    cut,
  });
  return parsed.success && text ? parsed.data : null;
}

/** Reads each job by itself: a strange one is left out and the others stay. */
const readable = <T>(jobs: unknown[], schema: z.ZodType<T>) => jobs.flatMap((job) => schema.safeParse(job).data ?? []);
const listSchema = z.object({ jobs: z.array(z.unknown()) });

const himalayasJob = z.object({
  guid: z.string(),
  title: z.string(),
  companyName: z.string(),
  locationRestrictions: z.array(z.string()).nullish(),
  seniority: z.array(z.string()).nullish(),
  description: z.string(),
  pubDate: z.number(),
  expiryDate: z.number().nullish(),
  applicationLink: z.string(),
});

async function himalayas({ words, country }: JobsRequest): Promise<Raw[]> {
  const pages = await Promise.all(
    words.map((word) => {
      const url = new URL("https://himalayas.app/jobs/api/search");
      url.searchParams.set("q", word);
      if (country) url.searchParams.set("country", country);
      return getJson(url);
    }),
  );
  return pages.flatMap((page) =>
    readable(listSchema.parse(page).jobs, himalayasJob).map((job) => ({
      id: job.guid.slice(-200),
      title: job.title,
      company: job.companyName,
      places: job.locationRestrictions ?? [],
      levels: job.seniority ?? [],
      published: job.pubDate * 1000,
      expires: job.expiryDate ? job.expiryDate * 1000 : null,
      url: job.applicationLink,
      html: job.description,
    })),
  );
}

const jobicyJob = z.object({
  id: z.number(),
  url: z.string(),
  jobTitle: z.string(),
  companyName: z.string(),
  jobGeo: z.string().nullish(),
  jobLevel: z.string().nullish(),
  jobDescription: z.string(),
  pubDate: z.string(),
  expiryDate: z.string().nullish(),
});

async function jobicy({ words, country }: JobsRequest): Promise<Raw[]> {
  const url = new URL("https://jobicy.com/api/jobs");
  url.searchParams.set("count", String(PER_SOURCE));
  // Commas mean "or".
  url.searchParams.set("tag", words.join(","));
  if (country) url.searchParams.set("geo", COUNTRIES[country]);
  return readable(listSchema.parse(await getJson(url)).jobs, jobicyJob).map((job) => ({
    id: String(job.id),
    title: job.jobTitle,
    company: job.companyName,
    places: (job.jobGeo ?? "").split(",").map((place) => place.trim()).filter((place) => place && place !== "Anywhere"),
    levels: job.jobLevel && job.jobLevel !== "Any" ? [job.jobLevel] : [],
    published: Date.parse(job.pubDate),
    expires: job.expiryDate ? Date.parse(job.expiryDate) || null : null,
    url: job.url,
    html: job.jobDescription,
  }));
}

const ASK: Record<JobSource, (request: JobsRequest) => Promise<Raw[]>> = { himalayas, jobicy };

export async function askSource(source: JobSource, request: JobsRequest, now: number): Promise<Job[]> {
  return (await ASK[source](request)).flatMap((raw) => toJob(source, raw, now) ?? []);
}
