import { describe, expect, it } from "vitest";
import type { Flag, Sources } from "../cv/contracts";
import { emptyCv, type Cv, type Lang } from "../cv/schema";
import { findUnsupported } from "./index";

// Every person, company and school here is made up (public universities aside).
const FILE_ES = `Nadia Orozco Beltrán
nadia.orozco@example.com | 55 2020 7812 | linkedin.com/in/nadia-orozco
Analista de datos
EXPERIENCIA
Gerente de ventas, Grupo Lumbre S.A. de C.V.
Marzo 2021 - Actual
- Dirigí un equipo de 15 personas en 4 sucursales
- Aumenté las ventas 20% y manejé un presupuesto de $1,200,000
- Atendí a mil doscientos clientes
Auxiliar contable, Ferretería El Yunque Azul
Enero - Agosto 2018
- Capturé 350 facturas por semana
EDUCACIÓN
Licenciatura en Contaduría, Universidad Nacional Autónoma de México, 2013 - 2017
Promedio 9.2
CERTIFICACIONES
Excel Avanzado, Instituto Cumbre Clara, 2019`;

const FILE_EN = `Tobias Fenwick
tobias@fenwick.example.com | +1 (415) 555-0137 | github.com/tfenwick
EXPERIENCE
Warehouse Supervisor, Bluepine Freight LLC
Jun 2019 - Present
- Led twelve people across two shifts
- Cut shipping errors by 35 percent, saving $40K a year
- Processed 2.5 million orders
Cashier, Marlow & Finch
03/2016 - 05/2019
EDUCATION
Bachelor of Science in Computer Science, Harrowgate University, 2015
Ranked 3rd in a class of 80`;

const src = (file: string, said: string[] = [], confirmed: string[] = []): Sources => ({ file, said, confirmed });

function cvWith(lang: Lang, patch: Partial<Omit<Cv, "person">> & { person?: Partial<Cv["person"]> }): Cv {
  const base = emptyCv(lang);
  return { ...base, ...patch, person: { ...base.person, ...patch.person } };
}
const exp = (patch: Partial<Cv["experience"][number]>): Partial<Cv> => ({
  experience: [{ id: "e1", role: "", company: "", location: "", start: "", end: "", bullets: [], ...patch }],
});
const edu = (patch: Partial<Cv["education"][number]>): Partial<Cv> => ({
  education: [{ id: "d1", degree: "", school: "", start: "", end: "", details: "", ...patch }],
});
const cert = (patch: Partial<Cv["certifications"][number]>): Partial<Cv> => ({
  certifications: [{ id: "c1", name: "", issuer: "", date: "", ...patch }],
});
const bullet = (text: string) => exp({ bullets: [text] });

type Patch = Parameters<typeof cvWith>[1];
type Invented = [name: string, lang: Lang, patch: Patch, sources: Sources, kind: Flag["kind"], value: string];
type Legit = [name: string, lang: Lang, patch: Patch, sources: Sources];

const ES = src(FILE_ES);
const EN = src(FILE_EN);

