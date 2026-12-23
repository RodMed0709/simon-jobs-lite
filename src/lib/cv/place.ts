/** Where a new job or diploma goes: newest first, whatever order the person tells them in. */

import { mentionsMonth } from "../verify/dates";

type Dated = { start: string; end: string };

const NOW = /^(?:actual\p{L}*|(?:al |hasta el )?presente|(?:hasta )?(?:la fecha|hoy|ahora)|a la fecha|en curso|(?:to |until |till )?(?:the )?present|currently|current|(?:until |till )?now|today|to date|ongoing|in progress|(?:jusqu'?[aà] )?(?:aujourd['’]hui|[aà] ce jour|pr[eé]sent|maintenant)|en cours|(?:bis )?(?:heute|jetzt)|aktuell|derzeit|laufend|atual(?:mente)?|(?:at[eé] )?(?:o momento|hoje|agora|o presente)|em andamento|(?:ad |fino ad )?oggi|attual(?:e|mente)|in corso)\.?$/iu;
/** "2+ years", "más de 2 años": how long it has been going on, not when it ended. */
const STILL_COUNTING = /^(?:(?:m[aá]s de|over|more than|plus de|mehr als|[uü]ber|mais de|pi[uù] di|oltre)\s+\d+(?:[.,]\d+)?|\d+(?:[.,]\d+)?\s*\+)\s*(?:a[nñ]os?|years?|yrs?|ans?|ann[eé]es?|jahre?n?|ann[io]|m[eê]s(?:es)?|months?|mois|monate?n?|mes[ie])(?!\p{L})/iu;

export const isCurrent = ({ start, end }: Dated) => NOW.test(end.trim()) || STILL_COUNTING.test(end.trim()) || (!end.trim() && start.trim() !== "");

/** Months since year 0, or null when the text has no year. */
function monthOf(date: string): number | null {
  const year = date.match(/(?<!\d)(?:19|20)\d{2}(?!\d)/)?.[0];
  return year ? Number(year) * 12 + (mentionsMonth(date)[0] ?? 0) : null;
}

function sortKey(item: Dated): [end: number, start: number] | null {
  const start = monthOf(item.start);
  const end = isCurrent(item) ? Infinity : monthOf(item.end);
  return end === null ? null : [end, start ?? 0];
}

/** Before the first item that is older, or null when the new one has no dates to go by. */
export function placeByDate(list: Dated[], item: Dated): number | null {
  const key = sortKey(item);
  if (!key) return null;
  const older = list.findIndex((other) => {
    const otherKey = sortKey(other);
    return otherKey !== null && (otherKey[0] < key[0] || (otherKey[0] === key[0] && otherKey[1] <= key[1]));
  });
  if (older !== -1) return older;
  return list.some((other) => sortKey(other)) ? list.length : null;
}
