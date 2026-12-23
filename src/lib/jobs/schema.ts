/** What the browser asks for and what it gets. Shared by browser and server. */

import { z } from "zod";
import { MAX_AD_CHARS } from "../advice/schema";

/** Each one with the place names that Jobicy uses. Himalayas takes the two letters. */
export const COUNTRIES = {
  AR: "argentina", AU: "australia", BR: "brazil", CA: "canada", CL: "latam", CO: "latam", CR: "costa-rica", DE: "germany", EC: "latam",
  ES: "spain", FR: "france", GB: "uk", GT: "latam", IE: "ireland", IT: "italy", MX: "mexico", NL: "netherlands", PE: "latam", PT: "portugal", US: "usa", UY: "latam",
} as const;
export type Country = keyof typeof COUNTRIES;
export const countries = Object.keys(COUNTRIES) as Country[];

export const MAX_WORDS = 3;

/** One job title or trade. It leaves for other sites, so an address, a link or a phone number does not pass. */
export const wordSchema = z
  .string()
  .trim()
  .min(2)
  .max(60)
  .regex(/^[\p{L}\p{M}\p{N} .+#/&'’()-]+$/u)
  .refine((word) => !/\/\/|www\./i.test(word) && !/\d{5}/.test(word.replace(/[ .()-]/g, "")));

export const jobsRequestSchema = z.object({
  words: z.array(wordSchema).min(1).max(MAX_WORDS),
  /** Null for jobs in any country. */
  country: z.enum(countries).nullable(),
});
export type JobsRequest = z.infer<typeof jobsRequestSchema>;

export const jobSources = ["himalayas", "jobicy"] as const;
export type JobSource = (typeof jobSources)[number];
/** Names are the same in every language, and both sites ask to be named. */
export const SOURCE_NAMES: Record<JobSource, string> = { himalayas: "Himalayas", jobicy: "Jobicy" };
const HOSTS: Record<JobSource, string> = { himalayas: "himalayas.app", jobicy: "jobicy.com" };

/** Only https and only the site the job came from. */
export function isSourceLink(url: string, source: JobSource): boolean {
  try {
    const { protocol, hostname, port, username } = new URL(url);
    return protocol === "https:" && hostname === HOSTS[source] && !port && !username;
  } catch {
    return false;
  }
}

export const jobSchema = z
  .object({
    id: z.string().max(300),
    source: z.enum(jobSources),
    title: z.string().min(1).max(200),
    company: z.string().max(160),
    /** Where the person may live. Empty when the ad sets no limit. */
    places: z.array(z.string().max(80)).max(300),
    levels: z.array(z.string().max(60)).max(10),
    published: z.iso.datetime(),
    url: z.string().max(600),
    text: z.string().min(1).max(MAX_AD_CHARS),
    /** The ad was longer than what fits in the comparison. */
    cut: z.boolean(),
  })
  .refine((job) => isSourceLink(job.url, job.source));
export type Job = z.infer<typeof jobSchema>;

export const jobsResponseSchema = z.object({
  jobs: z.array(jobSchema),
  /** Sources that did not answer. */
  down: z.array(z.enum(jobSources)),
});
export type JobsResponse = z.infer<typeof jobsResponseSchema>;
