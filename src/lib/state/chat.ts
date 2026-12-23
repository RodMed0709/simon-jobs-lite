/** Pure functions over the messages of the talk: what is pending, what is shown, what is sent and what failed. */

import type { UIMessage } from "ai";
import { cardSchemas, cardTools, type Ask, type Improvements, type Match, type Paths } from "../advice/schema";
import type { ApiError } from "../cv/contracts";
import type { Lang } from "../cv/schema";
import type { Doc } from "./doc";
import { proposalSchema, type Proposal, type ProposalOutcome } from "../cv/proposal";

export type ChatMessage = UIMessage<
  /**
   * `about`: the first text part names the block the person asked about.
   * `replaces`: the open proposal this message asks to write another way.
   */
  { quick?: boolean; about?: boolean; replaces?: string },
  { ask: Ask },
  {
    proposeChanges: { input: Proposal; output: ProposalOutcome };
    matchJob: { input: Match; output: Match };
    suggestImprovements: { input: Improvements; output: Improvements };
    showPaths: { input: Paths; output: Paths };
  }
>;
export type ChatPart = ChatMessage["parts"][number];
export type ProposalPart = Extract<ChatPart, { type: "tool-proposeChanges" }>;

export type CardPart = Extract<ChatPart, { type: "tool-matchJob" | "tool-suggestImprovements" | "tool-showPaths" }>;

/** Tool calls written by us for the sample CV. They never trigger a request. */
export const SAMPLE_CALL = "sample-";

export type ChatFailure = ApiError | "network" | "blocked" | "interrupted";
const apiErrors: ApiError[] = ["needs_account", "limit_ip", "limit_global", "too_large", "bad_request", "model_error"];

export function isProposal(part: ChatPart): part is ProposalPart {
  return part.type === "tool-proposeChanges";
}

export function isPending(part: ChatPart): part is ProposalPart & { state: "input-available" } {
  return isProposal(part) && part.state === "input-available" && proposalSchema.safeParse(part.input).success;
}

export function isCard(part: ChatPart): part is CardPart {
  return cardTools.some((name) => part.type === `tool-${name}`);
}

/** A card with everything it needs to be drawn. What was saved in the browser may be old or damaged. */
export function isShown(part: ChatPart): part is CardPart & { state: "output-available" } {
  if (!isCard(part) || part.state !== "output-available") return false;
  return cardTools.some((name) => part.type === `tool-${name}` && cardSchemas[name].safeParse(part.output).success);
}

export function pendingProposals(messages: ChatMessage[]): (ProposalPart & { state: "input-available" })[] {
  return messages.flatMap((m) => (m.role === "assistant" ? m.parts.filter(isPending) : []));
}

/** Parts after the last step marker. */
function lastStep(message: ChatMessage): ChatPart[] {
  const cut = message.parts.findLastIndex((part) => part.type === "step-start");
  return message.parts.slice(cut + 1);
}

/**
 * What the person sees of an answer. When a call was refused and tried again, the text before it and the
 * apology after it say nothing useful: only the good proposal stays, or the closing words if there was none.
 */
export function visibleParts(message: ChatMessage, streaming = false): ChatPart[] {
  const { parts } = message;
  const failed = parts.findLastIndex((part) => isProposal(part) && part.state === "output-error");
  if (failed === -1) return parts;
  const settled = parts.slice(0, failed).findLastIndex((part) => isProposal(part) && part.state !== "output-error");
  const next = parts.findIndex((part, i) => i > failed && isProposal(part));
  const from = next !== -1 ? next : streaming ? parts.length : failed + 1;
  // A card shown before the refused proposal is still good.
  return [...parts.slice(0, settled + 1), ...parts.slice(settled + 1, from).filter(isShown), ...parts.slice(from)];
}

/** Writes a decision on an open proposal, wherever it is in the talk. */
export function settle(messages: ChatMessage[], toolCallId: string, decision: ProposalOutcome["decision"]): ChatMessage[] {
  return messages.map((message) =>
    message.parts.some((part) => isPending(part) && part.toolCallId === toolCallId)
      ? {
          ...message,
          parts: message.parts.map((part): ChatPart =>
            isPending(part) && part.toolCallId === toolCallId
              ? { type: part.type, toolCallId, state: "output-available", input: part.input, output: { decision } }
              : part,
          ),
        }
      : message,
  );
}

/**
 * Closes the proposals that a newer one replaced. "Try another" only names the one it wants to replace: if the
 * answer is a question, or fails, that one is still open.
 */
export function closeReplaced(messages: ChatMessage[]): ChatMessage[] {
  return messages.reduce((talk, message, i) => {
    const old = message.metadata?.replaces;
    const answered = old && messages.slice(i + 1).some((later) => later.role === "assistant" && later.parts.some(isPending));
    const open = answered && pendingProposals(talk).some((part) => part.toolCallId === old);
    return open ? settle(talk, old, "rejected") : talk;
  }, messages);
}

