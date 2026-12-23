import { describe, expect, it } from "vitest";
import { looksLikeJobAd } from "../advice/job-ad";
import { langs } from "../lang";
import { applyOperations } from "../cv/operations";
import { findUnsupported } from "../verify";
import { tradeOf } from "../jobs/titles";
import { sampleDoc } from "../state/sample";
import { sameFigures } from "./figures";
import { changesLanguage, languageIn } from "./language-names";
import { inventedLevel } from "./language-level";
import { inventedSize } from "./scale";
import { lostSenses } from "./sense";
import { isUntranslated, keepsFacts, translateDate } from "./translate";
import { dropsCharge, inflatedVerb, inflatesTranslation, lostHelp } from "./wording";

describe("dates in every language", () => {
  const march = { es: "Marzo 2021", en: "March 2021", fr: "mars 2021", de: "März 2021", pt: "março 2021", it: "marzo 2021" };
  const now = { es: "Actual", en: "Present", fr: "aujourd'hui", de: "heute", pt: "atual", it: "oggi" };
  const pairs = langs.flatMap((from) => langs.map((to) => [from, to] as const));

  it.each(pairs)("goes from %s to %s", (from, to) => {
    expect(translateDate(march[from], to).toLowerCase()).toBe(march[to].toLowerCase());
    expect(translateDate(now[from], to).toLowerCase()).toBe(translateDate(now[to], to).toLowerCase());
  });

  it("leaves alone what is only a number", () => {
    for (const to of langs) expect(translateDate("03/2021", to)).toBe("03/2021");
  });
});

describe("figures in a translation", () => {
  it("reads thousands and decimals as each country writes them", () => {
    expect(sameFigures("Budget of 12,500 dollars", "Budget de 12 500 dollars", "en", "fr")).toBe(true);
    expect(sameFigures("Budget of 12,500 dollars", "Budget von 12.500 Dollar", "en", "de")).toBe(true);
    expect(sameFigures("Average 9.2", "Media 9,2", "en", "it")).toBe(true);
    expect(sameFigures("Average 9.2", "Schnitt 92", "en", "de")).toBe(false);
    expect(sameFigures("Led 12 people", "Liderança de 15 pessoas", "en", "pt")).toBe(false);
  });

  it("refuses a translation that loses a name or a figure", () => {
    expect(keepsFacts("Built reports in Power BI for 40 stores", "Création de rapports Power BI pour 40 magasins", 200, ["Power BI"], "en", "fr")).toBe(true);
    expect(keepsFacts("Built reports in Power BI for 40 stores", "Création de rapports pour 40 magasins", 200, ["Power BI"], "en", "fr")).toBe(false);
    expect(keepsFacts("Built reports for 40 stores", "Création de rapports pour les magasins", 200, [], "en", "fr")).toBe(false);
  });

  it("tells a line that came back in the same language", () => {
    const line = "I managed the weekly schedule and trained the new people of the team";
    for (const to of ["fr", "de", "pt", "it"] as const) expect(isUntranslated(line, line, to, "en"), to).toBe(true);
    expect(isUntranslated(line, "Ich habe den Wochenplan geführt und die neuen Leute im Team geschult", "de", "en")).toBe(false);
  });

  it("does not take a word that both languages write for a sign: 'in'", () => {
    expect(isUntranslated("Laurea in Economia", "Degree in Economics", "en", "it")).toBe(false);
    expect(isUntranslated("Bachelor in Betriebswirtschaft", "Bachelor in Business Administration", "en", "de")).toBe(false);
  });

  it("lets a job title be the usual one, and keeps who answers for something", () => {
    expect(dropsCharge("Responsable de magasin attentive aux clients", "Store manager attentive to customers")).toBe(false);
    expect(dropsCharge("Responsable des stocks", "Works on the stock")).toBe(true);
    expect(inflatesTranslation("Guido una squadra di dodici persone", "Lead a team of twelve people")).toBe(false);
    expect(inflatesTranslation("Aiuto con l'inventario", "Manage the inventory")).toBe(true);
  });
});

describe("names of languages", () => {
  it("come from a table, in any direction", () => {
    expect(languageIn("Italiano", "it", "es")).toBe("Italiano");
    expect(languageIn("Italiano", "it", "de")).toBe("Italienisch");
    expect(languageIn("anglais", "fr", "pt")).toBe("inglês");
    expect(languageIn("Klingon", "en", "fr")).toBeNull();
  });

  it("tells one language from another", () => {
    expect(changesLanguage("Italiano", "Español", "it", "es")).toBe(true);
    expect(changesLanguage("Inglés", "English", "es", "en")).toBe(false);
    expect(changesLanguage("Mixteco", "Mixtec", "es", "en")).toBe(false);
  });
});