const invented: Invented[] = [
  ["percentage nobody gave", "es", bullet("Reduje costos 30%"), ES, "number", "30%"],
  ["20 people is not backed by 20%", "es", bullet("Contraté a 20 personas"), ES, "number", "20"],
  ["15% is not backed by 15 people", "es", bullet("Subí la productividad 15%"), ES, "number", "15%"],
  ["20 is not backed by the year 2020", "es", bullet("Abrí 20 tiendas"), src("Trabajé en 2020 en una tienda"), "number", "20"],
  ["55 is not backed by the phone", "es", bullet("Capacité a 55 vendedores"), ES, "number", "55"],
  ["7812 is not backed by the phone", "es", bullet("Entregué 7812 pedidos"), ES, "number", "7812"],
  ["2020 is not backed by the phone", "es", bullet("Premio interno en 2020"), ES, "date", "2020"],
  ["12 is not backed by a full date", "es", bullet("Coordiné 12 rutas"), src("Ingresé el 12 de marzo de 2021"), "number", "12"],
  ["a thousand times bigger", "es", bullet("Presupuesto de $5M"), src("Manejé $5 mil al mes"), "number", "$5M"],
  ["pesos turned into dollars", "en", bullet("Sold USD 90,000"), src("Vendí 90 mil pesos"), "number", "USD 90,000"],
  ["spelled-out number", "es", bullet("Lideré a veinticinco técnicos"), ES, "number", "veinticinco"],
  ["English spelled-out number", "en", bullet("Trained forty new hires"), EN, "number", "forty"],
  ["years of experience in the summary", "en", { summary: "Supervisor with 10+ years of experience" }, EN, "number", "10"],
  ["2.5 million is not 25 million", "en", bullet("Processed 25 million orders"), EN, "number", "25 million"],
  ["wrong start month", "es", exp({ start: "Abril 2021" }), ES, "date", "Abril 2021"],
  ["month added to a bare year", "es", edu({ end: "Jun 2017" }), ES, "date", "Jun 2017"],
  ["wrong year", "en", exp({ start: "Jun 2017" }), EN, "date", "Jun 2017"],
  ["invented company", "es", exp({ company: "Consultores Marea Alta" }), ES, "organization", "Consultores Marea Alta"],
  ["company name grown", "en", exp({ company: "Bluepine Freight International" }), EN, "organization", "Bluepine Freight International"],
  ["invented school", "en", edu({ school: "Ravenholt Institute" }), EN, "organization", "Ravenholt Institute"],
  ["invented issuer", "es", cert({ issuer: "Academia Vértice" }), ES, "organization", "Academia Vértice"],
  ["inflated title", "es", exp({ role: "Director de ventas" }), ES, "title", "Director de ventas"],
  ["added seniority", "es", exp({ role: "Gerente senior de ventas" }), ES, "title", "Gerente senior de ventas"],
  ["inflated title across languages", "en", exp({ role: "Accounting Manager" }), ES, "title", "Accounting Manager"],
  ["jefe is not gerente in the same language", "es", exp({ role: "Gerente de almacén" }), src("Fui jefe de almacén"), "title", "Gerente de almacén"],
  ["invented degree level", "es", edu({ degree: "Maestría en Contaduría" }), ES, "title", "Maestría en Contaduría"],
  ["invented degree in English", "en", edu({ degree: "PhD in Computer Science" }), EN, "title", "PhD in Computer Science"],
  ["invented certification", "en", cert({ name: "Certified Forklift Operator" }), EN, "title", "Certified Forklift Operator"],
  ["invented headline title", "en", { person: { headline: "Data Scientist" } }, EN, "title", "Data Scientist"],
  ["one wrong digit in the phone", "es", { person: { phone: "55 2020 7813" } }, ES, "contact", "55 2020 7813"],
  ["wrong area code", "es", { person: { phone: "+52 33 2020 7812" } }, ES, "contact", "+52 33 2020 7812"],
  ["guessed email", "es", { person: { email: "nadia@example.com" } }, ES, "contact", "nadia@example.com"],
  ["shortened profile link", "es", { person: { links: ["https://linkedin.com/in/nadia"] } }, ES, "contact", "https://linkedin.com/in/nadia"],
  ["invented link", "en", { person: { links: ["tobiasfenwick.dev"] } }, EN, "contact", "tobiasfenwick.dev"],
];

const legit: Legit[] = [
  ["same figures", "es", bullet("Lideré a 15 personas en 4 sucursales y subí ventas 20 %"), ES],
  ["digits for words", "es", bullet("Atención a 1,200 clientes"), ES],
  ["words for digits", "es", bullet("Equipo de quince personas"), ES],
  ["compact money", "en", bullet("Managed a $1.2M budget"), ES],
  ["money in words", "es", bullet("Presupuesto de 1.2 millones de pesos"), ES],
  ["dot as thousands separator", "es", bullet("Atendí a 1.200 clientes"), ES],
  ["5 mil", "en", bullet("Delivered 5,000 packages"), src("", ["repartí como 5 mil paquetes"])],
  ["2M", "es", bullet("Ventas por $2,000,000"), src("", ["vendimos 2M de pesos"])],
  ["twelve", "en", bullet("Led 12 people across 2 shifts"), EN],
  ["percent and K", "es", bullet("Reduje errores 35% y ahorré $40,000 al año"), EN],
  ["millions", "es", bullet("Procesé 2,500,000 pedidos"), EN],
  ["bare answer to a percentage question", "es", bullet("Aumenté las ventas 18%"), src("", ["como un 18 más o menos"])],
  ["ordinal", "es", edu({ details: "3er lugar de una generación de 80" }), EN],
  ["product names and idioms", "es", { summary: "B2B, HTML5, Six Sigma, soporte 24/7 y una actitud de servicio" }, ES],
  ["date in another format", "es", exp({ start: "03/2021", end: "Actualidad" }), ES],
  ["date translated", "en", exp({ start: "Mar 2021", end: "Present" }), ES],
  ["range sharing one year", "en", exp({ start: "January 2018", end: "Aug 2018" }), ES],
  ["numeric date spelled out", "es", exp({ start: "marzo de 2016", end: "mayo 2019" }), EN],
  ["year only", "es", exp({ start: "2021", end: "" }), ES],
  ["company without legal suffix, no accents, other case", "es", exp({ company: "GRUPO LUMBRE" }), ES],
  ["company with accents", "es", exp({ company: "Ferreteria el yunque azul" }), ES],
  ["ampersand and case", "en", exp({ company: "MARLOW AND FINCH" }), EN],
  ["acronym of a named school", "es", edu({ school: "UNAM" }), ES],
  ["school translated", "en", edu({ school: "National Autonomous University of Mexico" }), ES],
  ["title translated to English", "en", exp({ role: "Sales Manager" }), ES],
  ["second title translated", "en", exp({ role: "Accounting Assistant" }), ES],
  ["title translated to Spanish", "es", exp({ role: "Supervisora de almacén" }), EN],
  ["gender changed", "es", exp({ role: "Cajera" }), EN],
  ["degree translated to English", "en", edu({ degree: "Bachelor's Degree in Accounting" }), ES],
  ["degree translated to Spanish", "es", edu({ degree: "Licenciatura en Ciencias de la Computación" }), EN],
  ["certification kept", "es", cert({ name: "Excel avanzado", issuer: "Instituto Cumbre Clara", date: "2019" }), ES],
  ["headline from the file", "en", { person: { headline: "Data Analyst" } }, ES],
  ["descriptive headline", "es", { person: { headline: "Profesional orientada a resultados" } }, ES],
  ["contact in other formats", "es", { person: { email: "Nadia.Orozco@Example.com", phone: "+52 (55) 2020-7812", links: ["https://www.linkedin.com/in/nadia-orozco/"] } }, ES],
  ["contact in English file", "en", { person: { phone: "415-555-0137", links: ["https://github.com/tfenwick"] } }, EN],
  ["told in the chat", "es", exp({ role: "Mesera", company: "Fonda Tres Soles", start: "2022", bullets: ["Atendí 30 mesas por turno"] }), src(FILE_ES, ["En 2022 fui mesera en la fonda tres soles, atendía treinta mesas por turno"])],
];

