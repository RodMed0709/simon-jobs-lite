/** Why the code turned down what the AI wrote first, in things a person can check. */

import type { Sources } from "../cv/contracts";
import type { Operation } from "../cv/proposal";
import { proposalSchema } from "../cv/proposal";
import type { Cv } from "../cv/schema";
import { inflatedBullet } from "../ai/wording";
import { strings } from "../text";
import { isProposal, type ChatMessage } from "./chat";
import { review } from "./review";

export type Stopped = { kind: "unsupported" | "lost" | "claim"; value: string; /** The line the AI wrote. */ line: string };

/** The proposal the server refused right before this one in the same answer. */
function refusedBefore(message: ChatMessage, toolCallId: string): Operation[] {
  const at = message.parts.findIndex((part) => isProposal(part) && part.toolCallId === toolCallId);
  const before = message.parts.slice(0, at).findLast(isProposal);
  if (before?.state !== "output-error") return [];
  const parsed = proposalSchema.safeParse(before.input);
  return parsed.success ? parsed.data.operations : [];
}

/** A verb with more authority than what the person told: "led" for "helped". */
function claim(cv: Cv, said: string, operation: Operation): string | null {
  if (operation.op === "addExperience") return inflatedBullet([operation.item.role], operation.item.bullets, said);
  if (operation.op !== "updateExperience" || !operation.patch.bullets) return null;
  return inflatedBullet(cv.experience.find(({ id }) => id === operation.id)?.bullets ?? [], operation.patch.bullets, said);
}

/** The first reason worth telling. Null when the refusal was about format, which says nothing to a person. */
export function whyStopped(message: ChatMessage, toolCallId: string, cv: Cv, sources: Sources): Stopped | null {
  const operations = refusedBefore(message, toolCallId);
  if (operations.length === 0) return null;
  const lineWith = (value: string) => strings(operations).find((text) => text.includes(value)) ?? "";
  const { unsupported, lost } = review(cv, sources, operations);
  if (unsupported[0]) return { kind: "unsupported", value: unsupported[0].value, line: lineWith(unsupported[0].value) };
  const verb = operations.map((operation) => claim(cv, sources.said.join("\n"), operation)).find(Boolean);
  if (verb) return { kind: "claim", value: verb, line: lineWith(verb) };
  return lost[0] ? { kind: "lost", value: lost[0], line: "" } : null;
}
