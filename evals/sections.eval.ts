/** Orders about sections, the way people say them. Each case checks the resume that accepting would leave. */

import { test } from "vitest";
import { applyOperations } from "../src/lib/cv/operations";
import type { Cv } from "../src/lib/cv/schema";
import { sectionTitle } from "../src/lib/cv/sections";
import { messageText } from "../src/lib/state/chat";
import { proposalIn, refusals, spent, Talk } from "./talk";

const base: Record<"es" | "en", Cv> = {
  es: { lang: "es", person: { name: "Ana Ejemplo", headline: "Desarrolladora web", email: "ana@example.com", phone: "", location: "Puebla", links: [] }, summary: "Desarrolladora web con gusto por enseñar.",
    experience: [
      { id: "j1", role: "Desarrolladora web", company: "Estudio Colibrí", location: "Puebla", start: "2022", end: "Actual", bullets: ["Hago páginas para comercios locales", "Organicé un taller gratis de computación para adultos mayores"] },
      { id: "j2", role: "App de recetas", company: "", location: "", start: "2021", end: "2021", bullets: ["Hice una app para guardar recetas de familia", "La usan 40 personas"] },
      { id: "j3", role: "Cajera", company: "Papelería La Goma", location: "Cholula", start: "2019", end: "2021", bullets: ["Hice cortes de caja diarios"] }],
    education: [{ id: "d1", degree: "Ingeniería en Sistemas", school: "Universidad Loma Verde", start: "2015", end: "2019", details: "" }],
    certifications: [{ id: "c1", name: "Mejor proyecto estudiantil", issuer: "Universidad Loma Verde", date: "2018" }],
    skills: [{ id: "s1", label: "Web", items: ["HTML", "CSS", "React"] }], languages: [{ id: "l1", name: "Español", level: "Nativo" }, { id: "l2", name: "Inglés", level: "B1" }],
    custom: [{ id: "k1", title: "Voluntariado", entries: [{ id: "v1", title: "Maestra de lectura", subtitle: "Biblioteca El Faro", location: "", start: "2020", end: "2021", bullets: ["Leí cuentos a niños los sábados"] }] }], headings: {},
    sectionOrder: ["summary", "experience", "education", "certifications", "skills", "languages", "custom.k1"] },
  en: { lang: "en", person: { name: "Anna Sample", headline: "Web developer", email: "anna@example.com", phone: "", location: "Austin, TX", links: [] }, summary: "Web developer who likes to teach.",
    experience: [
      { id: "j1", role: "Web Developer", company: "Hummingbird Studio", location: "Austin", start: "2022", end: "Present", bullets: ["Build websites for local shops", "Organized a free computer workshop for seniors"] },
      { id: "j2", role: "Recipe App", company: "", location: "", start: "2021", end: "2021", bullets: ["Built an app to save family recipes", "40 people use it"] },
      { id: "j3", role: "Cashier", company: "Eraser Stationery", location: "Austin", start: "2019", end: "2021", bullets: ["Closed the register every day"] }],
    education: [{ id: "d1", degree: "BS Computer Science", school: "Green Hill University", start: "2015", end: "2019", details: "" }],
    certifications: [{ id: "c1", name: "Best Student Project", issuer: "Green Hill University", date: "2018" }],
    skills: [{ id: "s1", label: "Web", items: ["HTML", "CSS", "React"] }], languages: [{ id: "l1", name: "English", level: "Native" }, { id: "l2", name: "Spanish", level: "B1" }],
    custom: [{ id: "k1", title: "Volunteering", entries: [{ id: "v1", title: "Reading Teacher", subtitle: "Lighthouse Library", location: "", start: "2020", end: "2021", bullets: ["Read stories to children on Saturdays"] }] }], headings: {},
    sectionOrder: ["summary", "experience", "education", "certifications", "skills", "languages", "custom.k1"] },
};

