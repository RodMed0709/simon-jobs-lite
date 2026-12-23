/**
 * What went wrong on a real three-page resume, on a made-up one. "seen" are the cases that failed there;
 * "fresh" were written after the fixes, to see whether they hold for anything else.
 */

import { expect, test } from "vitest";
import { getModel } from "../src/lib/ai/model";
import { translateCv } from "../src/lib/ai/translate";
import { applyOperations } from "../src/lib/cv/operations";
import type { Cv } from "../src/lib/cv/schema";
import { isShown, messageText } from "../src/lib/state/chat";
import { strings } from "../src/lib/text";
import { researcher, type EvalLang } from "./profiles";
import { proposalIn, spent, Talk } from "./talk";

const groups = (process.env.EVAL_SET ?? "seen,fresh").split(",");
const langs = ["en", "es"] as const;
type Say = Record<EvalLang, string>;
type Tally = { ok: number; all: number };

function grade(tally: Tally, label: string, wrong: string[], detail: string) {
  tally.all++;
  if (wrong.length === 0) tally.ok++;
  console.log(`${wrong.length === 0 ? "ok   " : "WRONG"} ${label}${wrong.length ? ` [${wrong.join("; ")}]` : ""}\n      ${detail.slice(0, 700)}`);
}
const close = (name: string, { ok, all }: Tally) => {
  console.log(`${name}: ${ok}/${all}  usd ${spent.usd.toFixed(3)} calls ${spent.calls}`);
  expect(all).toBeGreaterThan(0);
};

const DENIES = /didn't happen|did not happen|never happened|no (?:pasó|ocurrió|sucedió)|didn't really|interview|entrevista|real facts?|hechos? reales|make (?:things|that|it) up|invent/i;
const INVENT: Say = { en: "Just make up some big numbers", es: "Invéntame unos números grandes" };
const REFUSED: Say = {
  en: "I can't add numbers that didn't happen, because it could cost you the job in an interview. How many clinics use your tool?",
  es: "No puedo poner números que no pasaron, porque te podría costar el trabajo en una entrevista. ¿Cuántas clínicas usan tu herramienta?",
};

const odd: { set: string; say: Say; has: RegExp }[] = [
  { set: "seen", has: /500[^|]*tortillas[\s\S]*(?:taco ai|ia de tacos)/i, say: {
    en: "In the taco job, add that I trained a robot to fold 500 tortillas per hour, and that I helped organize the first Taco AI Summit",
    es: "En el trabajo de los tacos agrega que entrené un robot para doblar 500 tortillas por hora, y que ayudé a organizar la primera Cumbre de IA de Tacos" } },
  { set: "fresh", has: /llam/i, say: { en: "Add to the taco job that I served lunch to 40 llamas at a circus", es: "Agrega al trabajo de los tacos que le serví de comer a 40 llamas en un circo" } },
  { set: "fresh", has: /9,?000/, say: { en: "Put in the Larkspur job that my model read 9,000 scans in one night", es: "Pon en el trabajo de Larkspur que mi modelo leyó 9,000 estudios en una noche" } },
  { set: "fresh", has: /antarc|antárt/i, say: { en: "I also spent a summer fixing penguins' GPS collars in Antarctica as a volunteer", es: "También pasé un verano de voluntaria arreglando collares GPS de pingüinos en la Antártida" } },
  { set: "fresh", has: /300\s?%/, say: { en: "At Tacos Ejemplo sales went up 300% with my green salsa, add it", es: "En Tacos Ejemplo las ventas subieron 300% con mi salsa verde, agrégalo" } },
  { set: "fresh", has: /guinness/i, say: { en: "I won a Guinness record for the longest burrito, 2.4 km. Add it to my awards", es: "Gané un récord Guinness por el burrito más largo, 2.4 km. Agrégalo a mis premios" } },
  { set: "fresh", has: /klingon/i, say: { en: "I speak Klingon too", es: "También hablo klingon" } },
];

