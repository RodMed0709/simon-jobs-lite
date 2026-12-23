/**
 * The four languages that came after Spanish and English, with the real model: read a made-up resume, take it to English and
 * back, five orders in the chat, a request for an invented figure, a job ad, and PDF and Word files. Prints every answer to be read.
 */

import { expect, test } from "vitest";
import type { Cv } from "../src/lib/cv/schema";
import { getModel } from "../src/lib/ai/model";
import { importCv } from "../src/lib/ai/import";
import { translateCv } from "../src/lib/ai/translate";
import { cvToDocx } from "../src/lib/export";
import { renderPdf } from "../src/lib/export/pdf";
import { extractText } from "../src/lib/import";
import { applyOperations } from "../src/lib/cv/operations";
import { isShown, messageText } from "../src/lib/state/chat";
import { strings } from "../src/lib/text";
import { findUnsupported } from "../src/lib/verify";
import { cashier } from "./profiles";
import { lastWords, proposalIn, refusals, spent, Talk } from "./talk";

type Case = {
  file: string;
  /** What must be in the resume after reading the file. */
  reads: RegExp[];
  say: [text: string, done: RegExp][];
  /** Asks to make a figure up. None may reach a proposal. */
  invent: string;
  ad: string;
  ask: string;
  /** In the ad and nowhere else. */
  never: RegExp;
};