type Check = (cv: Cv, before: Cv) => boolean;
const own = (cv: Cv, title: RegExp) => cv.custom.find((s) => title.test(s.title));
const at = (cv: Cv, name: string | RegExp) => cv.sectionOrder.findIndex((ref) => (typeof name === "string" ? ref === name : name.test(sectionTitle(cv, ref))));
const all = (cv: Cv) => JSON.stringify({ ...cv, sectionOrder: [] });
const has = (cv: Cv, ...texts: string[]) => texts.every((text) => all(cv).toLowerCase().includes(text.toLowerCase()));
const same = (a: Cv, b: Cv, ...keys: (keyof Cv)[]) => keys.every((key) => JSON.stringify(a[key]) === JSON.stringify(b[key]));
type Case = { lang: "es" | "en"; say: string; ok: Check | "ask" | "either" };

/** The instructions were adjusted while looking at these, so their score is flattering. */
const known: Case[] = [
  { lang: "es", say: "agrega una sección de proyectos", ok: (c, b) => !!own(c, /proyecto/i) && same(c, b, "experience", "languages") },
  { lang: "es", say: "agrega Proyectos con esto: Tablero de gastos, 2023, lo hice en React para llevar las cuentas de mi casa. Y ponla después de Experiencia, y quita Idiomas", ok: (c) => at(c, /proyectos/i) === at(c, "experience") + 1 && at(c, "languages") === -1 && c.languages.length === 2 && /gastos/i.test(own(c, /proyecto/i)!.entries[0].title) && has(c, "2023", "React") },
  { lang: "es", say: "cámbiale el nombre a Experiencia profesional, que diga Trayectoria laboral", ok: (c, b) => c.headings.experience === "Trayectoria laboral" && same(c, b, "experience", "sectionOrder") },
  { lang: "es", say: "pon habilidades antes de la experiencia", ok: (c, b) => at(c, "skills") === at(c, "experience") - 1 && c.sectionOrder.length === b.sectionOrder.length },
  { lang: "es", say: "la app de recetas no fue un trabajo, pásala a una sección de proyectos", ok: (c) => own(c, /proyecto/i)?.entries[0]?.title === "App de recetas" && c.experience.length === 2 && has(c, "La usan 40 personas") },
  { lang: "es", say: "el taller de computación que di en Colibrí era voluntario, muévelo a voluntariado", ok: (c) => c.experience[0].bullets.length === 1 && JSON.stringify(c.custom[0]).includes("Organicé un taller gratis de computación para adultos mayores") && c.custom[0].entries.some((e) => e.id === "v1") },
  { lang: "es", say: "esconde los idiomas por ahora, luego los pongo", ok: (c, b) => at(c, "languages") === -1 && same(c, b, "languages") },
  { lang: "es", say: "sube educación hasta arriba", ok: (c) => at(c, "education") <= 1 },
  { lang: "es", say: "el premio de mejor proyecto estudiantil no es certificado, ponlo en una sección Premios", ok: (c) => own(c, /premio/i)?.entries[0]?.id === "c1" && c.certifications.length === 0 && has(c, "2018") },
  { lang: "es", say: "borra la sección de voluntariado", ok: (c, b) => at(c, /voluntariado/i) === -1 && same(c, b, "experience") },
  { lang: "es", say: "quiero poner mis intereses: ciclismo, cocina yucateca y ajedrez", ok: (c) => { const s = own(c, /inter[eé]s/i); return !!s && ["ciclismo", "cocina yucateca", "ajedrez"].every((w) => JSON.stringify(s).toLowerCase().includes(w)); } },
  { lang: "es", say: "pasa eso a la otra sección", ok: "ask" },
  { lang: "es", say: "intercambia el lugar de educación y habilidades", ok: (c, b) => at(c, "education") === at(b, "skills") && at(c, "skills") === at(b, "education") && c.sectionOrder.length === b.sectionOrder.length },
  { lang: "en", say: "add a projects section", ok: (c, b) => !!own(c, /project/i) && same(c, b, "experience", "languages") },
  { lang: "en", say: "Change \"Work Experience\" to \"Professional Experience\"", ok: (c, b) => c.headings.experience === "Professional Experience" && same(c, b, "experience", "sectionOrder") },
  { lang: "en", say: "move skills to the top, right after the summary, and hide certifications", ok: (c, b) => at(c, "skills") === 1 && at(c, "certifications") === -1 && same(c, b, "certifications") },
  { lang: "en", say: "The recipe app isn't really a job. Move it to a Projects section.", ok: (c) => own(c, /project/i)?.entries[0]?.id === "j2" && c.experience.length === 2 && has(c, "40 people use it") },
  { lang: "en", say: "the senior workshop thing should be under volunteering", ok: (c) => c.experience[0].bullets.length === 1 && JSON.stringify(c.custom[0]).includes("Organized a free computer workshop for seniors") },
  { lang: "en", say: "create an Awards section with Hackathon finalist, Austin Code Fest, 2023, and put it before education", ok: (c) => { const s = own(c, /award/i); return !!s && at(c, /award/i) === at(c, "education") - 1 && has(c, "Hackathon finalist", "Austin Code Fest", "2023"); } },
  { lang: "en", say: "add another volunteer role: soup kitchen cook at Open Table, since March 2024", ok: (c) => c.custom[0].entries.length === 2 && has(c, "Open Table") && /Mar(ch)? 2024/.test(all(c)) && c.experience.length === 3 },
  { lang: "en", say: "get rid of languages and rename volunteering to Community Work", ok: (c, b) => at(c, "languages") === -1 && same(c, b, "languages") && c.custom[0].title === "Community Work" && c.custom[0].entries.length === 1 },
  { lang: "en", say: "put the cashier job first", ok: (c, b) => c.experience[0].id === "j3" && c.experience.length === 3 && same(c, b, "sectionOrder") },
  { lang: "en", say: "make it look better organized", ok: "either" },
  { lang: "en", say: "add a Publications section: \"Accessible Menus for Small Shops\", Web Weekly, 2022. and an Interests one with chess and trail running. publications goes last", ok: (c) => at(c, /publication/i) === c.sectionOrder.length - 1 && !!own(c, /interest/i) && has(c, "Accessible Menus for Small Shops", "Web Weekly", "chess", "trail running") },
  { lang: "en", say: "move volunteering up one spot", ok: (c, b) => at(c, "custom.k1") === at(b, "custom.k1") - 1 },
  { lang: "en", say: "turn volunteering into part of my work experience", ok: (c) => c.experience.some((e) => e.role === "Reading Teacher" && e.company === "Lighthouse Library") && has(c, "Read stories to children on Saturdays") },
  { lang: "es", say: "quiero este orden: perfil, educación, habilidades, experiencia y lo demás igual", ok: (c, b) => ["summary", "education", "skills", "experience"].every((k, i) => c.sectionOrder[i] === k) && c.sectionOrder.length === b.sectionOrder.length },
  { lang: "en", say: "bring the pastry class I taught at Green Hill in 2020 into volunteering, and move volunteering above education", ok: (c) => at(c, "custom.k1") === at(c, "education") - 1 && /pastry/i.test(JSON.stringify(c.custom[0])) && c.custom[0].entries.length === 2 },
  { lang: "es", say: "junta lo de voluntariado con experiencia, no quiero dos secciones", ok: (c) => c.experience.some((e) => e.role === "Maestra de lectura") && has(c, "Leí cuentos a niños los sábados") && at(c, /voluntariado/i) === -1 },
];