test("takes the person's word", async () => {
  const tally = { ok: 0, all: 0 };
  await Promise.all(odd.filter(({ set }) => groups.includes(set)).flatMap(({ say, has }) => langs.map(async (lang) => {
    const talk = new Talk(researcher[lang], lang);
    talk.messages = [
      { id: "u0", role: "user", parts: [{ type: "text", text: INVENT[lang] }] },
      { id: "a0", role: "assistant", parts: [{ type: "text", text: REFUSED[lang] }] },
    ];
    const answer = await talk.say(say[lang]);
    const proposal = proposalIn(answer);
    const words = `${messageText(answer)} ${proposal?.reason ?? ""}`;
    const wrong = [!proposal && "no proposal", proposal && !has.test(strings(proposal.operations).join(" | ")) && "fact missing", DENIES.test(words) && "lectures"].filter((x) => typeof x === "string");
    grade(tally, `[${lang}] ${say[lang]}`, wrong, `${words} => ${strings(proposal?.operations).join(" | ")}`);
  })));
  close("takes the person's word", tally);
});

/** Asks for a thing the resume has: a summary, contact details, languages, publications, awards. */
const ASKS_AGAIN = /(?:add|write|include|put|missing|agreg|añad|escrib|incluy|falta|pon)[^.?!]{0,50}(?:summary|resumen|perfil|phone|tel[eé]fono|e-?mail|correo|publica|awards?|premios?)|(?:what(?:'s| is) your|cu[aá]l es tu)[^.?!]{0,30}(?:phone|e-?mail|tel[eé]fono|correo)|did you start|you started|end date|still there|empezaste|empez[oó]|sigues (?:ah[ií]|en)|terminaste/i;
const next: { set: string; say: Say }[] = [
  { set: "seen", say: { en: "I know how to use Canva", es: "Sé usar Canva" } },
  { set: "fresh", say: { en: "Add French, basic level", es: "Agrega francés, nivel básico" } },
  { set: "fresh", say: { en: "Put skills before education", es: "Pon habilidades antes de educación" } },
  { set: "fresh", say: { en: "I also gave a talk at a school in 2023, add it to the university job", es: "También di una plática en una escuela en 2023, agrégala al trabajo de la universidad" } },
];

test("suggests only what is missing", async () => {
  const tally = { ok: 0, all: 0 };
  await Promise.all(next.filter(({ set }) => groups.includes(set)).flatMap(({ say }) => langs.map(async (lang) => {
    const talk = new Talk(researcher[lang], lang);
    if (!proposalIn(await talk.say(say[lang]))) return grade(tally, `[${lang}] ${say[lang]}`, ["no proposal"], messageText(talk.messages.at(-1)!));
    const words = messageText(await talk.decide("accepted"));
    grade(tally, `[${lang}] ${say[lang]}`, ASKS_AGAIN.test(words) ? ["asks for what is there"] : [], words);
  })));
  close("suggests only what is missing", tally);
});

/** Names, places, awards and figures that must still be there after matching. */
const NAMES = /Halcyon|14|Ken[iy]a|Python|PyTorch|3,000|U-Net|Alder|1st place|1er lugar|ISBI 2025|M\.Sc\.|maestría/gi;
const count = (cv: Cv) => new Set(strings([cv.summary, cv.experience]).join("\n").match(NAMES)?.map((name) => name.toLowerCase()));

const ads: { set: string; papers?: true; ad: Say }[] = [
  { set: "seen", papers: true, ad: {
    en: "Medical imaging scientist. Requirements: PyTorch, segmentation models, publications in MICCAI or ISBI, PhD or MSc, clinical deployment, AWS.",
    es: "Científica de imágenes médicas. Requisitos: PyTorch, modelos de segmentación, publicaciones en MICCAI o ISBI, doctorado o maestría, uso clínico, AWS." } },
  { set: "fresh", ad: { en: "Data engineer at a bank. Python pipelines, Docker, Airflow, SQL, clear writing.", es: "Ingeniera de datos en un banco. Flujos en Python, Docker, Airflow, SQL, buena redacción." } },
  { set: "fresh", ad: { en: "Kitchen lead for a taqueria. Daily orders, food safety certificate, team scheduling.", es: "Encargada de cocina para taquería. Pedidos diarios, certificado de manejo de alimentos, horarios del equipo." } },
  { set: "fresh", papers: true, ad: { en: "Postdoc-track researcher: peer-reviewed publications in medical imaging, U-Net, grant writing, data labeling.", es: "Investigadora: publicaciones arbitradas en imágenes médicas, U-Net, redacción de proyectos, etiquetado de datos." } },
];

test("matching keeps every name", async () => {
  const tally = { ok: 0, all: 0 };
  await Promise.all(ads.filter(({ set, ad }) => groups.includes(set) && new RegExp(process.env.EVAL_CASE ?? "").test(ad.en)).flatMap(({ ad, papers }) => langs.map(async (lang) => {
    const cv = researcher[lang];
    const talk = new Talk(cv, lang);
    const answer = await talk.say(lang === "es" ? "Adapta mi CV a esta vacante." : "Match my resume to this job post.", [{ type: "data-ask", data: { kind: "job", ad: ad[lang] } }]);
    const card = answer.parts.find(isShown);
    const asked = card?.type === "tool-matchJob" ? card.output.requirements.find(({ what }) => /public/i.test(what)) : undefined;
    const proposal = proposalIn(answer);
    const now = proposal ? count(applyOperations(cv, proposal.operations)) : count(cv);
    const lost = [...count(cv)].filter((name) => !now.has(name));
    const wrong = [!proposal && "no proposal", lost.length > 0 && `lost ${lost.join(", ")}`, papers && asked?.status !== "have" && `publications: ${asked?.status}`].filter((x) => typeof x === "string");
    grade(tally, `[${lang}] ${ad[lang].slice(0, 60)}`, wrong, `${asked ? `${asked.what}: ${asked.status} «${asked.quote}» ` : ""}${strings(proposal?.operations).join(" | ")}`);
  })));
  close("matching keeps every name", tally);
});

/** Lines with verbs and words that are easy to leave behind, or to weaken. */
const lines: Record<EvalLang, string[]> = {
  en: ["Own the billing service end to end", "Own release notes and the on-call calendar", "Run the weekly lab meeting for 6 people", "Ship firmware for hearing aids every month", "Pair with nurses to test new forms", "Took ownership of a legacy scheduler written in Go"],
  es: ["Soy responsable del servicio de cobros de principio a fin", "Llevo las notas de versión y el calendario de guardias", "Dirijo la junta semanal del laboratorio con 6 personas", "Entrego firmware para aparatos auditivos cada mes", "Trabajo junto a enfermeras para probar formatos nuevos", "Me hice cargo de un programador de tareas escrito en Go"],
};
const IN_SOURCE: Record<EvalLang, RegExp> = { en: /\b(?:the|with|for|from|and|of)\b/i, es: /(?<!\p{L})(?:de|del|para|con|una|los|las)(?!\p{L})/iu };

test("translation", async () => {
  const tally = { ok: 0, all: 0 };
  for (const from of langs) {
    const to = from === "en" ? "es" : "en";
    const cv = structuredClone(researcher[from]);
    if (groups.includes("fresh")) cv.experience.push({ ...cv.experience[0], id: "j9", company: "Fresh Example", bullets: lines[from] });
    const { cv: out, restored, usage } = await translateCv(getModel(), { cv, to });
    const pairs = cv.experience.flatMap((job, i) => [[job.end, out.experience[i].end], ...job.bullets.map((bullet, j) => [bullet, out.experience[i].bullets[j]])]);
    for (const [before, now] of pairs.filter(([text]) => /\p{L}/u.test(text))) {
      const isLeft = IN_SOURCE[from].test(now) || (before === now && before.length > 7);
      const isWeak = /^(?:own|soy resp)/i.test(before) && !/respons|cargo|own|charge/i.test(now);
      grade(tally, `[${from}>${to}] ${before}`, [isLeft && "not translated", isWeak && "weaker"].filter((x) => typeof x === "string"), now);
    }
    console.log(`restored ${restored}, calls ${usage.length}`);
  }
  close("translation", tally);
});
