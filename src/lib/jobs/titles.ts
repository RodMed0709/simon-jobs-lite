/** Common trades with their names in both languages, so "Enfermera general" also finds "Registered Nurse". */

import { plain } from "../text";
import type { Lang } from "../cv/schema";

type Trade = Record<Lang, string> & {
  /** Matched against a title in lower case and without accents. */
  names: RegExp;
  /** Titles that use the same word for something else. */
  not?: RegExp;
};

const trade = (en: string, es: string, names: string, not?: RegExp): Trade => ({ en, es, names: new RegExp(`(?<![\\p{L}\\p{N}])(?:${names})(?![\\p{L}\\p{N}])`, "u"), not });

/** The first that fits wins, so the narrow ones go before the wide ones. */
export const trades: Trade[] = [
  trade("nurse", "enfermera", "nurs(?:e|es|ing)|rn|lpn|enfermer[oa]s?|enfermeria"),
  trade("physician", "médico", "physicians?|doctor|medic[oa]s?"),
  trade("pharmacist", "farmacéutico", "pharmacists?|farmaceutic[oa]s?|quimic[oa] farmac\\p{L}*"),
  trade("psychologist", "psicólogo", "psycholog(?:ist|ists)|psicolog[oa]s?|therapists?|terapeutas?"),
  trade("UX researcher", "investigador UX", "(?:ux|user)(?: experience)? research(?:er|ers)?"),
  trade("postdoctoral researcher", "investigador", "post-?doc(?:toral)?|post doctoral|research(?:er| fellow| associate| scientist| assistant)|investigador(?:a|es)?|estancia posdoctoral|posdoctora(?:l|nte)", /\bux\b|\buser\b|\bmarket\b|machine learning/),
  trade("professor", "profesor universitario", "professors?|lecturers?|faculty|profesora? (?:universitari[oa]|titular|asociad[oa]|de asignatura)|docente universitari[oa]|catedratic[oa]"),
  trade("teacher", "maestra", "teachers?|teaching|tutors?|maestr[oa]s?|profesora?|docentes?|instructor(?:a|s)?"),
  trade("accountant", "contador", "accountants?|accounting|bookkeepers?|contadora?|auxiliar contable|analista contable|contabilidad", /engineer|developer|\bai\b/),
  trade("auditor", "auditor", "auditor(?:a|s|es)?"),
  trade("financial analyst", "analista financiero", "financ(?:e|ial) analysts?|analista (?:financier[oa]|de finanzas)"),
  trade("cook", "cocinero", "cooks?|chefs?|sous chef|cociner[oa]s?|line cook|culinary", /devops|engineer|puppet|projet|produit|equipe|product|recruit/),
  trade("waiter", "mesero", "waiter|waitress|server \\(restaurant\\)|meser[oa]s?|camarer[oa]s?|bartenders?|baristas?"),
  trade("driver", "chofer", "(?:truck |delivery )?drivers?|chofer(?:es)?|conductora?|repartidora?", /engineer|software|developer/),
  trade("warehouse worker", "almacenista", "warehouse \\p{L}+|almacenistas?|auxiliar de almacen"),
  trade("data scientist", "científico de datos", "data scien(?:ce|tists?)|cientific[oa] de datos"),
  trade("machine learning engineer", "ingeniero de machine learning", "(?:machine learning|ml|ai|deep learning|computer vision) (?:engineer|developer|researcher|scientist)s?|ingenier[oa] (?:de|en) (?:machine learning|ia|inteligencia artificial)"),
  trade("data engineer", "ingeniero de datos", "data engineers?|ingenier[oa] de datos"),
  trade("data analyst", "analista de datos", "(?:data|bi|business intelligence) analysts?|analista de (?:datos|bi)"),
  trade("devops engineer", "ingeniero devops", "devops|site reliability|sre|platform engineer"),
  trade("frontend developer", "desarrollador frontend", "front-? ?end\\p{L}*"),
  trade("backend developer", "desarrollador backend", "back-? ?end\\p{L}*"),
  trade("QA engineer", "tester de software", "qa|quality assurance|sdet|testers?"),
  trade("software engineer", "desarrollador de software", "developers?$|software (?:\\p{L}+ )?(?:engineer(?:ing)?|developer)s?|(?:full-? ?stack|web|mobile|ios|android) (?:software )?(?:engineer|developer)s?|programmers?|programadora?|desarrolladora?(?: \\p{L}+)*|ingenier[oa] (?:de|en) (?:software|sistemas)"),
  trade("product manager", "product manager", "product (?:manager|owner)s?|gerente de producto"),
  trade("project manager", "gerente de proyectos", "project (?:manager|coordinator)s?|(?:gerente|coordinadora?|lider|jef[ea]) de proyectos?"),
  trade("graphic designer", "diseñador gráfico", "graphic design(?:er|ers)?|disenadora? grafic[oa]"),
  trade("UX designer", "diseñador UX", "(?:ux|ui|product)(?:/ui)? design(?:er|ers)?|disenadora? (?:ux|ui|de producto)"),
  trade("marketing specialist", "especialista en marketing", "marketing|mercadotecnia|community manager"),
  trade("sales representative", "ejecutivo de ventas", "sales|account executives?|vended(?:or|ora|ores)|(?:ejecutiv[oa]|asesora?|gerente|representante) (?:de ventas|comercial)|ventas", /engineer|salesforce/),
  trade("customer support", "atención a clientes", "customer (?:service|support|success|care|experience)|(?:atencion|servicio) (?:a|al|a los) clientes?|call center"),
  trade("recruiter", "reclutador", "recruit(?:er|ers|ment)|talent acquisition|reclutadora?|recursos humanos|human resources|hr"),
  trade("administrative assistant", "asistente administrativo", "(?:administrative|executive|virtual|office) assistants?|(?:asistente|auxiliar) (?:administrativ[oa]|ejecutiv[oa]|virtual)|secretari[oa]s?|recepcionistas?|receptionists?"),
  trade("translator", "traductor", "translators?|interpreters?|traductora?|interprete"),
  trade("writer", "redactor", "(?:copy|content |technical )?writers?|copywriters?|editors?|redactora?|editora?"),
  trade("lawyer", "abogado", "lawyers?|attorneys?|paralegals?|legal counsel|abogad[oa]s?"),
  trade("architect", "arquitecto", "architects?|arquitect[oa]s?", /software|solutions?|cloud|data|aws|security|enterprise|soluciones|partner/),
  trade("electrician", "electricista", "electricians?|electricistas?"),
  trade("mechanical engineer", "ingeniero mecánico", "mechanical engineers?|ingenier[oa] mecanic[oa]"),
  trade("civil engineer", "ingeniero civil", "civil engineers?|ingenier[oa] civil"),
  trade("biomedical engineer", "ingeniero biomédico", "biomedical|biomedic[oa]"),
];