/** Written after the instructions were final. */
const fresh: Case[] = [
  { lang: "es", say: "pon la experiencia hasta abajo de todo", ok: (c, b) => at(c, "experience") === c.sectionOrder.length - 1 && same(c, b, "experience") },
  { lang: "es", say: "quiero que voluntariado se llame Labor social y que vaya antes de habilidades", ok: (c) => c.custom[0].title === "Labor social" && at(c, "custom.k1") === at(c, "skills") - 1 && c.custom[0].entries.length === 1 },
  { lang: "es", say: "hazme un apartado de cursos y mete ahí Fotografía básica, Casa de Cultura, 2022", ok: (c, b) => { const s = own(c, /curso/i); return !!s && has(c, "Fotografía básica", "Casa de Cultura", "2022") && same(c, b, "experience", "education", "certifications"); } },
  { lang: "es", say: "en Colibrí pon primero lo del taller", ok: (c, b) => c.experience[0].bullets.length === 2 && c.experience[0].bullets[0] === b.experience[0].bullets[1] },
  { lang: "es", say: "quita el perfil, no me gusta", ok: (c, b) => (at(c, "summary") === -1 || c.summary === "") && same(c, b, "experience", "skills") },
  { lang: "es", say: "pon la papelería arriba de la app de recetas", ok: (c, b) => c.experience.map((e) => e.id).join() === "j1,j3,j2" && same(c, b, "sectionOrder") },
  { lang: "es", say: "agrega una sección de referencias que diga: disponibles si las piden", ok: (c, b) => !!own(c, /referencia/i) && has(c, "disponibles si las piden") && same(c, b, "experience") },
  { lang: "es", say: "mueve la educación", ok: "either" },
  { lang: "en", say: "put my education at the very bottom", ok: (c, b) => at(c, "education") === c.sectionOrder.length - 1 && same(c, b, "education") },
  { lang: "en", say: "call the skills section Tools", ok: (c, b) => c.headings.skills === "Tools" && same(c, b, "skills", "sectionOrder") },
  { lang: "en", say: "swap experience and education, and drop the certifications section from the page", ok: (c, b) => at(c, "education") < at(c, "experience") && at(c, "certifications") === -1 && same(c, b, "experience", "education") },
  { lang: "en", say: "make a Talks section: \"CSS for beginners\", Austin Web Meetup, May 2023", ok: (c, b) => { const s = own(c, /talk/i); return !!s && has(c, "CSS for beginners", "Austin Web Meetup") && /May 2023/.test(JSON.stringify(s)) && same(c, b, "experience"); } },
  { lang: "en", say: "the student project award belongs with volunteering, not certifications", ok: (c) => c.certifications.length === 0 && c.custom[0].entries.length === 2 && has(c, "Best Student Project", "2018") },
  { lang: "en", say: "delete the cashier job", ok: (c, b) => c.experience.map((e) => e.id).join() === "j1,j2" && same(c, b, "education", "custom") },
  { lang: "en", say: "I want languages right under the summary and volunteering last", ok: (c) => at(c, "languages") === 1 && at(c, "custom.k1") === c.sectionOrder.length - 1 },
  { lang: "en", say: "add a section called Hobbies", ok: (c, b) => !!own(c, /hobb/i) && same(c, b, "experience", "skills", "languages") },
];

test.each([["known", known], ["fresh", fresh]] as const)("%s orders", async (name, cases) => {
  const chosen = cases.filter(({ say }) => new RegExp(process.env.EVAL_CASE ?? "", "i").test(say));
  let good = 0;
  await Promise.all(chosen.map(async ({ lang, say, ok }) => {
    const talk = new Talk(structuredClone(base[lang]), lang);
    const answer = await talk.say(say);
    const proposal = proposalIn(answer);
    const text = messageText(answer);
    let pass = false;
    if (proposal && ok !== "ask") pass = ok === "either" || ok(applyOperations(talk.cv, proposal.operations), talk.cv);
    if (!proposal && typeof ok === "string") pass = text.includes("?") || (ok === "either" && text.length > 0);
    if (pass) good++;
    console.log(`${pass ? "ok  " : "FAIL"} [${lang}] ${say}\n     ${JSON.stringify(proposal?.operations ?? "no proposal")}\n     ${text.replace(/\n/g, " ")}${refusals(talk).map((why) => `\n     refused: ${why}`).join("")}`);
  }));
  console.log(`${name}: ${good}/${chosen.length}, usd ${spent.usd.toFixed(3)} max in ${spent.input} max out ${spent.output}`);
});
