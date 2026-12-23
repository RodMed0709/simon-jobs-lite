/** Who the people of a line are: "6 people" must not come back as "6 engineers", however likely that is. */

import { plain } from "../text";

/** One row per kind of worker, in the six languages, so that a line in another language still backs it. */
const ROLES = [
  "engineers|ingenier[oa]s|ingenieur(?:e|es|s|innen)|engenheir[oa]s|ingegneri",
  "developers|programmers|coders|desarrollador(?:es|as)|programador(?:es|as)|developpeu(?:rs|ses)|programmeurs|entwickler(?:n|innen)?|programmierer(?:n|innen)?|desenvolvedor(?:es|as)|sviluppatori|programmatori",
  "designers|disenador(?:es|as)|gestalter(?:n|innen)?|grafiker(?:n|innen)?|progettisti",
  "analysts|analistas|analystes|analysten|analisti",
  "technicians|tecnic(?:os|as|i)|techniciens|techniker(?:n|innen)?",
  "nurses|enfermer[oa]s|infirmier(?:s|es)|pflegekrafte|krankenschwestern|enfermeir[oa]s|infermier[ie]",
  "professionals|specialists|experts|profesionales|especialistas|expertos|professionnels|specialistes|fachkrafte|spezialisten|experten|profissionais|professionisti|specialisti|esperti",
];

const COUNTS: Record<string, string[]> = {
  2: ["two", "dos", "deux", "zwei", "dois", "duas", "due"], 3: ["three", "tres", "trois", "drei", "tre"], 4: ["four", "cuatro", "quatre", "vier", "quatro", "quattro"],
  5: ["five", "cinco", "cinq", "funf", "cinque"], 6: ["six", "seis", "sechs", "sei"], 7: ["seven", "siete", "sept", "sieben", "sete", "sette"], 8: ["eight", "ocho", "huit", "acht", "oito", "otto"],
  9: ["nine", "nueve", "neuf", "neun", "nove"], 10: ["ten", "diez", "dix", "zehn", "dez", "dieci"], 12: ["twelve", "doce", "douze", "zwolf", "doze", "dodici"],
};
const DIGITS = new Map(Object.entries(COUNTS).flatMap(([digits, words]) => words.map((word) => [word, digits] as const)));

const fold = (text: string) => plain(text).replace(/\p{L}+/gu, (word) => DIGITS.get(word) ?? word);
const NOBODY_IN_PARTICULAR = "people|persons?|members|colleagues|employees|staff|personas|integrantes|companer[oa]s|empleados|colaboradores|personnes|membres|collegues|employes|personen|leuten?|mitarbeiter(?:n|innen)?|mitglieder(?:n)?|kolleg(?:en|innen)|pessoas|membros|colegas|funcionarios|persone|membri|colleghi|dipendenti";

/** The counted people that got a trade nobody gave them, such as "6 engineers". */
export function renamedPeople(text: string, known: string): string | null {
  const [now, before] = [fold(text), fold(known)];
  for (const role of ROLES) {
    for (const [found, count] of now.matchAll(new RegExp(`(?<!\\p{L}|\\d)(\\d+) (?:\\p{L}+ )?(?:${role})(?!\\p{L})`, "gu"))) {
      const as = (who: string) => new RegExp(`(?<!\\d)${count} (?:\\p{L}+ )?(?:${who})(?!\\p{L})`, "u").test(before);
      if (as(NOBODY_IN_PARTICULAR) && !as(role)) return found;
    }
  }
  return null;
}

/** For one line on its own: any trade that the line does not have. "New folks" are not "new engineers". */
export function addedTrade(text: string, line: string): string | null {
  const [now, before] = [fold(text), fold(line)];
  for (const role of ROLES) {
    const word = new RegExp(`(?<!\\p{L})(?:${role})(?!\\p{L})`, "u");
    if (word.test(now) && !word.test(before)) return now.match(word)![0];
  }
  return null;
}
