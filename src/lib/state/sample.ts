/** The made-up CV and talk behind "See an example". Opening it does not call the AI. */

import type { Proposal } from "../cv/proposal";
import type { Cv, Lang } from "../cv/schema";
import { SAMPLE_CALL, type ChatMessage } from "./chat";
import { newDoc, type Doc } from "./doc";

// Ana Ejemplo (Anna Sample in English), her employers and her school are made up.
const cvs: Record<Lang, Cv> = {
  es: {
    lang: "es",
    person: {
      name: "Ana Ejemplo",
      headline: "Ingeniera de software",
      email: "ana.ejemplo@example.com",
      phone: "",
      location: "Puebla, México",
      links: [],
    },
    summary: "Ingeniera de software con experiencia en aplicaciones web y API. Me gusta enseñar a la gente nueva.",
    experience: [
      {
        id: "sample-job-1",
        role: "Ingeniera de software",
        company: "Papalote Labs",
        location: "Puebla",
        start: "Mayo 2023",
        end: "Actual",
        bullets: [
          "Mantengo 8 servicios en TypeScript y Node.js.",
          "Reduje 30% el tiempo de respuesta de la API con una caché nueva.",
          "Reviso código y ayudo a empezar a quienes van llegando.",
        ],
      },
      {
        id: "sample-job-2",
        role: "Desarrolladora web junior",
        company: "Taller Pixel",
        location: "Cholula",
        start: "2020",
        end: "2023",
        bullets: ["Hice pantallas en React y corregí errores cada semana."],
      },
    ],
    education: [
      { id: "sample-edu-1", degree: "Ingeniería en Computación", school: "Universidad Loma Verde", start: "2016", end: "2020", details: "" },
    ],
    certifications: [],
    skills: [
      { id: "sample-skill-1", label: "Desarrollo", items: ["TypeScript", "React", "Node.js"] },
      { id: "sample-skill-2", label: "Herramientas", items: ["Docker", "Git"] },
    ],
    languages: [
      { id: "sample-lang-1", name: "Español", level: "Nativo" },
      { id: "sample-lang-2", name: "Inglés", level: "Avanzado" },
    ],
    custom: [],
    headings: {},
    sectionOrder: ["summary", "experience", "education", "certifications", "skills", "languages"],
  },
  en: {
    lang: "en",
    person: {
      name: "Anna Sample",
      headline: "Software Engineer",
      email: "anna.sample@example.com",
      phone: "",
      location: "Puebla, Mexico",
      links: [],
    },
    summary: "Software engineer with experience in web apps and APIs. I enjoy teaching new people.",
    experience: [
      {
        id: "sample-job-1",
        role: "Software Engineer",
        company: "Papalote Labs",
        location: "Puebla",
        start: "May 2023",
        end: "Present",
        bullets: [
          "Maintain 8 services in TypeScript and Node.js.",
          "Cut API response time by 30% with a new cache.",
          "Review code and help new engineers get started.",
        ],
      },
      {
        id: "sample-job-2",
        role: "Junior Web Developer",
        company: "Taller Pixel",
        location: "Cholula",
        start: "2020",
        end: "2023",
        bullets: ["Built React pages and fixed bugs every week."],
      },
    ],
    education: [
      { id: "sample-edu-1", degree: "B.S. in Computer Engineering", school: "Universidad Loma Verde", start: "2016", end: "2020", details: "" },
    ],
    certifications: [],
    skills: [
      { id: "sample-skill-1", label: "Development", items: ["TypeScript", "React", "Node.js"] },
      { id: "sample-skill-2", label: "Tools", items: ["Docker", "Git"] },
    ],
    languages: [
      { id: "sample-lang-1", name: "Spanish", level: "Native" },
      { id: "sample-lang-2", name: "English", level: "Advanced" },
    ],
    custom: [],
    headings: {},
    sectionOrder: ["summary", "experience", "education", "certifications", "skills", "languages"],
  },
};

/** The figure left out of the sample's file, so the page has something to ask about. */
const UNSUPPORTED = "30%";

function fileText(cv: Cv): string {
  const lines: string[] = [];
  const collect = (value: unknown) => {
    if (typeof value === "string") lines.push(value.replaceAll(UNSUPPORTED, ""));
    else if (Array.isArray(value)) value.forEach(collect);
    else if (value && typeof value === "object") {
      for (const [key, inner] of Object.entries(value)) if (key !== "id" && key !== "lang" && key !== "sectionOrder") collect(inner);
    }
  };
  collect(cv);
  return lines.filter(Boolean).join("\n");
}

const talk = {
  es: {
    said: "Me ascendieron a líder técnica en marzo de 2026. Ahora tengo a mi cargo a 6 personas y planeo los lanzamientos.",
    reason: "Agrego tu puesto de líder técnica y cierro el anterior en marzo de 2026.",
    role: "Líder técnica",
    month: "Marzo 2026",
    now: "Actual",
    bullets: ["Tengo a mi cargo a 6 personas.", "Planeo los lanzamientos."],
    invented: ["Tengo a mi cargo a 6 personas y bajé 25% el costo de la nube.", "Planeo los lanzamientos."],
  },
  en: {
    said: "I got promoted to tech lead in March 2026. I'm now in charge of 6 people and I plan the releases.",
    reason: "I add your tech lead job and close the previous one in March 2026.",
    role: "Tech Lead",
    month: "March 2026",
    now: "Present",
    bullets: ["In charge of 6 people.", "Plan the releases."],
    invented: ["In charge of 6 people and cut cloud costs by 25%.", "Plan the releases."],
  },
};

/**
 * Works without the AI: the proposal is already waiting for an answer. Before it goes one with a made-up figure,
 * written by us too, so the page has something to stop. The check that finds it is the real one.
 */
export function sampleDoc(lang: Lang): Doc {
  const cv = cvs[lang];
  const t = talk[lang];
  const job = cv.experience[0];
  const promotion = (bullets: string[]): Proposal => ({
    reason: t.reason,
    operations: [
      {
        op: "addExperience",
        index: 0,
        item: { role: t.role, company: job.company, location: job.location, start: t.month, end: t.now, bullets },
      },
      { op: "updateExperience", id: job.id, patch: { end: t.month } },
    ],
  });
  const messages: ChatMessage[] = [
    { id: "sample-1", role: "user", parts: [{ type: "text", text: t.said }] },
    {
      id: "sample-2",
      role: "assistant",
      parts: [
        { type: "step-start" },
        { type: "tool-proposeChanges", toolCallId: `${SAMPLE_CALL}invented`, state: "output-error", input: promotion(t.invented), errorText: "" },
        { type: "step-start" },
        { type: "tool-proposeChanges", toolCallId: `${SAMPLE_CALL}promotion`, state: "input-available", input: promotion(t.bullets) },
      ],
    },
  ];
  return newDoc({
    origin: "sample",
    cv,
    messages,
    sources: { file: fileText(cv), said: [t.said], confirmed: [] },
  });
}