export function tradeOf(title: string): Trade | null {
  const base = plain(title);
  return trades.find(({ names, not }) => names.test(base) && !not?.test(base)) ?? null;
}

export function isTrade(title: string, { names, not }: Trade): boolean {
  const base = plain(title);
  return names.test(base) && !not?.test(base);
}

export type Level = 0 | 1 | 2 | 3;
const LEVELS: [Level, RegExp][] = [
  [3, /\b(?:director|directora|head|vp|vice president|chief|cto|cfo|ceo|coo|executive director|vicepresidente)\b/],
  [2, /\b(?:senior|sr|staff|lead|principal|semi ?senior plus)\b/],
  [0, /\b(?:intern|internship|trainee|junior|jr|entry[- ]level|graduate|becari[oa]|practicante|pasante|aprendiz)\b/],
];

/** Null when the title does not say. */
export const levelIn = (title: string): Level | null => LEVELS.find(([, names]) => names.test(plain(title)))?.[0] ?? null;

const RANK_WORDS = /(?<![\p{L}\p{N}])(?:senior|sr|semi ?senior|ssr|junior|jr|staff|lead|principal|intern|trainee|becari[oa]|practicante|pasante|general|mid[- ]level|entry[- ]level|[iv]{1,3})\.?(?![\p{L}\p{N}])/giu;
export const withoutRank = (title: string) => title.replace(RANK_WORDS, " ").replace(/\s+/g, " ").trim();
