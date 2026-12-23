/**
 * Small words that change what a sentence claims: how often, how much of it, and "not". A rewrite that drops
 * "every day" or "only" says something else. Each line lists ways to say one thing, in both languages.
 */

import { plain } from "../text";

const word = (source: string) => new RegExp(`(?<!\\p{L})(?:${source})(?!\\p{L})`, "u");

const FREQUENCY = [
  "(?:every|each|per|a) (?:single )?(?:work)?day|daily|(?:todos los|cada|al|por) dias?|diari[oa]s?|diariamente|a diario",
  "(?:every|each|per) (?:night|evening)|nightly|(?:todas las|cada) noches?",
  "(?:every|each|per|a) week|weekly|(?:todas las|cada|a la|por) semanas?|semanal(?:es|mente)?",
  "(?:every|each|per|a) month|monthly|(?:todos los|cada|al|por) mes(?:es)?|mensual(?:es|mente)?",
  "(?:every|each|per|a) year|yearly|annual(?:ly)?|(?:todos los|cada|al|por) anos?|anual(?:es|mente)?",
  "(?:every|each|per) shift|(?:todos los|cada|por) turnos?",
  "sometimes|occasional(?:ly)?|at times|from time to time|a veces|algunas veces|ocasional(?:es|mente)?|en ocasiones|de vez en cuando|eventualmente",
].map(word);

const SCOPE = [
  "only|just|solely|exclusively|solo|solamente|unicamente|exclusivamente|nada mas|nomas",
  "(?<!(?:be|being|been|was|as|is) )parts? of|partially|partly|(?<!(?:form\\p{L}{1,4}|fui|soy|como|hacer|hago|por|a) )parte de|parcial(?:es|mente)?|half(?: of)?|la mitad",
  "almost|nearly|casi",
  "(?:about|around|roughly|some) (?=\\d)|approximately|aproximad\\p{L}+|alrededor de|un[oa]s (?=\\d)|cerca de (?=\\d)",
  "temporar(?:y|ily)|temporal(?:es|mente)?|part[- ]time|medio tiempo|seasonal|por temporada",
  "not|never|without|no|nunca|jamas|sin|ni|zero|cero|free of|libres? de|ningun[ao]?|don't|didn't|doesn't|wasn't",
].map(word);

const ALL = [...FREQUENCY, ...SCOPE];

const NUMBERS: Record<string, string> = Object.fromEntries(
  ["one/uno", "two/dos", "three/tres", "four/cuatro", "five/cinco", "six/seis", "seven/siete", "eight/ocho", "nine/nueve", "ten/diez", "eleven/once", "twelve/doce"]
    .flatMap((pair, i) => pair.split("/").map((name) => [name, String(i + 1)]))
    // "one" and "uno" are mostly pronouns.
    .slice(2),
);

const fold = (text: string) => plain(text).replaceAll("’", "'").replace(/\s+/g, " ");
const figures = (text: string) =>
  new Set((fold(text).match(/\d+(?:[.,]\d+)*|(?<!\p{L})\p{L}+/gu) ?? []).flatMap((token) => (/^\d/.test(token) ? [token.replace(/[.,](?=\d{3}(?!\d))/g, "")] : (NUMBERS[token] ?? []))));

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

/** The person's last words ask for something to be taken out or said differently, so a loss is not a slip. */
export const asksForChange = (said: string) => CHANGES.test(fold(said.trim().split("\n").slice(-3).join("\n")));
