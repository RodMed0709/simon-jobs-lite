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
      headline: "Supervisora de tienda",
      email: "ana.ejemplo@example.com",
      phone: "",
      location: "Puebla, México",
      links: [],
    },
    summary: "Supervisora de tienda con experiencia en cajas, inventario y atención a clientes. Me gusta enseñar a la gente nueva.",
    experience: [
      {
        id: "sample-job-1",
        role: "Supervisora de cajas",
        company: "Súper El Colibrí",
        location: "Puebla",
        start: "Mayo 2023",
        end: "Actual",
        bullets: [
          "Coordino a 8 cajeros en dos turnos.",
          "Reduje 30% las filas en horas pico con un nuevo rol de descansos.",
          "Capacito al personal nuevo en cobro y atención a clientes.",
        ],
      },
      {
        id: "sample-job-2",
        role: "Cajera",
        company: "Papelería La Goma",
        location: "Cholula",
        start: "2020",
        end: "2023",
        bullets: ["Hice cortes de caja diarios y conteos de inventario cada mes."],
      },
    ],
    education: [
      { id: "sample-edu-1", degree: "Bachillerato técnico en Administración", school: "Colegio Loma Verde", start: "2016", end: "2019", details: "" },
    ],
    certifications: [],
    skills: [
      { id: "sample-skill-1", label: "Tienda", items: ["Corte de caja", "Inventarios", "Punto de venta"] },
      { id: "sample-skill-2", label: "Computación", items: ["Hojas de cálculo", "Procesador de textos"] },
    ],
    languages: [
      { id: "sample-lang-1", name: "Español", level: "Nativo" },
      { id: "sample-lang-2", name: "Inglés", level: "Básico" },
    ],
    custom: [],
    headings: {},
    sectionOrder: ["summary", "experience", "education", "certifications", "skills", "languages"],
  },
  en: {
    lang: "en",
    person: {
      name: "Anna Sample",
      headline: "Store Supervisor",
      email: "anna.sample@example.com",
      phone: "",
      location: "Puebla, Mexico",
      links: [],
    },
    summary: "Store supervisor with experience in checkout, inventory and customer service. I enjoy teaching new people.",
    experience: [
      {
        id: "sample-job-1",
        role: "Checkout Supervisor",
        company: "Súper El Colibrí",
        location: "Puebla",
        start: "May 2023",
        end: "Present",
        bullets: [
          "Coordinate 8 cashiers across two shifts.",
          "Cut peak-hour lines by 30% with a new break schedule.",
          "Train new staff in checkout and customer service.",
        ],
      },
      {
        id: "sample-job-2",
        role: "Cashier",
        company: "Papelería La Goma",
        location: "Cholula",
        start: "2020",
        end: "2023",
        bullets: ["Closed the register every day and counted inventory every month."],
      },
    ],
    education: [
      { id: "sample-edu-1", degree: "Technical High School Diploma in Administration", school: "Colegio Loma Verde", start: "2016", end: "2019", details: "" },
    ],
    certifications: [],
    skills: [
      { id: "sample-skill-1", label: "Store", items: ["Register closing", "Inventory", "Point of sale"] },
      { id: "sample-skill-2", label: "Computer", items: ["Spreadsheets", "Word processing"] },
    ],
    languages: [
      { id: "sample-lang-1", name: "Spanish", level: "Native" },
      { id: "sample-lang-2", name: "English", level: "Basic" },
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
    said: "Me ascendieron a subgerenta en marzo de 2026. Ahora tengo a mi cargo a 14 personas y hago los pedidos a proveedores.",
    reason: "Agrego tu puesto de subgerenta y cierro el anterior en marzo de 2026.",
    role: "Subgerenta",
    month: "Marzo 2026",
    now: "Actual",
    bullets: ["Tengo a mi cargo a 14 personas.", "Hago los pedidos a proveedores."],
    invented: ["Tengo a mi cargo a 14 personas y aumenté 25% las ventas.", "Hago los pedidos a proveedores."],
  },
  en: {
    said: "I got promoted to assistant manager in March 2026. I'm now in charge of 14 people and I place the supplier orders.",
    reason: "I add your assistant manager job and close the previous one in March 2026.",
    role: "Assistant Manager",
    month: "March 2026",
    now: "Present",
    bullets: ["In charge of 14 people.", "Place the supplier orders."],
    invented: ["In charge of 14 people and raised sales by 25%.", "Place the supplier orders."],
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
