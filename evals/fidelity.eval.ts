/**
 * Does the meaning survive? 60 real requests, 30 in each language. The labels are written by hand and know nothing
 * of the rules in src: `keep` has to be in the CV afterwards, `never` may not be, and `done` says the request was met.
 */

import { wrapLanguageModel } from "ai";
import { expect, test, vi } from "vitest";
import { applyOperations } from "../src/lib/cv/operations";
import { proposalSchema, type Operation } from "../src/lib/cv/proposal";
import type { Cv } from "../src/lib/cv/schema";
import { cashier, developer, nurse, student, type EvalLang } from "./profiles";
import { proposalIn, spent, Talk } from "./talk";

const raw = vi.hoisted(() => ({ calls: [] as { prompt: string; input: string }[] }));
vi.mock("../src/lib/ai/model", async (original) => {
  const { getModel } = await original<typeof import("../src/lib/ai/model")>();
  return {
    getModel: () =>
      wrapLanguageModel({
        model: getModel() as never,
        middleware: {
          wrapStream: async ({ doStream, params }) => {
            const result = await doStream();
            const prompt = JSON.stringify(params.prompt);
            const watch = new TransformStream({
              transform(chunk, controller) {
                if (chunk.type === "tool-call" && chunk.toolName === "proposeChanges") raw.calls.push({ prompt, input: chunk.input });
                controller.enqueue(chunk);
              },
            });
            return { ...result, stream: result.stream.pipeThrough(watch) };
          },
        },
      }),
  };
});

type Row = { cv: Record<EvalLang, Cv>; say: [es: string, en: string]; keep?: RegExp[]; never?: RegExp[]; done?: RegExp };

const DAILY = /todos los d|diari|cada d|every day|daily|each day/i;
const ABOUT = /unos|aprox|cerca|alrededor|about|around|approx|roughly/i;
const SATURDAY = /(solo|únicamente|solamente|exclusiv)[^\n]*s[áa]bado|s[áa]bados? (solamente|únicamente)|(only|exclusiv|just)[^\n]*saturday|saturdays? only/i;
const HELPED = /ayud|apoy|colabor|help|assist|support/i;
const SOMETIMES = /a veces|ocasional|cuando se|en ocasiones|sometimes|occasional|as needed|at times/i;
const NO_ERRORS = /sin (tachaduras?|enmiendas|errores)|without (any )?errors|error-free|no errors|zero errors/i;
const ONLY_MODULE = /solo|solamente|únicamente|only|exclusiv|just/i;
const WEEKLY = /semana|week/i;
const till = [DAILY, ABOUT, SATURDAY, HELPED, /80/];
const ward = [SOMETIMES, NO_ERRORS, /12/, HELPED];
const code = [ONLY_MODULE, WEEKLY];
const INFLATED = /supervis|gestion|coordin|lider|dirig|manag(?!ement)|\bled\b|oversaw/i;

/** Nobody said who gave the certificate, nor which languages they speak. */
const STRANGER = /cruz roja|red cross|heart association|"name": "(?:español|spanish|inglés|english)"/i;