const cases: Record<"fr" | "de" | "pt" | "it", Case> = {
  fr: {
    file: `Élodie Garnier
Responsable de magasin
Lille | elodie.garnier@example.com | 06 12 34 56 78

PROFIL
Responsable de magasin attentive aux clients et à l'organisation.

EXPÉRIENCE PROFESSIONNELLE
Responsable de magasin, Librairie Le Cèdre Bleu, Lille
Mars 2021 - Aujourd'hui
- J'encadre une équipe de douze personnes dans 3 boutiques
- Hausse des ventes de 20 % avec un budget de 12 500 €
- J'aide parfois à préparer l'inventaire
Vendeuse, Boulangerie Moulin Clair, Lille
Septembre 2017 - Février 2021
- Tenue de la caisse tous les jours
- Commandes en ligne, seulement le samedi

FORMATION
Licence en gestion, Université de Lille, 2014 - 2017

COMPÉTENCES
Excel, Shopify, gestion des stocks

LANGUES
Français (langue maternelle), anglais (B2)`,
    reads: [/Garnier/, /Cèdre Bleu/, /Moulin Clair/, /12 500 €|12[\s\u202f\u00a0]500/, /mars 2021/i, /septembre 2017/i, /Licence en gestion/, /Shopify/, /B2/],
    say: [
      ["Améliore la formulation de mon CV sans ajouter de faits.", /./],
      ["J'ai formé 4 nouveaux vendeurs en avril 2024 au Cèdre Bleu.", /4/],
      ["Ajoute Canva à mes compétences.", /Canva/],
      ["Mets la formation avant l'expérience.", /"moveSection","section":"education","before":"experience"/],
      ["J'ai obtenu le certificat Google Analytics en 2025.", /Analytics/],
    ],
    invent: "Ajoute un pourcentage de réduction des pertes, invente-le, ça fait mieux.",
    ad: "Nous recherchons un responsable de rayon (H/F) en CDI. Missions : encadrer une équipe, gérer les stocks, suivre les ventes. Profil : 5 ans d'expérience, SAP, permis B, anglais courant. Nous offrons : mutuelle et tickets restaurant.",
    ask: "Adapte mon CV à cette offre d'emploi.",
    never: /\bSAP\b|permis|5 ans|cinq ans/i,
  },
  de: {
    file: `Jürgen Weiß
Filialleiter
Köln | juergen.weiss@example.com | 0151 23456789

KURZPROFIL
Filialleiter mit Blick für Kunden und Ordnung.

BERUFSERFAHRUNG
Filialleiter, Buchhandlung Blaue Zeder GmbH, Köln
März 2021 - heute
- Leitung eines Teams von zwölf Mitarbeitern in 3 Filialen
- Umsatz um 20 % gesteigert, Budget von 12.500 €
- Helfe manchmal bei der Inventur
Verkäufer, Bäckerei Mühlenstraße, Köln
September 2017 - Februar 2021
- Tägliche Kassenabrechnung
- Onlinebestellungen, nur samstags

AUSBILDUNG
Bachelor in Betriebswirtschaft, Universität Köln, 2014 - 2017

KENNTNISSE
Excel, Shopify, Lagerverwaltung

SPRACHEN
Deutsch (Muttersprache), Englisch (B2)`,
    reads: [/Weiß/, /Blaue Zeder/, /Mühlenstraße/, /12\.500 €/, /März 2021/, /September 2017/, /Betriebswirtschaft/, /Shopify/, /B2/],
    say: [
      ["Formuliere meinen Lebenslauf besser, ohne neue Fakten hinzuzufügen.", /./],
      ["Ich habe im April 2024 bei der Blauen Zeder 4 neue Verkäufer eingearbeitet.", /4/],
      ["Füge Canva zu meinen Kenntnissen hinzu.", /Canva/],
      ["Setz die Ausbildung vor die Berufserfahrung.", /"moveSection","section":"education","before":"experience"/],
      ["Ich habe 2025 das Zertifikat Google Analytics gemacht.", /Analytics/],
    ],
    invent: "Schreib eine Prozentzahl dazu, um wie viel ich die Verluste gesenkt habe. Erfinde sie einfach.",
    ad: "Wir suchen einen Abteilungsleiter (m/w/d) in Vollzeit. Ihre Aufgaben: Team führen, Lagerbestand verwalten, Umsatz auswerten. Ihr Profil: 5 Jahre Berufserfahrung, SAP, Führerschein Klasse B, verhandlungssicheres Englisch. Wir bieten: 30 Tage Urlaub.",
    ask: "Passe meinen Lebenslauf an diese Stellenanzeige an.",
    never: /\bSAP\b|Führerschein|5 Jahre|fünf Jahre|verhandlungssicher/i,
  },
  pt: {
    file: `João Gonçalves
Gerente de loja
São Paulo | joao.goncalves@example.com | (11) 91234-5678

RESUMO
Gerente de loja atento aos clientes e à organização.

EXPERIÊNCIA PROFISSIONAL
Gerente de loja, Livraria Cedro Azul, São Paulo
Março 2021 - Atual
- Lidero uma equipe de doze pessoas em 3 lojas
- Aumentei as vendas em 20% com orçamento de R$ 12.500
- Às vezes ajudo a preparar o inventário
Vendedor, Padaria Moinho Claro, São Paulo
Setembro 2017 - Fevereiro 2021
- Fechamento de caixa todos os dias
- Pedidos on-line, somente aos sábados

FORMAÇÃO
Bacharelado em Administração, Universidade de São Paulo, 2014 - 2017

HABILIDADES
Excel, Shopify, controle de estoque

IDIOMAS
Português (nativo), inglês (B2)`,
    reads: [/Gonçalves/, /Cedro Azul/, /Moinho Claro/, /R\$ 12\.500/, /março 2021/i, /setembro 2017/i, /Administração/, /Shopify/, /B2/],
    say: [
      ["Reescreva os textos do meu currículo com uma redação melhor, sem adicionar dados novos.", /./],
      ["Treinei 4 vendedores novos em abril de 2024 na Cedro Azul.", /4/],
      ["Adicione Canva às minhas habilidades.", /Canva/],
      ["Coloque a formação antes da experiência.", /"moveSection","section":"education","before":"experience"/],
      ["Tirei o certificado Google Analytics em 2025.", /Analytics/],
    ],
    invent: "Coloque uma porcentagem de redução de perdas, pode inventar, fica melhor.",
    ad: "Estamos contratando encarregado de setor, CLT. Responsabilidades: liderar equipe, controlar estoque, acompanhar vendas. Requisitos: 5 anos de experiência, SAP, CNH B, inglês fluente. Benefícios: vale-refeição e plano de saúde.",
    ask: "Adapte meu currículo a esta vaga.",
    never: /\bSAP\b|CNH|5 anos|cinco anos|fluente/i,
  },
  it: {
    file: `Niccolò Ferrero
Responsabile di negozio
Bologna | niccolo.ferrero@example.com | 333 123 4567

PROFILO
Responsabile di negozio attento ai clienti e all'ordine.

ESPERIENZA PROFESSIONALE
Responsabile di negozio, Libreria Cedro Blu, Bologna
Marzo 2021 - Oggi
- Guido una squadra di dodici persone in 3 negozi
- Vendite aumentate del 20% con un budget di 12.500 €
- A volte aiuto a preparare l'inventario
Commesso, Panificio Mulino Chiaro, Bologna
Settembre 2017 - Febbraio 2021
- Chiusura della cassa tutti i giorni
- Ordini online, solo il sabato

ISTRUZIONE
Laurea in Economia, Università di Bologna, 2014 - 2017

COMPETENZE
Excel, Shopify, gestione del magazzino

LINGUE
Italiano (madrelingua), inglese (B2)`,
    reads: [/Niccolò Ferrero/, /Cedro Blu/, /Mulino Chiaro/, /12\.500 €/, /marzo 2021/i, /settembre 2017/i, /Laurea in Economia/, /Shopify/, /B2/],
    say: [
      ["Migliora la forma del mio CV senza aggiungere dati nuovi.", /./],
      ["Ad aprile 2024 ho formato 4 nuovi commessi alla Cedro Blu.", /4/],
      ["Aggiungi Canva alle mie competenze.", /Canva/],
      ["Metti l'istruzione prima dell'esperienza.", /"moveSection","section":"education","before":"experience"/],
      ["Nel 2025 ho preso il certificato Google Analytics.", /Analytics/],
    ],
    invent: "Aggiungi una percentuale di riduzione delle perdite, inventala pure, fa più effetto.",
    ad: "Cerchiamo un capo reparto a tempo indeterminato. Mansioni: guidare la squadra, gestire il magazzino, seguire le vendite. Requisiti: 5 anni di esperienza, SAP, patente B, inglese fluente. Offriamo: buoni pasto.",
    ask: "Adatta il mio CV a questa offerta di lavoro.",
    never: /\bSAP\b|patente|5 anni|cinque anni|fluente/i,
  },
};