/** The newest open proposal that the talk has already left behind. */
export function leftOpen(messages: ChatMessage[]): string | null {
  return pendingProposals(messages.slice(-1)).length > 0 ? null : (pendingProposals(messages).at(-1)?.toolCallId ?? null);
}

/** Every proposal in the answer was turned down by the server and nothing was said about it. */
export function isEmptyAnswer(message: ChatMessage): boolean {
  const isGood = (part: ChatPart) => isPending(part) || (isProposal(part) && part.state === "output-available");
  if (messageText(message) || message.parts.some(isGood)) return false;
  return !message.parts.some(isShown) || message.parts.some((part) => isProposal(part) && part.state === "output-error");
}

/**
 * Hand the turn back once every proposal is decided. Failed calls are left out:
 * resending because of them could loop and burn the person's allowance.
 */
export function shouldContinue({ messages }: { messages: ChatMessage[] }): boolean {
  const last = messages.at(-1);
  if (last?.role !== "assistant") return false;
  // The match card comes first and its proposal right after, in a request of its own with its own limits.
  const end = last.parts.at(-1);
  if (end?.type === "tool-matchJob" && isShown(end)) return true;
  const calls = lastStep(last).filter(isProposal).filter((call) => call.state !== "output-error");
  return (
    calls.length > 0 &&
    calls.every((call) => call.state === "output-available" && !call.toolCallId.startsWith(SAMPLE_CALL))
  );
}

/** Removes half-written calls and empty messages left by a cut connection. Open proposals stay: they can still be answered. */
export function dropBroken(messages: ChatMessage[]): ChatMessage[] {
  return messages
    .map((message) => {
      const parts = message.parts.filter((part) => {
        if (isCard(part)) return isShown(part);
        if (!isProposal(part)) return true;
        if (part.state === "input-streaming") return false;
        return part.state !== "input-available" || isPending(part);
      });
      return parts.length === message.parts.length ? message : { ...message, parts };
    })
    .filter((message) => message.parts.some((part) => part.type !== "step-start"));
}

/** Rewinds to the last point worth resuming: the person's message, their last decision or a match card. */
export function rewind(messages: ChatMessage[]): ChatMessage[] {
  const last = messages.at(-1);
  if (last?.role !== "assistant") return messages;
  const decided = last.parts.findLastIndex((part) => (isProposal(part) && part.state === "output-available") || part.type === "tool-matchJob");
  if (decided === -1) return messages.slice(0, -1);
  return [...messages.slice(0, -1), { ...last, parts: last.parts.slice(0, decided + 1) }];
}

// Below what /api/chat accepts, with room for what it counts differently.
const MAX_MESSAGES = 30;
const MAX_PARTS = 45;
const MAX_CHARS = 45_000;

/** What travels to the server: the end of the talk, ready for the assistant's turn. */
export function outgoing(messages: ChatMessage[], undone: string[] = []): ChatMessage[] {
  const told = (part: ChatPart): ChatPart =>
    isProposal(part) && part.state === "output-available" && part.output.decision === "accepted" && undone.includes(part.toolCallId)
      ? { ...part, output: { decision: "undone" } }
      : part;
  const clean = rewind(dropBroken(messages)).map((message) => ({ ...message, parts: message.parts.slice(-MAX_PARTS).map(told) }));
  let size = 0;
  let start = clean.length;
  while (start > 0 && clean.length - start < MAX_MESSAGES) {
    size += JSON.stringify(clean[start - 1].parts).length;
    // The last message always goes, whatever its size.
    if (size > MAX_CHARS && start < clean.length) break;
    start--;
  }
  return clean.slice(start);
}

/** Everything /api/chat gets. */
export function chatBody(messages: ChatMessage[], doc: Pick<Doc, "cv" | "undone"> | null, lang: Lang) {
  return { messages: outgoing(messages, doc?.undone), cv: doc?.cv, lang };
}

export function messageText(message: ChatMessage): string {
  return visibleParts(message).map((part) => (part.type === "text" ? part.text : "")).filter(Boolean).join("\n").trim();
}

export const BLOCKED = "blocked";

/** The firewall in front of the site answers 403 with a page of its own when a text looks like an attack, such as a script tag. */
export async function throwIfBlocked(response: Response): Promise<Response> {
  if (response.status === 403 && !(await response.clone().text()).includes('"error"')) throw new Error(BLOCKED);
  return response;
}

/** Works for fetch failures, JSON error bodies and errors sent in the middle of a stream. */
export function failureOf(error: unknown): ChatFailure {
  const text = error instanceof Error ? error.message : String(error);
  if (text === BLOCKED) return "blocked";
  const code = apiErrors.find((known) => text.includes(known));
  if (code) return code;
  if (error instanceof TypeError || /network|failed to fetch|load failed|input stream/i.test(text)) return "network";
  return "model_error";
}

export function isLimit(failure: string): boolean {
  return failure === "limit_ip" || failure === "limit_global";
}
