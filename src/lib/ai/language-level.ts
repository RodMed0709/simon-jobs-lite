/** A language level that the person never gave, in their words or in others that mean the same. */

import { fold, words } from "../verify/text";

const SAME_LEVEL = [
  /nativ|matern|muttersprach|madrelingua|mother tongue|first language|primera lengua/,
  /avanz|advanc|fluid|fluent|perfect|bilingu|courant|fliess|flies|verhandlungssicher|fortgeschritt|correntemente|\bc[12]\b/,
  /intermed|convers|\bb[12]\b|defiend|get by|mittelstufe|gute kenntnisse|se debrouill|me viro/,
  /basic|element|beginner|principiante|\bpoco\b|a little|grundkenntn|debutant|notions|nocoes|iniciante|scolastic|un peu|ein bisschen|un po\b|um pouco|\ba[12]\b/,
];

export function inventedLevel(level: string, said: string): boolean {
  const [claimed, told] = [fold(level), fold(said)];
  if (` ${words(said)} `.includes(` ${words(level)} `)) return false;
  return !SAME_LEVEL.some((group) => group.test(claimed) && group.test(told));
}