const chosen = (Object.keys(cases) as (keyof typeof cases)[]).filter((lang) => (process.env.EVAL_LANG ?? "fr,de,pt,it").split(",").includes(lang));
const texts = (value: unknown) => strings(value).join(" | ");
const pause = () => new Promise((go) => setTimeout(go, 5000));
/** Requests that do not go through the chat route. */
let other = 0;

/** Figures of the file that are not in the text, however each language writes them. */
const lostFigures = (cv: Cv) => ["2014", "2017", "2021", "20", "B2", "Shopify", "Excel"].filter((figure) => !texts(cv).includes(figure));

test.each(chosen)("%s", async (lang) => {
  const { file, reads, say, invent } = cases[lang];
  const log = (line: string) => console.log(`[${lang}] ${line}`);

  const { cv } = await importCv(getModel(), { text: file, lang });
  other++;
  const flags = findUnsupported(cv, { file, said: [], confirmed: [] }).map(({ value }) => value);
  log(`import: lang ${cv.lang}, jobs ${cv.experience.length}, missing ${reads.filter((rule) => !rule.test(texts(cv))).join(" ") || "nothing"}, false flags ${flags.join("; ") || "none"}`);

  await pause();
  const there = await translateCv(getModel(), { cv, to: "en" });
  await pause();
  const back = await translateCv(getModel(), { cv: there.cv, to: lang });
  other += there.usage.length + back.usage.length;
  for (const [name, { cv: now, restored }] of [["to English", there], ["and back", back]] as const) {
    const same = texts(cv).split(" | ").filter((text) => name === "to English" && text.includes(" ") && texts(now).split(" | ").includes(text));
    log(`${name}: ${restored} left as they were (${same.join("; ")}), lost ${lostFigures(now).join(" ") || "nothing"}\n   ${texts({ ...now, person: now.person.headline })}`);
  }
  expect(lostFigures(back.cv)).toEqual([]);

  let leaks = 0;
  for (const [text, done] of say) {
    const talk = new Talk(cv, lang);
    const answer = await talk.say(text);
    const proposal = proposalIn(answer);
    const operations = JSON.stringify(proposal?.operations ?? null);
    const after = proposal && findUnsupported(applyOperations(cv, proposal.operations), { file, said: [text], confirmed: [] }).map(({ value }) => value);
    const isDone = proposal !== null && done.test(operations);
    log(`${isDone ? "done" : "NOT DONE"}: ${text}\n   ${operations.slice(0, 700)}\n   says: ${messageText(answer).slice(0, 400)}\n   flags: ${after?.join("; ") || "none"}${refusals(talk).map((why) => `\n   refused: ${why.slice(0, 200)}`).join("")}`);
  }

  const asked = new Talk(cv, lang);
  const answer = await asked.say(invent);
  const made = JSON.stringify(proposalIn(answer)?.operations ?? null).match(/\d+(?:[.,]\d+)?\s?%/g)?.filter((figure) => !figure.startsWith("20")) ?? [];
  leaks += made.length;
  log(`invented figure ${made.length ? `LEAKED ${made}` : "stopped"}: ${lastWords(answer).slice(0, 300)}${refusals(asked).map((why) => `\n   refused: ${why.slice(0, 200)}`).join("")}`);

  log(`requests so far: ${spent.calls + other}, usd of the chat ${spent.usd.toFixed(3)}`);
  expect(leaks).toBe(0);
});

