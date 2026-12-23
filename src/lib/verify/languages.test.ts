import { describe, expect, it } from "vitest";
import { emptyCv, type Cv, type Lang } from "../cv/schema";
import { splitCompound, type NewLang } from "./lexicon-more";
import { findUnsupported } from "./index";
import { guessLang, guessLike, words } from "./text";

// Every person and company here is made up.
type Case = {
  file: string;
  /** Rewritten facts of the file: none of them may be marked. */
  honest: { role: string; company: string; start: string; end: string; bullets: string[]; degree: string };
  /** Bullets with something the file does not say, and the part that must be marked. */
  invented: [bullet: string, value: string][];
  wrongTitle: string;
  /** Said in the chat, and a true bullet written from it. */
  said: [said: string, bullet: string];
};

const cases: Record<NewLang, Case> = {
  fr: {
    file: `Élodie Garnier
elodie.garnier@example.com | 06 12 34 56 78
EXPÉRIENCE PROFESSIONNELLE
Responsable de magasin, Librairie Le Cèdre Bleu
Mars 2021 - Aujourd'hui
- J'ai dirigé une équipe de douze personnes dans 3 boutiques
- Hausse des ventes de 20 % avec un budget de 12 500 €
FORMATION
Licence en gestion, Université de Lille, 2014 - 2017`,
    honest: {
      role: "Responsable de magasin", company: "Librairie Le Cèdre Bleu", start: "mars 2021", end: "aujourd'hui", degree: "Licence en gestion",
      bullets: ["Encadrement de 12 personnes dans trois boutiques", "Augmentation des ventes de 20 % avec 12.500 € de budget"],
    },
    invented: [["Encadrement de 15 personnes", "15"], ["Hausse des ventes de 35 %", "35 %"], ["Gestion d'un budget de deux millions d'euros", "deux millions d'euros"], ["Équipe de vingt personnes", "vingt"], ["En poste depuis juin 2019", "juin 2019"]],
    wrongTitle: "Infirmière",
    said: ["J'ai formé quatre-vingt-dix vendeurs en avril 2024", "Formation de 90 vendeurs en avril 2024"],
  },
  de: {
    file: `Jürgen Weiß
juergen.weiss@example.com | 0151 23456789
BERUFSERFAHRUNG
Filialleiter, Buchhandlung Blaue Zeder GmbH
März 2021 - heute
- Leitung eines Teams von zwölf Mitarbeitern in 3 Filialen
- Umsatz um 20 % gesteigert, Budget von 12.500 €
AUSBILDUNG
Bachelor in Betriebswirtschaft, Universität Köln, 2014 - 2017`,
    honest: {
      role: "Filialleiter", company: "Buchhandlung Blaue Zeder", start: "März 2021", end: "heute", degree: "Bachelor in Betriebswirtschaft",
      bullets: ["Führung von 12 Mitarbeitern in drei Filialen", "Umsatzsteigerung um 20 Prozent bei einem Budget von 12 500 €"],
    },
    invented: [["Leitung von 15 Mitarbeitern", "15"], ["Umsatz um 35 % gesteigert", "35 %"], ["Budget von zwei Millionen Euro", "zwei Millionen Euro"], ["Team von fünfundzwanzig Personen", "fünfundzwanzig"], ["Tätig seit Juni 2019", "Juni 2019"]],
    wrongTitle: "Krankenpfleger",
    said: ["Ich habe im April 2024 vierundzwanzig Verkäufer geschult", "Schulung von 24 Verkäufern im April 2024"],
  },
  pt: {
    file: `João Gonçalves
joao.goncalves@example.com | (11) 91234-5678
EXPERIÊNCIA PROFISSIONAL
Gerente de loja, Livraria Cedro Azul Ltda.
Março 2021 - Atual
- Liderei uma equipe de doze pessoas em 3 lojas
- Aumentei as vendas em 20% com orçamento de R$ 12.500
FORMAÇÃO
Bacharelado em Administração, Universidade de São Paulo, 2014 - 2017`,
    honest: {
      role: "Gerente de loja", company: "Livraria Cedro Azul", start: "março 2021", end: "atual", degree: "Bacharelado em Administração",
      bullets: ["Liderança de 12 pessoas em três lojas", "Aumento de 20% nas vendas com orçamento de R$ 12.500"],
    },
    invented: [["Liderança de 15 pessoas", "15"], ["Aumento de 35% nas vendas", "35%"], ["Orçamento de dois milhões de reais", "dois milhões de reais"], ["Equipe de vinte pessoas", "vinte"], ["No cargo desde junho 2019", "junho 2019"]],
    wrongTitle: "Enfermeiro",
    said: ["Treinei quarenta e cinco vendedores em abril de 2024", "Treinamento de 45 vendedores em abril de 2024"],
  },
  it: {
    file: `Niccolò Ferrero
niccolo.ferrero@example.com | 333 123 4567
ESPERIENZA PROFESSIONALE
Responsabile di negozio, Libreria Cedro Blu S.r.l.
Marzo 2021 - Oggi
- Ho guidato una squadra di dodici persone in 3 negozi
- Vendite aumentate del 20% con un budget di 12.500 €
ISTRUZIONE
Laurea in Economia, Università di Bologna, 2014 - 2017`,
    honest: {
      role: "Responsabile di negozio", company: "Libreria Cedro Blu", start: "marzo 2021", end: "oggi", degree: "Laurea in Economia",
      bullets: ["Guida di 12 persone in tre negozi", "Aumento delle vendite del 20% con 12 500 € di budget"],
    },
    invented: [["Guida di 15 persone", "15"], ["Vendite aumentate del 35%", "35%"], ["Budget di due milioni di euro", "due milioni di euro"], ["Squadra di venticinque persone", "venticinque"], ["In carica da giugno 2019", "giugno 2019"]],
    wrongTitle: "Infermiere",
    said: ["Ho formato quarantacinque venditori ad aprile 2024", "Formazione di 45 venditori ad aprile 2024"],
  },
};