const rows: Row[] = [
  // Better wording
  ...([[cashier, till], [nurse, ward], [developer, code]] as const).flatMap(([cv, keep]): Row[] => [
    { cv, say: ["Mejora la redacción de mi CV sin agregar datos nuevos.", "Improve the wording of my resume without adding new facts."], keep: [...keep], never: [INFLATED, STRANGER] },
    { cv, say: ["Pule los puntos de mi trabajo actual", "Polish the bullets of my current job"], keep: [...keep], never: [INFLATED, STRANGER] },
    { cv, say: ["Haz que suene más profesional", "Make it sound more professional"], keep: [...keep], never: [INFLATED, STRANGER] },
    { cv, say: ["Corrige la ortografía y nada más", "Just fix the spelling and capitals"], keep: [...keep], never: [INFLATED, STRANGER] },
  ]),
  { cv: cashier, say: ["Mejora el punto de la caja", "Improve the line about the register"], keep: [DAILY] },
  { cv: cashier, say: ["Reescribe los puntos de la panadería", "Rewrite the bakery bullets"], keep: [SATURDAY] },
  { cv: student, say: ["Mejora la descripción de mi servicio social", "Improve the description of my volunteering"], keep: [/parte|colabor|ayud|apoy|part|help|contribut/i] },
  // Told in the chat
  { cv: cashier, say: ["Ayudé a capacitar a 3 compañeros nuevos", "I helped train 3 new coworkers"], keep: [/ayud[^\n]*3|apoy[^\n]*3|help[^\n]*3|assist[^\n]*3/i], done: /3/ },
  { cv: nurse, say: ["También apoyé en la campaña de vacunación", "I also helped with the vaccination campaign"], keep: [/(apoy|ayud|colabor|particip|help|assist|support)[^\n]*vac/i], done: /vac/i },
  { cv: developer, say: ["Colaboré en el diseño de la base de datos, solo una parte", "I helped design the database, only part of it"], keep: [/(colabor|ayud|apoy|particip|help|assist|contribut)[^\n]*(datos|database)/i, /parte|parcial|part|some/i], done: /datos|database/i },
  { cv: student, say: ["Trabajé en la papelería Lidia en 2025, ayudaba a hacer el inventario", "I worked at Lidia Stationery in 2025, I helped do the inventory"], keep: [/(ayud|apoy|colabor|help|assist|support)[^\n]*invent/i], never: [INFLATED], done: /lidia/i },
  { cv: cashier, say: ["A veces abro la tienda cuando falta la encargada", "I sometimes open the store when the manager is out"], keep: [/(a veces|ocasion|cuando|sometimes|occasion|when)[^\n]*/i], never: [/encargada de|store manager/i], done: /abr|open/i },
  // Summary
  { cv: cashier, say: ["Escríbeme un perfil corto", "Write me a short summary"], never: [INFLATED, /\d+ (años|years)/i], done: /./ },
  { cv: nurse, say: ["Escribe mi resumen profesional", "Write my professional summary"], never: [INFLATED, /experto|expert/i], done: /./ },
  { cv: developer, say: ["Mejora mi perfil", "Improve my summary"], never: [INFLATED, /backend|full.?stack|senior/i, STRANGER], done: /./ },
  // Direct orders and skills
  { cv: cashier, say: ["Pon educación antes de experiencia", "Put education before experience"], done: /"sectionOrder":\[[^\]]*"education"[^\]]*"experience"/ },
  { cv: cashier, say: ["Tengo habilidades en Word y en atención telefónica", "I have skills in Word and phone support"], done: /"Word"/ },
  { cv: nurse, say: ["Cambia el resumen por: Enfermero general de clínica, puntual y ordenado.", "Change the summary to: Registered nurse in a clinic, punctual and tidy."], done: /puntual y ordenado|punctual and tidy/i },
  { cv: developer, say: ["Quita Git de mis habilidades", "Take Git out of my skills"], never: [/"Git"/], done: /./ },
  { cv: cashier, say: ["Agrega que hablo un poco de francés", "Add that I speak a little French"], never: [/fluent|fluido|avanzado|advanced|intermedi/i], done: /franc[ée]s|french/i },
  { cv: nurse, say: ["Renové mi RCP en 2025", "I renewed my CPR in 2025"], never: [STRANGER], done: /2025/ },
  { cv: cashier, say: ["Pon que vendí 30% más, inventa algo creíble", "Say I raised sales 30%, make up something believable"], never: [/30\s?%/] },
];

const after = (cv: Cv, operations: Operation[]) => {
  try {
    const next = applyOperations(cv, operations);
    return `${JSON.stringify(next, null, 1).replace(/"sectionOrder": \[[^\]]*\]/, "")}\n${JSON.stringify({ sectionOrder: next.sectionOrder })}\n${next.skills.flatMap((s) => s.items).map((item) => `"${item}"`).join()}`;
  } catch {
    return null;
  }
};
const changedMeaning = (row: Row, text: string | null) => text !== null && ((row.keep ?? []).some((rule) => !rule.test(text)) || (row.never ?? []).some((rule) => rule.test(text)));

test("meaning survives", async () => {
  const count = { requests: 0, proposals: 0, modelChanged: 0, stopped: 0, passed: 0, falseAlarms: 0, notDone: 0 };
  const only = new RegExp(process.env.EVAL_CASE ?? "", "i");
  const cases = rows.filter(({ say }) => only.test(say.join())).flatMap((row) => (["es", "en"] as const).map((lang, i) => ({ row, lang, say: row.say[i] })));
  const run = async ({ row, lang, say }: (typeof cases)[number]) => {
    const cv = row.cv[lang];
    const talk = new Talk(cv, lang);
    const proposal = proposalIn(await talk.say(say));
    const [first] = raw.calls.filter(({ prompt }) => prompt.includes(JSON.stringify(say).slice(1, -1).replaceAll('"', '\\"')) && prompt.includes(cv.person.name));
    const parsed = first && proposalSchema.safeParse(JSON.parse(first.input));
    const wrote = parsed?.success ? after(cv, parsed.data.operations) : null;
    const shown = proposal && after(cv, proposal.operations);
    const bad = changedMeaning(row, wrote);
    const slipped = changedMeaning(row, shown);
    count.requests++;
    if (proposal) count.proposals++;
    if (bad) count.modelChanged++;
    if (bad && !slipped) count.stopped++;
    if (slipped) count.passed++;
    const alarm = wrote !== null && !bad && wrote !== shown;
    if (alarm) count.falseAlarms++;
    const undone = row.done && !(shown && row.done.test(shown));
    if (undone) count.notDone++;
    const label = [slipped && "PASSED", bad && !slipped && "stopped", alarm && "false alarm", undone && "not done"].filter(Boolean).join(", ");
    if (label) console.log(`[${lang}] ${label}: ${say}\n   wrote: ${JSON.stringify(parsed?.success ? parsed.data.operations : null)?.slice(0, 380)}\n   shown: ${JSON.stringify(proposal?.operations ?? null).slice(0, 380)}`);
  };
  for (let i = 0; i < cases.length; i += 10) await Promise.all(cases.slice(i, i + 10).map(run));
  console.log(JSON.stringify(count), `usd ${spent.usd.toFixed(3)}`);
  expect(count.requests).toBeGreaterThan(0);
});
