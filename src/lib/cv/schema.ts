import { z } from "zod";

export const langSchema = z.enum(["es", "en"]);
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
  /** Order on the page. A section left out of this list is hidden. */
  sectionOrder: z.array(sectionKeySchema).max(sectionKeys.length),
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
    sectionOrder: [...sectionKeys],
  };
}
