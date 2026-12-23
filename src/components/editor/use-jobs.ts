import { useEffect, useRef, useState } from "react";
import { requestJobs, type JobsFailure } from "@/lib/jobs/api";
import type { Profile } from "@/lib/jobs/profile";
import { rankJobs, type RankedJob } from "@/lib/jobs/rank";
import { MAX_WORDS, wordSchema, type Country, type JobSource } from "@/lib/jobs/schema";

export type JobsState =
  | { step: "idle" | "looking" | JobsFailure }
  | { step: "found"; jobs: RankedJob[]; down: JobSource[] };

/** What the person wrote between commas, or null when some of it can't be searched. */
export function wordsIn(text: string): string[] | null {
  const words = text.split(",").map((word) => word.trim()).filter(Boolean);
  return words.length > 0 && words.length <= MAX_WORDS && words.every((word) => wordSchema.safeParse(word).success) ? words : null;
}

/** Looks once by itself with the words of the resume, and again each time the person asks. */
export function useJobs(profile: Profile) {
  const [state, setState] = useState<JobsState>({ step: profile.words.length ? "looking" : "idle" });
  const [first] = useState(profile);
  const running = useRef<AbortController | null>(null);

  async function run(words: string[], country: Country | null) {
    running.current?.abort();
    const control = new AbortController();
    running.current = control;
    const answer = await requestJobs({ words, country }, control.signal).catch(() => "failed" as const);
    if (control.signal.aborted) return;
    setState(typeof answer === "string" ? { step: answer } : { step: "found", jobs: rankJobs(answer.jobs, { ...first, words }), down: answer.down });
  }

  useEffect(() => {
    // A moment later, so a mount that React undoes at once asks nothing.
    const start = setTimeout(() => {
      if (first.words.length) void run(first.words, first.country);
    });
    return () => {
      clearTimeout(start);
      running.current?.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when it opens
  }, []);

  function look(words: string[], country: Country | null) {
    setState({ step: "looking" });
    void run(words, country);
  }

  return { state, look };
}
