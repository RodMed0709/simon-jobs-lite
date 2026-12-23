/** Turns the operations of a proposal into the before and after that the card shows. */

import type { Operation } from "../cv/proposal";
import type { Cv } from "../cv/schema";
import { describeStructure, step, structureBlocks, type SectionName } from "./preview-structure";

export type Piece = { text: string; changed: boolean };
/** One before/after pair. `field` is a key of the dictionary's `fields`. */
export type Change = { field: string; before: Piece[]; after: Piece[]; /** The same line in another place. */ moved?: true };
/** `item` names what the changes belong to, e.g. the job; null for the header, the summary and the order. */
export type ChangeGroup = {
  kind: "add" | "update" | "remove" | "order" | "newSection" | "hide" | "show";
  section: string;
  /** What the card says instead of the usual name of `section`. */
  title?: string;
  item: string | null;
  changes: Change[];
  /** The new item, when kind is "add". */
  added?: Record<string, unknown>;
  /** What a new section comes with, and the section it goes after; null when it goes first. */
  entries?: Record<string, unknown>[];
  previous?: string | null;
};

/** Longest common subsequence, as pairs of indexes. */
export function common<T>(a: T[], b: T[]): [number, number][] {
  const table = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      table[i][j] = a[i] === b[j] ? table[i + 1][j + 1] + 1 : Math.max(table[i + 1][j], table[i][j + 1]);
    }
  }
  const pairs: [number, number][] = [];
  for (let i = 0, j = 0; i < a.length && j < b.length; ) {
    if (a[i] === b[j]) pairs.push([i++, j++]);
    else if (table[i + 1][j] >= table[i][j + 1]) i++;
    else j++;
  }
  return pairs;
}

function pieces(words: string[], kept: Set<number>): Piece[] {
  const out: Piece[] = [];
  words.forEach((word, i) => {
    const changed = !kept.has(i);
    const last = out.at(-1);
    if (last && last.changed === changed) last.text += ` ${word}`;
    else out.push({ text: word, changed });
  });
  return out;
}

export function diffWords(before: string, after: string): { before: Piece[]; after: Piece[] } {
  const a = before.split(/\s+/).filter(Boolean);
  const b = after.split(/\s+/).filter(Boolean);
  const pairs = common(a, b);
  return {
    before: pieces(a, new Set(pairs.map(([i]) => i))),
    after: pieces(b, new Set(pairs.map(([, j]) => j))),
  };
}

const plain = (text: string): Piece[] => (text ? [{ text, changed: true }] : []);

/** Unchanged lines are left out; replaced lines are paired in order. */
function diffLines(field: string, before: string[], after: string[]): Change[] {
  const pairs = [...common(before, after), [before.length, after.length] as [number, number]];
  const changes: Change[] = [];
  let i = 0;
  let j = 0;
  for (const [nextI, nextJ] of pairs) {
    const gone = before.slice(i, nextI).filter((line) => !after.includes(line));
    const added = after.slice(j, nextJ).filter((line) => !before.includes(line));
    for (const line of after.slice(j, nextJ)) if (before.includes(line)) changes.push({ field, before: [], after: [{ text: line, changed: false }], moved: true });
    for (let k = 0; k < Math.max(gone.length, added.length); k++) {
      changes.push({ field, ...diffWords(gone[k] ?? "", added[k] ?? "") });
    }
    i = nextI + 1;
    j = nextJ + 1;
  }
  return changes;
}

function diffFields(before: Record<string, unknown>, patch: Record<string, unknown>): Change[] {
  return Object.entries(patch).flatMap(([field, next]) => {
    const old = before[field];
    if (next === undefined || JSON.stringify(old) === JSON.stringify(next)) return [];
    if (Array.isArray(next)) {
      const previous = Array.isArray(old) ? (old as string[]) : [];
      if (field === "bullets") return diffLines(field, previous, next);
      return [{ field, ...diffWords(previous.join(", "), next.join(", ")) }];
    }
    return [{ field, ...diffWords(String(old ?? ""), String(next)) }];
  });
}

const targets = {
  Experience: "experience",
  Education: "education",
  Certification: "certifications",
  SkillGroup: "skills",
  Language: "languages",
} as const;
type Target = keyof typeof targets;

function nameOf(item: Record<string, unknown>): string {
  const main = item.role ?? item.degree ?? item.name ?? item.label ?? item.title;
  const place = item.company ?? item.school ?? item.issuer ?? item.subtitle;
  return [main, place].filter(Boolean).join(", ");
}

export function describe(original: Cv, operations: Operation[], sectionName: SectionName): ChangeGroup[] {
  let next = original;
  return operations.flatMap((op): ChangeGroup[] => {
    // Each step is told from where the one before left the CV: it may name a section that has just been made.
    const cv = next;
    next = step(cv, op);
    if (op.op === "setPerson") {
      return [{ kind: "update", section: "person", item: null, changes: diffFields(cv.person, op.patch) }];
    }
    if (op.op === "setSummary") {
      return [{ kind: "update", section: "summary", item: null, changes: diffFields({ summary: cv.summary }, { summary: op.value }) }];
    }
    if (op.op === "removeItem") {
      const found = (cv[op.section] as Record<string, unknown>[]).find((item) => item.id === op.id);
      const change = { field: "item", before: plain(found ? nameOf(found) : ""), after: [] };
      return [{ kind: "remove", section: op.section, item: null, changes: [change] }];
    }
    if (!("item" in op || "patch" in op) || op.op === "addEntry" || op.op === "updateEntry") {
      return describeStructure(cv, next, op, sectionName, { plain, diffFields, nameOf });
    }
    if ("item" in op) {
      const section = targets[op.op.slice("add".length) as Target];
      return [{ kind: "add", section, item: null, changes: [], added: op.item }];
    }
    const section = targets[op.op.slice("update".length) as Target];
    const found = (cv[section] as Record<string, unknown>[]).find((item) => item.id === op.id);
    return [{ kind: "update", section, item: found ? nameOf(found) : null, changes: diffFields(found ?? {}, op.patch) }];
  });
}

/** Blocks of the page a proposal would touch. A new item marks its section. */
export function touchedBlocks(cv: Cv, operations: Operation[]): string[] {
  return operations.flatMap((op) => {
    if (op.op === "setPerson") return ["person"];
    if (op.op === "setSummary") return ["summary"];
    if (op.op === "removeItem") return [`${op.section}.${op.id}`];
    if (!("item" in op || "patch" in op) || op.op === "addEntry" || op.op === "updateEntry") return structureBlocks(cv, op);
    if ("item" in op) return [targets[op.op.slice("add".length) as Target]];
    return [`${targets[op.op.slice("update".length) as Target]}.${op.id}`];
  });
}