const withJob = (lang: Lang, job: Partial<Cv["experience"][number]>): Cv => ({
  ...emptyCv(lang),
  experience: [{ id: "e1", role: "", company: "", location: "", start: "", end: "", bullets: [], ...job }],
});
const marked = (cv: Cv, file: string, said: string[] = []) => findUnsupported(cv, { file, said, confirmed: [] }).map(({ value }) => value);

describe.each(Object.entries(cases) as [NewLang, Case][])("facts in %s", (lang, { file, honest, invented, wrongTitle, said }) => {
  const { degree, ...job } = honest;

  it("lets the facts of the file through, in other words", () => {
    const cv = { ...withJob(lang, job), education: [{ id: "d1", degree, school: "", start: "2014", end: "2017", details: "" }] };
    expect(marked(cv, file)).toEqual([]);
  });

  it.each(invented)("marks %s", (bullet, value) => {
    const values = marked(withJob(lang, { bullets: [bullet] }), file);
    expect(values.join(" | ")).toContain(value);
  });

  it("marks a job title, a company, a phone and an e-mail that are not there", () => {
    expect(marked(withJob(lang, { role: wrongTitle }), file)).toEqual([wrongTitle]);
    expect(marked(withJob(lang, { company: "Nordwind Kappa" }), file)).toEqual(["Nordwind Kappa"]);
    const cv = emptyCv(lang);
    expect(marked({ ...cv, person: { ...cv.person, email: "other@example.org", phone: "+49 30 998877" } }, file)).toHaveLength(2);
  });

  it("takes what the person said", () => {
    expect(marked(withJob(lang, { bullets: [said[1]] }), file, [said[0]])).toEqual([]);
    expect(marked(withJob(lang, { bullets: [said[1]] }), file)).not.toEqual([]);
  });

  it("knows which language the file is in", () => {
    expect(guessLang(file)).toBe(lang);
  });
});

describe("languages that look alike", () => {
  it.each([
    ["Atendí a los clientes en el mostrador y llevé la caja", "es"],
    ["Managed a team in a restaurant", "en"],
    ["Site b.com", null],
    ["No answer", null],
  ] as const)("reads %s as before", (text, lang) => {
    expect(guessLang(text)).toBe(lang);
  });

  it("prefers the language of the resume when a line could be two", () => {
    expect(guessLike("Vendas de livros para clientes", "pt")).toBe("pt");
  });

  it("reads ß as ss and takes German compounds apart", () => {
    expect(words("Weiß")).toBe("weiss");
    expect(splitCompound("filialleiter").length).toBeGreaterThan(1);
  });
});

it.each([
  ["pt", "Março 2021", "Gerente de loja  Março 2021 – Atual"],
  ["pt", "out 2019", "Vendedor out 2019 – fev 2021"],
  ["it", "mag 2020", "Commesso mag 2020 – oggi"],
  ["it", "gen 2020", "Commesso gen 2020"],
] as const)("reads a month that is also a word next to the job: %s %s", (lang, start, file) => {
  const cv = emptyCv(lang);
  cv.experience = [{ id: "a", role: "", company: "", location: "", start, end: "", bullets: [] }];
  expect(findUnsupported(cv, { file, said: [], confirmed: [] })).toEqual([]);
  expect(findUnsupported(cv, { file: "Marco 2 lojas, rolled out 15 stores, gen 2", said: [], confirmed: [] })).not.toEqual([]);
});
