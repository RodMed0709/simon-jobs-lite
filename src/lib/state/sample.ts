/** The made-up CV and talk behind "See an example". Opening it does not call the AI. */

import type { Proposal } from "../cv/proposal";
import type { Cv, Lang } from "../cv/schema";
import { SAMPLE_CALL, type ChatMessage } from "./chat";
import { newDoc, type Doc } from "./doc";

// Ana Ejemplo (Anna Sample in English, and so on), her employers and her school are made up.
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
  fr: {
    lang: "fr",
    person: {
      name: "Anne Exemple",
      headline: "Ingénieure logiciel",
      email: "anne.exemple@example.com",
      phone: "",
      location: "Puebla, Mexique",
      links: [],
    },
    summary: "Ingénieure logiciel avec de l'expérience en applications web et en API. J'aime former les nouveaux.",
    experience: [
      {
        id: "sample-job-1",
        role: "Ingénieure logiciel",
        company: "Papalote Labs",
        location: "Puebla",
        start: "mai 2023",
        end: "aujourd'hui",
        bullets: [
          "Maintenance de 8 services en TypeScript et Node.js.",
          "Temps de réponse de l'API réduit de 30 % grâce à un nouveau cache.",
          "Revue de code et aide aux nouveaux arrivants.",
        ],
      },
      {
        id: "sample-job-2",
        role: "Développeuse web junior",
        company: "Taller Pixel",
        location: "Cholula",
        start: "2020",
        end: "2023",
        bullets: [
          "Création de pages en React et correction d'erreurs chaque semaine.",
        ],
      },
    ],
    education: [
      { id: "sample-edu-1", degree: "Diplôme d'ingénieur en informatique", school: "Universidad Loma Verde", start: "2016", end: "2020", details: "" },
    ],
    certifications: [],
    skills: [
      { id: "sample-skill-1", label: "Développement", items: ["TypeScript", "React", "Node.js"] },
      { id: "sample-skill-2", label: "Outils", items: ["Docker", "Git"] },
    ],
    languages: [
      { id: "sample-lang-1", name: "Espagnol", level: "Langue maternelle" },
      { id: "sample-lang-2", name: "Anglais", level: "Avancé" },
    ],
    custom: [],
    headings: {},
    sectionOrder: ["summary", "experience", "education", "certifications", "skills", "languages"],
  },
  de: {
    lang: "de",
    person: {
      name: "Anna Beispiel",
      headline: "Softwareentwicklerin",
      email: "anna.beispiel@example.com",
      phone: "",
      location: "Puebla, Mexiko",
      links: [],
    },
    summary: "Softwareentwicklerin mit Erfahrung in Webanwendungen und APIs. Ich arbeite gern neue Leute ein.",
    experience: [
      {
        id: "sample-job-1",
        role: "Softwareentwicklerin",
        company: "Papalote Labs",
        location: "Puebla",
        start: "Mai 2023",
        end: "heute",
        bullets: [
          "Pflege von 8 Diensten in TypeScript und Node.js.",
          "Antwortzeit der API mit einem neuen Cache um 30 % gesenkt.",
          "Code-Reviews und Hilfe für neue Leute beim Einstieg.",
        ],
      },
      {
        id: "sample-job-2",
        role: "Junior-Webentwicklerin",
        company: "Taller Pixel",
        location: "Cholula",
        start: "2020",
        end: "2023",
        bullets: [
          "Seiten in React gebaut und jede Woche Fehler behoben.",
        ],
      },
    ],
    education: [
      { id: "sample-edu-1", degree: "Studium der Informatik", school: "Universidad Loma Verde", start: "2016", end: "2020", details: "" },
    ],
    certifications: [],
    skills: [
      { id: "sample-skill-1", label: "Entwicklung", items: ["TypeScript", "React", "Node.js"] },
      { id: "sample-skill-2", label: "Werkzeuge", items: ["Docker", "Git"] },
    ],
    languages: [
      { id: "sample-lang-1", name: "Spanisch", level: "Muttersprache" },
      { id: "sample-lang-2", name: "Englisch", level: "Fließend" },
    ],
    custom: [],
    headings: {},
    sectionOrder: ["summary", "experience", "education", "certifications", "skills", "languages"],
  },
  pt: {
    lang: "pt",
    person: {
      name: "Ana Exemplo",
      headline: "Engenheira de software",
      email: "ana.exemplo@example.com",
      phone: "",
      location: "Puebla, México",
      links: [],
    },
    summary: "Engenheira de software com experiência em aplicações web e APIs. Gosto de ensinar quem está chegando.",
    experience: [
      {
        id: "sample-job-1",
        role: "Engenheira de software",
        company: "Papalote Labs",
        location: "Puebla",
        start: "maio 2023",
        end: "atual",
        bullets: [
          "Mantenho 8 serviços em TypeScript e Node.js.",
          "Reduzi em 30% o tempo de resposta da API com um cache novo.",
          "Reviso código e ajudo quem está começando.",
        ],
      },
      {
        id: "sample-job-2",
        role: "Desenvolvedora web júnior",
        company: "Taller Pixel",
        location: "Cholula",
        start: "2020",
        end: "2023",
        bullets: [
          "Fiz telas em React e corrigi erros toda semana.",
        ],
      },
    ],
    education: [
      { id: "sample-edu-1", degree: "Engenharia da Computação", school: "Universidad Loma Verde", start: "2016", end: "2020", details: "" },
    ],
    certifications: [],
    skills: [
      { id: "sample-skill-1", label: "Desenvolvimento", items: ["TypeScript", "React", "Node.js"] },
      { id: "sample-skill-2", label: "Ferramentas", items: ["Docker", "Git"] },
    ],
    languages: [
      { id: "sample-lang-1", name: "Espanhol", level: "Nativo" },
      { id: "sample-lang-2", name: "Inglês", level: "Avançado" },
    ],
    custom: [],
    headings: {},
    sectionOrder: ["summary", "experience", "education", "certifications", "skills", "languages"],
  },
  it: {
    lang: "it",
    person: {
      name: "Anna Esempio",
      headline: "Ingegnera del software",
      email: "anna.esempio@example.com",
      phone: "",
      location: "Puebla, Messico",
      links: [],
    },
    summary: "Ingegnera del software con esperienza in applicazioni web e API. Mi piace insegnare a chi inizia.",
    experience: [
      {
        id: "sample-job-1",
        role: "Ingegnera del software",
        company: "Papalote Labs",
        location: "Puebla",
        start: "maggio 2023",
        end: "oggi",
        bullets: [
          "Mantengo 8 servizi in TypeScript e Node.js.",
          "Ho ridotto del 30% il tempo di risposta della API con una nuova cache.",
          "Rivedo il codice e aiuto chi è appena arrivato.",
        ],
      },
      {
        id: "sample-job-2",
        role: "Sviluppatrice web junior",
        company: "Taller Pixel",
        location: "Cholula",
        start: "2020",
        end: "2023",
        bullets: [
          "Ho creato pagine in React e corretto errori ogni settimana.",
        ],
      },
    ],
    education: [
      { id: "sample-edu-1", degree: "Laurea in Ingegneria informatica", school: "Universidad Loma Verde", start: "2016", end: "2020", details: "" },
    ],
    certifications: [],
    skills: [
      { id: "sample-skill-1", label: "Sviluppo", items: ["TypeScript", "React", "Node.js"] },
      { id: "sample-skill-2", label: "Strumenti", items: ["Docker", "Git"] },
    ],
    languages: [
      { id: "sample-lang-1", name: "Spagnolo", level: "Madrelingua" },
      { id: "sample-lang-2", name: "Inglese", level: "Avanzato" },
    ],
    custom: [],
    headings: {},
    sectionOrder: ["summary", "experience", "education", "certifications", "skills", "languages"],
  },
};