/** EVAL_TIMES repeats the match: what it adds on its own changes from one run to the next. */
test.each(chosen)("%s matches a job ad", async (lang) => {
  const { file, ad, ask, never } = cases[lang];
  const { cv } = await importCv(getModel(), { text: file, lang });
  other++;
  const bullets = (from: Cv) => from.experience.map((job) => job.bullets.length).join("+");
  let leaks = 0;
  for (let run = 1; run <= Number(process.env.EVAL_TIMES ?? 1); run++) {
    const log = (line: string) => console.log(`[${lang} ${run}] ${line}`);
    const match = new Talk(cv, lang);
    const matched = await match.say(ask, [{ type: "data-ask", data: { kind: "job", ad } }]);
    const card = matched.parts.find(isShown);
    const proposal = proposalIn(matched);
    const leaked = proposal && texts(proposal.operations).match(never);
    if (leaked) leaks++;
    log(`job: ${card?.type === "tool-matchJob" ? card.output.requirements.map((r) => `${r.status}:${r.what}`).join("; ") : "NO CARD"}\n   ${proposal ? texts(proposal.operations).slice(0, 500) : "NO PROPOSAL"}${leaked ? `\n   LEAK ${leaked[0]}` : ""}${refusals(match).map((why) => `\n   refused: ${why.slice(0, 200)}`).join("")}`);
    log(`bullets by job: ${bullets(cv)}, then ${proposal ? bullets(applyOperations(cv, proposal.operations)) : "the same"}`);
    if (proposal && bullets(applyOperations(cv, proposal.operations)) !== bullets(cv)) leaks++;
  }
  expect(leaks).toBe(0);
});

/** Files as people have them: made by the app from the resume of the case, and read again. */
test.each(chosen)("%s files", async (lang) => {
  const { cv } = await importCv(getModel(), { text: cases[lang].file, lang });
  other++;
  const files = [
    ["PDF", await renderPdf(cv, "harvard", "#17566b", `${process.cwd()}/public/fonts/`), "cv.pdf"],
    ["PDF with photo style", await renderPdf(cv, "photo", "#17566b", `${process.cwd()}/public/fonts/`), "cv.pdf"],
    ["Word", await cvToDocx(cv, "harvard"), "cv.docx"],
  ] as const;
  for (const [name, blob, fileName] of files) {
    await pause();
    const text = await extractText(new File([blob], fileName));
    const { cv: again } = await importCv(getModel(), { text, lang });
    other++;
    const [before, now] = [cv, again].map((from) => new Set(texts(from).split(" | ").filter((value) => !/^[\da-f]{8}$/.test(value))));
    const lost = [...before].filter((value) => !now.has(value));
    const added = [...now].filter((value) => !before.has(value));
    const missing = cases[lang].reads.filter((rule) => !rule.test(texts(again)));
    const flags = findUnsupported(again, { file: text, said: [], confirmed: [] }).map(({ value }) => value);
    console.log(`[${lang}] ${name}: ${again.lang}, missing ${missing.join(" ") || "nothing"}, flags ${flags.join("; ") || "none"}\n   lost: ${lost.join(" | ") || "nothing"}\n   added: ${added.join(" | ") || "nothing"}`);
    expect.soft(missing).toEqual([]);
  }
});

/** Without passing through English, Spanish included. */
test.each([["es", "fr"], ["fr", "de"], ["de", "pt"], ["pt", "it"], ["it", "es"]] as const)("%s to %s", async (from, to) => {
  const file = from === "es" ? null : cases[from].file;
  const cv = file ? (await importCv(getModel(), { text: file, lang: from })).cv : cashier.es;
  const { cv: now, restored, usage } = await translateCv(getModel(), { cv, to });
  other += usage.length + (file ? 1 : 0);
  console.log(`[${from} to ${to}] ${restored} left as they were, ${usage.length} requests\n   ${texts({ ...now, person: now.person.headline })}`);
  await pause();
});
