/**
 * Small words that change what a sentence claims: how often, how much of it, and "not". A rewrite that drops
 * "every day" or "only" says something else. Each line lists ways to say one thing, in every language
 * of the page. The words that are ambiguous between two of them stay out or need a word next to them.
 */

import { plain } from "../text";
import { guessLang } from "../verify/text";

const word = (source: string) => new RegExp(`(?<!\\p{L})(?:${source})(?!\\p{L})`, "u");

/** Spanish and English first; then French, German, Portuguese and Italian. */
const FREQUENCY = [
  [
    "(?:every|each|per|a) (?:single )?(?:work)?day|daily|(?:todos los|cada|al|por) dias?|diari[oa]s?|diariamente|a diario",
    "quotidien\\p{L}*|(?:chaque|par) jour|tous les jours|taglich\\p{L}*|(?:jeden|pro|am) tag|(?:todo|cada|por) dia|todos os dias|quotidian[oaie]|quotidianamente|(?:ogni|al) giorno|tutti i giorni|giornalier\\p{L}*",
  ],
  [
    "(?:every|each|per) (?:night|evening)|nightly|(?:todas las|cada) noches?",
    "chaque (?:nuit|soir)|toutes les nuits|tous les soirs|(?:jede|pro) nacht|jeden abend|nachtlich\\p{L}*|toda noite|todas as noites|ogni (?:notte|sera)|tutte le (?:notti|sere)",
  ],
  [
    "(?:every|each|per|a) week|weekly|(?:todas las|cada|a la|por) semanas?|semanal(?:es|mente)?",
    "(?:chaque|par) semaine|toutes les semaines|hebdomadaires?|(?:jede|pro) woche|wochentlich\\p{L}*|(?:toda|por) semana|todas as semanas|semanais|(?:ogni|a|alla) settimana|tutte le settimane|settimanal\\p{L}*",
  ],
  [
    "(?:every|each|per|a) month|monthly|(?:todos los|cada|al|por) mes(?:es)?|mensual(?:es|mente)?",
    "(?:chaque|par) mois|tous les mois|mensuel\\p{L}*|(?:jeden|pro|im) monat|monatlich\\p{L}*|(?:todo|por) mes|todos os meses|mensa(?:l|is|lmente)|(?:ogni|al) mese|tutti i mesi|mensil[ei]|mensilmente",
  ],
  [
    "(?:every|each|per|a) year|yearly|annual(?:ly)?|(?:todos los|cada|al|por) anos?|anual(?:es|mente)?",
    "(?:chaque annee|par an)|tous les ans|annuel\\p{L}*|(?:jedes|pro) jahr|im jahr(?! \\d)|jahrlich\\p{L}*|(?:todo|por) ano|todos os anos|anuais|(?:ogni|all')\\s?anno|annual[ei]|annualmente",
  ],
  [
    "(?:every|each|per) shift|(?:todos los|cada|por) turnos?",
    "(?:chaque|par) (?:poste|service|equipe)|(?:jede|pro) schicht|todo turno|(?:ogni|per) turno",
  ],
  [
    "sometimes|occasional(?:ly)?|at times|from time to time|a veces|algunas veces|ocasional(?:es|mente)?|en ocasiones|de vez en cuando|eventualmente",
    "parfois|quelquefois|de temps en temps|occasionnel\\p{L}*|manchmal|gelegentlich\\p{L}*|ab und zu|hin und wieder|as vezes|algumas vezes|de vez em quando|ocasionais|a volte|talvolta|ogni tanto|occasional[ei]|occasionalmente|saltuari\\p{L}*",
  ],
].map((ways) => word(ways.join("|")));

const SCOPE = [
  [
    "only|just|solely|exclusively|solo|solamente|unicamente|exclusivamente|nada mas|nomas",
    // "Apenas" is "only" in Portuguese and "barely" in Spanish, so it needs a Portuguese word after it.
    "seulement|uniquement|exclusivement|nur|lediglich|ausschliesslich|somente|apenas(?= (?:uma?|os?|as|com|em)(?!\\p{L}))|soltanto|esclusivamente",
  ],
  [
    "(?<!(?:be|being|been|was|as|is) )parts? of|partially|partly|(?<!(?:form\\p{L}{1,4}|fui|soy|como|hacer|hago|por|a|fiz|faco|fazer|fez|faz) )parte de|parcial(?:es|mente)?|half(?: of)?|la mitad",
    "(?<!(?:fait|faire|fais|faisais) )partie (?:de|du|des)|partiellement|la moitie|teilweise|zum teil|(?<!teil )teile? (?:der|des|von)|die halfte|parciais|(?:a )?metade|(?<!(?:fiz|faco|fazer|fez|faz) )parte d[ao]s?|(?<!(?:fatto|faccio|fare|fa) )parte (?:della|dei|delle|degli)|parzial\\p{L}*",
  ],
  ["almost|nearly|casi", "presque|quasiment|beinahe|fast(?= (?:\\d|all|jed|ganz))|quase|quasi"],
  [
    "(?:about|around|roughly|some) (?=\\d)|approximately|aproximad\\p{L}+|alrededor de|un[oa]s (?=\\d)|cerca de (?=\\d)",
    "environ|a peu pres|approximativement|(?:rund|etwa|ca\\.?) (?=\\d)|ungefahr|por volta de (?=\\d)|circa (?=\\d)|all'incirca|approssimativamente",
  ],
  [
    "temporar(?:y|ily)|temporal(?:es|mente)?|part[- ]time|medio tiempo|seasonal|por temporada",
    "temporaire\\p{L}*|(?:par|en) interim|temps partiel|mi-temps|saisonn\\p{L}*|vorubergehend\\p{L}*|befristet\\p{L}*|(?:in )?teilzeit|saisonal\\p{L}*|temporari[oa]s?|temporariamente|meio periodo|temporane\\p{L}*|tempo determinato|stagional\\p{L}*",
  ],
  [
    "not|never|without|no|nunca|jamas|sin|ni|zero|cero|free of|libres? de|ningun[ao]?|don't|didn't|doesn't|wasn't",
    // "Mai" is "never" in Italian and May in three languages; "SEM" is also search marketing.
    "pas|jamais|sans|aucune?|nicht|nie|niemals|ohne|kein\\p{L}{0,2}|nao|sem(?= (?:nenhum|uma?(?!\\p{L})|erros?|qualquer|perd|atras|supervis|acident|incident|falt|falh|ajuda|experi))|nenhum\\p{L}{0,2}|non(?![ -]?profit)|(?<!\\d )mai(?! \\d)|senza|nessun\\p{L}{0,2}",
  ],
].map((ways) => word(ways.join("|")));

