/** A language level that the person never gave, in their words or in others that mean the same. */

import { fold, words } from "../verify/text";

const SAME_LEVEL = [
  /nativ|matern|mother tongue|first language|primera lengua/,
  /avanz|advanc|fluid|fluent|perfect|bilingu|\bc[12]\b/,
  /intermed|convers|\bb[12]\b|defiend|get by/,
  /basic|element|beginner|principiante|\bpoco\b|a little|\ba[12]\b/,
];

export function inventedLevel(level: string, said: string): boolean {
  const [claimed, told] = [fold(level), fold(said)];
  if (` ${words(said)} `.includes(` ${words(level)} `)) return false;
  return !SAME_LEVEL.some((group) => group.test(claimed) && group.test(told));
}
