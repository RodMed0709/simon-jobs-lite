import { z } from "zod";

export const langSchema = z.enum(["es", "en", "fr", "de", "pt", "it"]);
export type Lang = z.infer<typeof langSchema>;

const text = (max: number) => z.string().max(max);
const id = z.string().min(1).max(40);

export const experienceSchema = z.object({
  id,
  role: text(160),
  company: text(160),
  location: text(120),
  /** Dates stay as the person wrote them: "2021", "Mar 2021", "Actual". */
  start: text(40),
  end: text(40),
  bullets: z.array(text(600)).max(20),
});

export const educationSchema = z.object({
  id,
  degree: text(200),
  school: text(200),
  start: text(40),
  end: text(40),
  details: text(600),
});

export const certificationSchema = z.object({
  id,
  name: text(200),
  issuer: text(160),
  date: text(40),
});

export const skillGroupSchema = z.object({
  id,
  label: text(80),
  items: z.array(text(80)).max(40),
});

export const languageSchema = z.object({
  id,
  name: text(60),
  level: text(60),
});

/** One thing inside a section the person made: a project, an award, a volunteer role. Everything is optional. */
export const customEntrySchema = z.object({
  id,
  title: text(200),
  /** The organization behind it, when there is one. */
  subtitle: text(200),
  location: text(120),
  start: text(40),
  end: text(40),
  bullets: z.array(text(600)).max(20),
});
export type CustomEntry = z.infer<typeof customEntrySchema>;

export const customSectionSchema = z.object({
  id,
  title: text(80),
  entries: z.array(customEntrySchema).max(20),
});
export type CustomSection = z.infer<typeof customSectionSchema>;

export const MAX_CUSTOM_SECTIONS = 8;

export const sectionKeys = [
  "summary",
  "experience",
  "education",
  "certifications",
  "skills",
  "languages",
] as const;
export const sectionKeySchema = z.enum(sectionKeys);
export type SectionKey = z.infer<typeof sectionKeySchema>;

/** Names a section anywhere on the page: a fixed key, or "custom.<id>" for one the person made. */
export const sectionRefSchema = z.union([sectionKeySchema, z.templateLiteral(["custom.", z.string().min(1).max(40)])]);
export type SectionRef = z.infer<typeof sectionRefSchema>;

export const personSchema = z.object({
  name: text(120),
  headline: text(160),
  email: text(160),
  phone: text(60),
  location: text(120),
  links: z.array(text(200)).max(6),
});

export const cvSchema = z.object({
  lang: langSchema,
  person: personSchema,
  summary: text(1500),
  experience: z.array(experienceSchema).max(30),
  education: z.array(educationSchema).max(15),
  certifications: z.array(certificationSchema).max(30),
  skills: z.array(skillGroupSchema).max(12),
  languages: z.array(languageSchema).max(12),
  // Resumes saved before these two existed open with none.
  custom: z.array(customSectionSchema).max(MAX_CUSTOM_SECTIONS).default([]),
  /** Titles the person gave to the fixed sections. Without one, the title follows the language. */
  headings: z.partialRecord(sectionKeySchema, text(80)).default({}),
  /** Order on the page. A section left out of this list is hidden. */
  sectionOrder: z.array(sectionRefSchema).max(sectionKeys.length + MAX_CUSTOM_SECTIONS),
});
export type Cv = z.infer<typeof cvSchema>;

export function emptyCv(lang: Lang): Cv {
  return {
    lang,
    person: { name: "", headline: "", email: "", phone: "", location: "", links: [] },
    summary: "",
    experience: [],
    education: [],
    certifications: [],
    skills: [],
    languages: [],
    custom: [],
    headings: {},
    sectionOrder: [...sectionKeys],
  };
}