const run = (lang: Lang, patch: Patch, sources: Sources) => findUnsupported(cvWith(lang, patch), sources);

describe("invented facts are flagged, once", () => {
  it.each(invented)("%s", (_name, lang, patch, sources, kind, value) => {
    expect(run(lang, patch, sources).map((f) => ({ kind: f.kind, value: f.value }))).toEqual([{ kind, value }]);
  });
  it.each(invented)("confirming clears it: %s", (_name, lang, patch, sources, _kind, value) => {
    expect(run(lang, patch, { ...sources, confirmed: [value] })).toEqual([]);
  });
});

describe("legitimate facts are not flagged", () => {
  it.each(legit)("%s", (_name, lang, patch, sources) => {
    expect(run(lang, patch, sources)).toEqual([]);
  });
});

describe("flags", () => {
  it("has the path of each place and an id that does not depend on the rest of the CV", () => {
    const one = run("es", exp({ bullets: ["Sin cifras", "Ahorré 77% y otra vez 77%"] }), ES);
    expect(one).toHaveLength(1);
    expect(one[0]).toMatchObject({ path: "experience.e1.bullets.1", kind: "number", value: "77%" });
    const both = run("es", { ...exp({ bullets: ["Bajé 77%", "Ahorré 77%"] }), summary: "Logré 88%" }, ES);
    expect(both.map((f) => f.path)).toEqual(["summary", "experience.e1.bullets.0", "experience.e1.bullets.1"]);
    expect(both[2].id).toBe(one[0].id);
    expect(new Set(both.map((f) => f.id)).size).toBe(3);
  });

  it("flags nothing on an empty CV and survives empty sources", () => {
    expect(findUnsupported(emptyCv("es"), src(""))).toEqual([]);
    expect(run("es", exp({ role: "Chofer", company: "Rutas Nube", start: "2020" }), src(""))).toHaveLength(3);
  });

  it("does not join facts from separate messages", () => {
    expect(run("es", exp({ company: "Grupo Nube" }), src("", ["trabajé en un grupo", "nube"]))).toHaveLength(1);
  });

  // Known limitation: the check looks for the value, not for what was said about it.
  it("treats a number the person denied as given", () => {
    expect(run("es", bullet("Lideré a 40 personas"), src("", ["no eran 40 personas, eran menos"]))).toEqual([]);
  });

  // Known limitation: the same figure counting something else is not noticed.
  it("does not compare what a figure counts", () => {
    expect(run("es", bullet("Abrí 15 tiendas"), ES)).toEqual([]);
  });

  it("stays fast on a long file", () => {
    const start = performance.now();
    run("es", exp({ role: "Director general", company: "Nada Que Ver", bullets: ["Ahorré 77%"] }), src(FILE_ES.repeat(100)));
    expect(performance.now() - start).toBeLessThan(2000);
  });
});