/** Who the sample is, in any language, and where they worked and studied. */
const sampled = Object.values(cvs);
const names = new Set(sampled.map((cv) => cv.person.name));
const emails = new Set(["", ...sampled.map((cv) => cv.person.email)]);
const places = new Set(sampled.flatMap((cv) => [...cv.experience.map((job) => job.company), ...cv.education.map((study) => study.school)]));

/**
 * The sample is downloaded without signing up, also after trying things on it: a promotion, another section, a
 * translation. Once it says another name or email, or most places are somebody else's, it is a resume of one's own.
 */
export function isStillSample({ origin, cv }: Pick<Doc, "origin" | "cv">): boolean {
  if (origin !== "sample" || !names.has(cv.person.name.trim()) || !emails.has(cv.person.email.trim().toLowerCase())) return false;
  const named = [...cv.experience.map((job) => job.company), ...cv.education.map((study) => study.school)].map((place) => place.trim()).filter(Boolean);
  const kept = named.filter((place) => places.has(place)).length;
  return kept > 0 && kept >= named.length / 2;
}

/** The figure left out of the sample's file, so the page has something to ask about. */
const UNSUPPORTED = /30\s?%/g;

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

type Talk = { said: string; reason: string; role: string; month: string; now: string; bullets: string[]; invented: string[] };

const talk: Record<Lang, Talk> = {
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
  fr: {
    said: "J'ai été promue responsable technique en mars 2026. Je suis maintenant responsable de 6 personnes et je planifie les mises en production.",
    reason: "J'ajoute ton poste de responsable technique et je termine le précédent en mars 2026.",
    role: "Responsable technique",
    month: "mars 2026",
    now: "aujourd'hui",
    bullets: ["Responsable de 6 personnes.", "Planification des mises en production."],
    invented: ["Responsable de 6 personnes et coût du cloud réduit de 25 %.", "Planification des mises en production."],
  },
  de: {
    said: "Ich wurde im März 2026 zur technischen Leiterin befördert. Ich bin jetzt für 6 Leute verantwortlich und plane die Releases.",
    reason: "Ich trage deine Stelle als technische Leiterin ein und beende die vorherige im März 2026.",
    role: "Technische Leiterin",
    month: "März 2026",
    now: "heute",
    bullets: ["Verantwortlich für 6 Leute.", "Planung der Releases."],
    invented: ["Verantwortlich für 6 Leute und Cloud-Kosten um 25 % gesenkt.", "Planung der Releases."],
  },
  pt: {
    said: "Fui promovida a líder técnica em março de 2026. Agora sou responsável por 6 pessoas e planejo os lançamentos.",
    reason: "Adiciono seu cargo de líder técnica e encerro o anterior em março de 2026.",
    role: "Líder técnica",
    month: "março 2026",
    now: "atual",
    bullets: ["Sou responsável por 6 pessoas.", "Planejo os lançamentos."],
    invented: ["Sou responsável por 6 pessoas e reduzi em 25% o custo da nuvem.", "Planejo os lançamentos."],
  },
  it: {
    said: "Sono stata promossa a responsabile tecnica a marzo 2026. Ora sono responsabile di 6 persone e pianifico i rilasci.",
    reason: "Aggiungo il tuo ruolo di responsabile tecnica e chiudo il precedente a marzo 2026.",
    role: "Responsabile tecnica",
    month: "marzo 2026",
    now: "oggi",
    bullets: ["Responsabile di 6 persone.", "Pianifico i rilasci."],
    invented: ["Responsabile di 6 persone e costi del cloud ridotti del 25%.", "Pianifico i rilasci."],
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
