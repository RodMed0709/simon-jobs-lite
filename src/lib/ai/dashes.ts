/**
 * The pencil is told not to write long dashes and forgets. Here they go, in what it says and proposes. What the person
 * wrote stays as it is, and so do the dates and figures of a range: "2019 – 2021", "März 2021 – heute".
 */

import type { TextStreamPart, ToolSet } from "ai";
import { langs } from "../lang";
import { months } from "../months";
import { plain } from "../text";

const DASH = /[ \t\u00a0\u202f]*[\u2013\u2014][ \t\u00a0\u202f]*/gu;
const NOW = "present|today|now|actual|actualidad|hoy|aujourd|heute|atual|hoje|oggi|attuale";
const MONTHS = langs.flatMap((lang) => [...months[lang].long, ...months[lang].short]).map((name) => plain(name).replace(".", "")).join("|");
const RANGE_START = new RegExp(`(?:\\d\\)?|(?<!\\p{L})(?:${MONTHS})\\.?)$`, "u");
const RANGE_END = new RegExp(`^(?:\\d|(?:${NOW}|${MONTHS})(?!\\p{L}))`, "u");

/** Names, titles and labels take a hyphen, sentences a comma. */
const NAMES = new Set(["role", "company", "title", "subtitle", "headline", "degree", "school", "name", "issuer", "label", "items", "location", "place", "start", "end", "date", "links"]);

/** `known` is what the person wrote: the CV, their messages, a job ad. */
export function withoutDashes(text: string, known: string, mark: "," | "-" = ","): string {
  if (!/[\u2013\u2014]/.test(text)) return text;
  return text.replace(DASH, (dash, at: number) => {
    const [before, after] = [text.slice(0, at), text.slice(at + dash.length)];
    if (RANGE_START.test(plain(before)) && RANGE_END.test(plain(after))) return dash;
    const theirs = `${before.match(/[\p{L}\p{N}]+$/u)?.[0] ?? ""}${dash}${after.match(/^[\p{L}\p{N}]+/u)?.[0] ?? ""}`;
    if (theirs !== dash && known.includes(theirs)) return dash;
    if (!before || before.endsWith("\n")) return after ? "- " : "";
    if (!after || /^[\n.,;:!?)]/.test(after) || /[,;:(]$/.test(before)) return /[,;:]$/.test(before) && after ? " " : "";
    if (mark === "-" || dash === "\u2013") return dash.length > 1 ? " - " : "-";
    return /[.!?\u2026]$/.test(before) ? " " : ", ";
  });
}

/** Every text inside a proposal or a card. */
export function cleanDeep<T>(value: T, known: string, key = ""): T {
  if (typeof value === "string") return (key === "quote" || key === "id" ? value : withoutDashes(value, known, NAMES.has(key) ? "-" : ",")) as T;
  if (Array.isArray(value)) return value.map((item) => cleanDeep(item, known, key)) as T;
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([name, inner]) => [name, cleanDeep(inner, known, name)])) as T;
  return value;
}

/** Proposals and cards on their way to the page. Sentences go through `editText`. */
export function cleanCalls<TOOLS extends ToolSet>(known: string) {
  return () =>
    new TransformStream<TextStreamPart<TOOLS>, TextStreamPart<TOOLS>>({
      transform(part, controller) {
        if (part.type === "tool-call" && !part.invalid) controller.enqueue({ ...part, input: cleanDeep(part.input, known) });
        else if (part.type === "tool-result") controller.enqueue({ ...part, output: cleanDeep(part.output, known) });
        else controller.enqueue(part);
      },
    });
}
