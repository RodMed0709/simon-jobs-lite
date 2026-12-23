/** Turns an item of one section into an item of another, and refuses when something would not fit. */

import type { Cv, CustomEntry, SectionRef } from "./schema";
import { isFixed } from "./sections";

type Text = Omit<CustomEntry, "id">;

const lines = (text: string) => text.split(/\n+/).map((line) => line.trim()).filter(Boolean);
const blank: Text = { title: "", subtitle: "", location: "", start: "", end: "", bullets: [] };

/** Everything an item says, in the shape of an entry, which is the one with room for all of it. */
export function toEntry(cv: Cv, from: SectionRef, id: string): Text | null {
  const own = <T extends { id: string }>(list: T[]) => list.find((item) => item.id === id);
  switch (from) {
    case "summary":
      return null;
    case "experience": {
      const job = own(cv.experience);
      return job ? { title: job.role, subtitle: job.company, location: job.location, start: job.start, end: job.end, bullets: job.bullets } : null;
    }
    case "education": {
      const study = own(cv.education);
      return study ? { ...blank, title: study.degree, subtitle: study.school, start: study.start, end: study.end, bullets: lines(study.details) } : null;
    }
    case "certifications": {
      const certificate = own(cv.certifications);
      return certificate ? { ...blank, title: certificate.name, subtitle: certificate.issuer, end: certificate.date } : null;
    }
    case "skills": {
      const group = own(cv.skills);
      return group ? { ...blank, title: group.label, bullets: group.items.length > 0 ? [group.items.join(", ")] : [] } : null;
    }
    case "languages": {
      const language = own(cv.languages);
      return language ? { ...blank, title: language.name, subtitle: language.level } : null;
    }
    default: {
      const entry = own(cv.custom.flatMap((section) => section.entries));
      if (!entry) return null;
      const { title, subtitle, location, start, end, bullets } = entry;
      return { title, subtitle, location, start, end, bullets };
    }
  }
}

/** The same content as an item of another section, or null when part of it has no place there. */
export function fromEntry(to: SectionRef, entry: Text): Record<string, unknown> | null {
  const { title, subtitle, location, start, end, bullets } = entry;
  if (!isFixed(to)) return entry;
  switch (to) {
    case "summary":
      return null;
    case "experience":
      return { role: title, company: subtitle, location, start, end, bullets };
    case "education":
      return location ? null : { degree: title, school: subtitle, start, end, details: bullets.join("\n") };
    case "certifications":
      return location || bullets.length > 0 ? null : { name: title, issuer: subtitle, date: [start, end].filter(Boolean).join(" - ") };
    case "skills":
      return subtitle || location || start || end
        ? null
        : { label: title, items: bullets.flatMap((bullet) => bullet.split(",")).map((item) => item.trim()).filter(Boolean) };
    case "languages":
      return location || start || end || bullets.length > 0 ? null : { name: title, level: subtitle };
  }
}