describe("claims in the new languages", () => {
  it.each([
    ["fr", "J'ai aidé à préparer les commandes", "Dirigé la préparation des commandes"],
    ["de", "Ich habe bei den Bestellungen geholfen", "Leitete die Bestellungen"],
    ["pt", "Ajudei a preparar os pedidos", "Liderei a preparação dos pedidos"],
    ["it", "Ho aiutato a preparare gli ordini", "Diretto la preparazione degli ordini"],
  ])("stops help turned into command: %s", (_, told, written) => {
    expect(inflatedVerb(written, told)).not.toBeNull();
    expect(inflatedVerb(written, written)).toBeNull();
  });

  it("keeps 'helped to' in a rewrite", () => {
    expect(lostHelp(["J'aide parfois à préparer l'inventaire"], ["Je prépare parfois l'inventaire"], "")).not.toBeNull();
    expect(lostHelp(["Helfe manchmal bei der Inventur"], ["Mache manchmal die Inventur"], "")).not.toBeNull();
    expect(lostHelp(["A volte aiuto a preparare l'inventario"], ["A volte preparo l'inventario"], "")).not.toBeNull();
    expect(lostHelp(["Às vezes ajudo a preparar o inventário"], ["Às vezes preparo o inventário"], "")).not.toBeNull();
  });

  it.each([
    ["fr", "Service de centaines de clients", "J'ai servi des clients"],
    ["de", "Betreuung von Hunderten von Kunden", "Ich habe Kunden betreut"],
    ["pt", "Atendimento a centenas de clientes", "Atendi clientes"],
    ["it", "Servizio a centinaia di clienti", "Ho servito clienti"],
  ])("stops a size nobody gave: %s", (_, written, told) => {
    expect(inventedSize(written, told)).not.toBeNull();
    expect(inventedSize(written, written)).toBeNull();
  });

  it.each([
    ["fr", "Travail sans supervision", "Travail avec supervision"],
    ["de", "Arbeit ohne Aufsicht", "Arbeit mit Aufsicht"],
    ["pt", "Trabalho sem supervisão", "Trabalho com supervisão"],
    ["it", "Lavoro senza supervisione", "Lavoro con supervisione"],
  ])("sees a lost negation: %s", (_, before, after) => {
    expect(lostSenses(before, after)).not.toEqual([]);
    expect(lostSenses(before, before)).toEqual([]);
  });

  it.each([
    ["Courant", "Je parle anglais"],
    ["Verhandlungssicher", "Ich spreche Englisch"],
    ["Fluente", "Falo inglês"],
    ["Avanzato", "Parlo inglese"],
  ])("stops the level %s when nobody gave one", (level, said) => {
    expect(inventedLevel(level, said)).toBe(true);
    expect(inventedLevel(level, `${said}, ${level.toLowerCase()}`)).toBe(false);
  });
});

describe("job ads and trades", () => {
  const ads = {
    fr: "Nous recherchons un développeur web en CDI.\nMissions : développer notre site et corriger les bugs.\nProfil recherché : 3 ans d'expérience, React, anglais courant.\nNous offrons : télétravail et mutuelle.",
    de: "Wir suchen einen Webentwickler (m/w/d) in Vollzeit.\nIhre Aufgaben: Entwicklung unserer Website.\nIhr Profil: 3 Jahre Berufserfahrung, React, gute Englischkenntnisse.\nWir bieten: Homeoffice und 30 Tage Urlaub.",
    pt: "Estamos contratando desenvolvedor web CLT.\nResponsabilidades: desenvolver nosso site e corrigir erros.\nRequisitos: 3 anos de experiência, React, inglês avançado.\nBenefícios: home office e plano de saúde.",
    it: "Cerchiamo uno sviluppatore web a tempo indeterminato.\nMansioni: sviluppare il nostro sito e correggere errori.\nRequisiti: 3 anni di esperienza, React, inglese fluente.\nOffriamo: smart working e buoni pasto.",
  };
  it.each(Object.entries(ads))("tells an ad in %s", (_, ad) => expect(looksLikeJobAd(ad)).toBe(true));

  it.each([
    ["Infirmière", "nurse"], ["Développeuse web", "software engineer"], ["Krankenschwester", "nurse"], ["Softwareentwickler", "software engineer"],
    ["LKW-Fahrer", "driver"], ["Cozinheiro", "cook"], ["Cientista de dados", "data scientist"], ["Cameriera", "waiter"], ["Ragioniere", "accountant"],
  ])("knows the trade of %s", (title, trade) => expect(tradeOf(title)?.en).toBe(trade));
});

describe("the sample resume", () => {
  it.each(langs)("in %s marks one thing only, the figure that nobody gave", (lang) => {
    const { cv, sources } = sampleDoc(lang);
    const flags = findUnsupported(cv, sources).map(({ value }) => value.replace(/\s/g, ""));
    expect(flags).toEqual(["30%"]);
    expect(applyOperations(cv, [])).toEqual(cv);
  });
});
