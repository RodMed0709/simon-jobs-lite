/** Requests the pencil shows as examples while nobody is writing. Our words: they carry no fact about the person. */

import type { Dictionary } from "../../i18n";
import type { Cv } from "../cv/schema";

/** A longer name would not fit next to the pencil. */
const NAME = 32;

/** The most useful for this CV first. Each one is a whole request the chat can answer. */
export function examplesFor(cv: Cv, t: Dictionary["ideas"]): string[] {
  const started = Boolean(cv.summary || cv.experience.length || cv.education.length);
  if (!started) return [t.lastJob, t.studies];

  const at = (sections: string) => cv.sectionOrder.findIndex((key) => key === sections);
  const thin = cv.experience
    .filter((job) => job.bullets.length < 2 && job.company.trim() && job.company.length <= NAME)
    .sort((a, b) => a.bullets.length - b.bullets.length)[0];

  return [
    cv.person.phone ? null : t.phone,
    thin ? (thin.bullets.length ? t.another : t.achievements)(thin.company.trim()) : null,
    cv.summary ? t.shorter : cv.experience.length ? t.summary : null,
    cv.skills.length && cv.education.length && at("education") >= 0 && at("skills") > at("education") ? t.skillsUp : null,
    cv.languages.length ? null : t.languages,
    cv.custom.length ? null : t.projects,
  ].filter((text) => text !== null);
}
