/** Validates the body of /api/chat. It comes from a browser, so nothing in it is trusted. */

import type { UIMessage } from "ai";
import { z } from "zod";
import { askSchema, cardSchemas, type CardTool } from "../advice/schema";
import { proposalSchema, type Proposal } from "../cv/proposal";
import { cvSchema, langSchema, type Cv, type Lang } from "../cv/schema";
import { RequestError } from "./http";

export const MAX_MESSAGES = 40;
const MAX_MESSAGE_CHARS = 12_000;
const MAX_HISTORY_CHARS = 60_000;
const MAX_CV_CHARS = 60_000;

const textPart = z.object({ type: z.literal("text"), text: z.string().max(MAX_MESSAGE_CHARS) });
const proposalPart = z.object({
  type: z.literal("tool-proposeChanges"),
  toolCallId: z.string().regex(/^[\w-]{1,100}$/),
  state: z.enum(["input-streaming", "input-available", "output-available", "output-error"]),
  input: z.unknown().optional(),
  output: z.unknown().optional(),
});

const askPart = z.object({ type: z.literal("data-ask"), data: askSchema });
const cardPart = z.object({
  type: z.enum(["tool-matchJob", "tool-suggestImprovements", "tool-showPaths"]),
  toolCallId: proposalPart.shape.toolCallId,
  output: z.unknown().optional(),
});

// z.object drops every field not named here, such as provider metadata sent by the client.
const messageSchema = z.discriminatedUnion("role", [
  z.object({ id: z.string().max(100), role: z.literal("user"), parts: z.array(z.discriminatedUnion("type", [textPart, askPart])).min(1).max(10) }),
  z.object({
    id: z.string().max(100),
    role: z.literal("assistant"),
    parts: z
      .array(z.discriminatedUnion("type", [textPart, z.object({ type: z.literal("step-start") }), proposalPart, cardPart]))
      .max(60),
  }),
]);
type ChatMessage = z.infer<typeof messageSchema>;

const bodySchema = z.object({ messages: z.array(z.unknown()).min(1), cv: z.unknown(), lang: langSchema });
const outcomeSchema = z.object({ decision: z.enum(["accepted", "rejected", "undone"]) });

export type ChatInput = { messages: UIMessage[]; cv: Cv; lang: Lang };

/** Null when the call never became a usable proposal (cut off or malformed). */
function cleanProposal(part: z.infer<typeof proposalPart>) {
  const input = proposalSchema.safeParse(part.input);
  if (!input.success || part.state === "input-streaming" || part.state === "output-error") return null;
  let output: { decision: "accepted" | "rejected" | "undone" | "pending" } = { decision: "pending" };
  if (part.state === "output-available") {
    const outcome = outcomeSchema.safeParse(part.output);
    if (!outcome.success) throw new RequestError("bad_request");
    output = outcome.data;
  }
  return {
    type: "tool-proposeChanges" as const,
    toolCallId: part.toolCallId,
    state: "output-available" as const,
    input: input.data as Proposal,
    output,
  };
}

/** A card as it was shown. The model reads what the code left on it, not what it first wrote. */
function cleanCard(part: z.infer<typeof cardPart>): UIMessage["parts"] {
  const card = cardSchemas[part.type.slice("tool-".length) as CardTool].safeParse(part.output);
  return card.success ? [{ type: part.type, toolCallId: part.toolCallId, state: "output-available", input: card.data, output: card.data }] : [];
}

function cleanMessage(message: ChatMessage): UIMessage | null {
  const parts = message.parts.flatMap((part): UIMessage["parts"] => {
    if (part.type === "text") return part.text.trim() ? [part] : [];
    if (part.type === "step-start" || part.type === "data-ask") return [part];
    if (part.type !== "tool-proposeChanges") return cleanCard(part);
    const proposal = cleanProposal(part);
    return proposal ? [proposal] : [];
  });
  return parts.some((part) => part.type !== "step-start") ? { id: message.id, role: message.role, parts } : null;
}

export function parseChatRequest(body: unknown): ChatInput {
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) throw new RequestError("bad_request");
  const { lang } = parsed.data;
  if (parsed.data.messages.length > MAX_MESSAGES) throw new RequestError("too_large");

  const cv = cvSchema.safeParse(parsed.data.cv);
  const history = z.array(messageSchema).safeParse(parsed.data.messages);
  if (!cv.success || !history.success) throw new RequestError("bad_request");
  if (JSON.stringify(cv.data).length > MAX_CV_CHARS) throw new RequestError("too_large");

  // It is the model's turn only after the person wrote something or decided on a proposal, or when a match card waits for its proposal.
  const last = history.data.at(-1)!;
  if (last.role === "assistant") {
    const end = last.parts.at(-1);
    const isDecided = end?.type === "tool-proposeChanges" && end.state === "output-available";
    if (!isDecided && end?.type !== "tool-matchJob") throw new RequestError("bad_request");
  }

  const messages = history.data.map(cleanMessage).filter((message) => message !== null);
  if (messages.at(-1)?.id !== last.id) throw new RequestError("bad_request");
  if (JSON.stringify(messages).length > MAX_HISTORY_CHARS) throw new RequestError("too_large");
  return { messages, cv: cv.data, lang };
}
