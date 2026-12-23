/** Orders the openings by how much they share with the resume. Plain rules, no AI, and every point has a reason to show. */

import { plain } from "../text";
import type { Profile } from "./profile";
import { SAME } from "./same-skills";
import type { Job } from "./schema";
import { isTrade, levelIn, tradeOf, type Level } from "./titles";

export type RankedJob = {
  job: Job;
  /** The searched title that the opening's own title matches. */
  title: string | null;
  /** From the resume, in its own words, and named in the ad. */
  have: string[];
  /** It asks for clearly more seniority than the resume shows. */
  isAbove: boolean;
};

const DAY = 24 * 60 * 60 * 1000;
const MAX_REASONS = 6;
const SMALL = new Set(["de", "del", "en", "la", "el", "y", "of", "and", "for", "the", "a", "in"]);

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const whole = (text: string, flags: string) => new RegExp(`(?<![\\p{L}\\p{N}])${text}(?![\\p{L}\\p{N}+#])`, flags);

/** Whether an ad names a skill. `base` is the same ad in lower case without accents. */
export function names(skill: string, text: string, base = plain(text)): boolean {
  // "Go", "R" and "C" are also everyday letters and words: they count only as an item of a list.
  if (skill.length <= 2) return new RegExp(`(?:^|[,/(:•]\\s*)${escape(skill)}(?=\\s*(?:[,/);]|\\.?$))`, "mu").test(text);
  // "SAT" is not "sat".
  if (skill.length <= 4 && skill === skill.toUpperCase() && /^\p{L}+$/u.test(skill)) return whole(escape(skill), "u").test(text);
  const own = plain(skill);
  return (SAME.find((group) => group.includes(own)) ?? [own]).some((form) => whole(`${escape(form)}s?`, "u").test(base));
}

const tokens = (text: string) => plain(text).split(/[^\p{L}\p{N}+#]+/u).filter((token) => token && !SMALL.has(token));

/** From 0 to 1: how much of a searched title is in the title of the opening. */
export function titleMatch(word: string, title: string): number {
  const trade = tradeOf(word);
  if (trade && isTrade(title, trade)) return 1;
  const wanted = tokens(word);
  const there = new Set(tokens(title));
  // A trade of one word that the check above refused: "Chef" the program is not "Chef".
  if (wanted.length === 0 || (trade && wanted.length === 1)) return 0;
  return wanted.filter((token) => there.has(token) || there.has(`${token}s`)).length / wanted.length;
}

function jobLevel({ title, levels }: Job): Level | null {
  const said = levelIn(title);
  if (said !== null) return said;
  const known = levels.map((level): Level => (/entry|junior|intern/i.test(level) ? 0 : /director|executive/i.test(level) ? 3 : /senior|manager/i.test(level) ? 2 : 1));
  return known.length ? (Math.min(...known) as Level) : null;
}

export function rankJobs(jobs: Job[], { words, skills, level }: Pick<Profile, "words" | "skills" | "level">, now = Date.now()): RankedJob[] {
  return jobs
    .flatMap((job) => {
      const best = words.map((word) => ({ word, share: titleMatch(word, job.title) })).reduce((a, b) => (b.share > a.share ? b : a), { word: "", share: 0 });
      const base = plain(job.text);
      const named = skills.filter((skill) => names(skill, job.text, base));
      // "Node" says nothing next to "Node.js".
      const have = named.filter((skill) => !named.some((other) => other.length > skill.length && whole(escape(plain(skill)), "u").test(plain(other))));
      const isSame = best.share === 1;
      if (!isSame && !(best.share >= 0.5 && have.length >= 2) && have.length < 5) return [];

      const asks = jobLevel(job);
      const gap = asks === null ? 0 : asks - level;
      const days = (now - Date.parse(job.published)) / DAY;
      const score =
        (isSame ? 6 : best.share * 3) + Math.min(have.length, MAX_REASONS) + (gap >= 2 ? -4 : gap === 1 ? -1 : gap <= -2 ? -2 : 0) + (days <= 7 ? 2 : days <= 30 ? 1 : 0);
      return [{ ranked: { job, title: isSame ? best.word : null, have: have.slice(0, MAX_REASONS), isAbove: gap >= 2 }, score }];
    })
    // Between two that fit the same, the newer one.
    .sort((a, b) => b.score - a.score || b.ranked.job.published.localeCompare(a.ranked.job.published))
    .map(({ ranked }) => ranked);
}
