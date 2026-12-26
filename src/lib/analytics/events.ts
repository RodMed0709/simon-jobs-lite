/** Everything that can be measured. A new event or value has to be added here, and none can hold free text. */

const FORMATS = ["pdf", "docx"] as const;

const events = {
  /** A CV was opened: from a file, blank, or the sample. */
  cv_start: { start: ["file", "scratch", "sample"] },
  proposal_accept: {},
  /** The person asked to adapt the CV to a job ad. */
  job_match: {},
  /** They chose a format. The file may still not be made. */
  download_click: { format: FORMATS },
  signup_open: {},
  signup_done: {},
  /** The file was handed over. */
  download_done: { format: FORMATS },
  download_limit: {},
  simonjobs_click: { place: ["home", "limit", "after_download"] },
} as const satisfies Record<string, Record<string, readonly string[]>>;

type Events = typeof events;
export type EventName = keyof Events;
export type EventParams<E extends EventName> = { [K in keyof Events[E]]: Events[E][K] extends readonly (infer V)[] ? V : never };
/** The second argument of `track`: left out when the event has no values. */
export type EventRest<E extends EventName> = keyof Events[E] extends never ? [] : [params: EventParams<E>];

/** The same list while running: types do not stop a value that came from somewhere else. */
export function isEvent(name: string, params: unknown): boolean {
  if (!Object.hasOwn(events, name) || typeof params !== "object" || params === null) return false;
  const allowed: Record<string, readonly string[]> = events[name as EventName];
  const given = Object.entries(params);
  return given.length === Object.keys(allowed).length && given.every(([key, value]) => Object.hasOwn(allowed, key) && allowed[key].includes(value));
}