const ALL = [...FREQUENCY, ...SCOPE];

const NUMBERS: Record<string, string> = Object.fromEntries(
  ["one/uno", "two/dos", "three/tres", "four/cuatro", "five/cinco", "six/seis", "seven/siete", "eight/ocho", "nine/nueve", "ten/diez", "eleven/once", "twelve/doce"]
    .flatMap((pair, i) => pair.split("/").map((name) => [name, String(i + 1)]))
    // "one" and "uno" are mostly pronouns.
    .slice(2),
);

/** Without the ones that are also other words: "sei", "due", "neuf", "elf". */
const MORE_NUMBERS: Record<string, string> = {
  deux: "2", trois: "3", quatre: "4", cinq: "5", huit: "8", dix: "10", onze: "11", douze: "12",
  zwei: "2", drei: "3", vier: "4", funf: "5", sechs: "6", sieben: "7", acht: "8", neun: "9", zehn: "10", zwolf: "12",
  dois: "2", duas: "2", quatro: "4", sete: "7", oito: "8", nove: "9", dez: "10", doze: "12",
  quattro: "4", cinque: "5", sette: "7", otto: "8", dieci: "10", undici: "11", dodici: "12",
};

/** The narrow space of "12 500" goes, and so does the Portuguese "no" ("in the"), which is not a "no". */
const fold = (text: string) => {
  const base = plain(text.replace(/(?<=\d)[\u00a0\u202f](?=\d{3})/g, "")).replaceAll("’", "'").replaceAll("\u00df", "ss").replace(/\s+/g, " ");
  return guessLang(text) === "pt" ? base.replace(/(?<!\p{L})nos?(?!\p{L})/gu, "em") : base;
};
const figures = (text: string) =>
  new Set((fold(text).match(/\d+(?:[.,]\d+)*|(?<!\p{L})\p{L}+/gu) ?? []).flatMap((token) => (/^\d/.test(token) ? [token.replace(/[.,](?=\d{3}(?!\d))/g, "")] : (NUMBERS[token] ?? MORE_NUMBERS[token] ?? []))));

/** What `after` no longer says of `before`: "every day", "only", "no", or a figure. In the words of the original. */
export function lostSenses(before: string, after: string): string[] {
  const [old, now] = [fold(before), fold(after)];
  const words = ALL.filter((sense) => sense.test(old) && !sense.test(now)).map((sense) => old.match(sense)![0].trim());
  const kept = figures(after);
  return [...words, ...[...figures(before)].filter((figure) => !kept.has(figure))];
}

/** A "daily" or a "weekly" that neither the original nor the person said. */
export function addedFrequency(text: string, known: string): string | null {
  const [now, base] = [fold(text), fold(known)];
  const added = FREQUENCY.find((sense) => sense.test(now) && !sense.test(base));
  return added ? now.match(added)![0].trim() : null;
}

const CHANGES = /cambi|corrig|corrij|reempla|en vez|en lugar|ya no|en realidad|quit|borr|elimin|sac(?:a|ar)(?!\p{L})|cort|resum(?:i|el|a)|acort|change|replac|instead|no longer|actually|correct|fix|remov|delet|drop|take out|short|cut|trim/u;

const MORE_CHANGES = /(?<!\p{L})(?:modifi|remplac|supprim|enlev|raccourc|plutot|au lieu|en fait|ander[en]|statt|ersetz|entfern|losch|streich|kurz(?:e|er)|eigentlich|korrig|mude|mudar|troque|trocar|tire (?=o |a |os |as |iss|ess)|tirar|apag(?:ue|ar)|em vez|na verdade|encurt|cambia|sostitu|togli|rimuov|invece|accorci|in realta)/u;

/** The person's last words ask for something to be taken out or said differently, so a loss is not a slip. */
export const asksForChange = (said: string) => [CHANGES, MORE_CHANGES].some((changes) => changes.test(fold(said.trim().split("\n").slice(-3).join("\n"))));
