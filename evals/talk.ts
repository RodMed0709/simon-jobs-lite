/** A talk with the real chat route, run the way the browser runs it but without a browser. */

import { DefaultChatTransport, readUIMessageStream } from "ai";
import { POST } from "../src/app/api/chat/route";
import { applyOperations } from "../src/lib/cv/operations";
import { outsideGap } from "../src/lib/ai/advice";
import { saidBy } from "../src/lib/ai/chat";
import { proposalGap } from "../src/lib/ai/proposal-rules";
import { proposalSchema, type Proposal } from "../src/lib/cv/proposal";
import type { Cv, Lang } from "../src/lib/cv/schema";
import { costOf } from "../src/lib/limits/cost";
import { isPending, isShown, messageText, outgoing, settle, shouldContinue, type ChatMessage, type ChatPart } from "../src/lib/state/chat";

/** Dollars spent by this process, read from the same log line production writes. */
export const spent = { usd: 0, calls: 0, input: 0, output: 0 };
const info = console.info;
console.info = (...args: unknown[]) => {
  const line = String(args[0]);
  if (!line.startsWith('{"event":"usage"')) return info(...args);
  const { input, output, cached, stored } = JSON.parse(line);
  spent.usd += (costOf([{ inputTokens: input, outputTokens: output, inputTokenDetails: { cacheReadTokens: cached, cacheWriteTokens: stored } }]) ?? 0) / 1e6;
  spent.calls++;
  spent.input = Math.max(spent.input, input);
  spent.output = Math.max(spent.output, output);
};

/** A new AWS account may only send 50 requests a minute, shared with whoever else is testing, and a refused one would look like a wrong answer. */
const MS_BETWEEN_TURNS = 2400;
let nextTurn = 0;
async function myTurn(): Promise<void> {
  const start = Math.max(Date.now(), nextTurn);
  nextTurn = start + MS_BETWEEN_TURNS;
  await new Promise((go) => setTimeout(go, start - Date.now()));
}

const ORIGIN = "http://localhost:3101";

export class Talk {
  messages: ChatMessage[] = [];

  constructor(public cv: Cv, readonly lang: Lang) {}

  private transport = new DefaultChatTransport<ChatMessage>({
    api: `${ORIGIN}/api/chat`,
    prepareSendMessagesRequest: ({ messages }) => ({ body: { messages: outgoing(messages), cv: this.cv, lang: this.lang } }),
    fetch: (url, init) =>
      POST(new Request(url as string, { ...init, headers: { ...Object.fromEntries(new Headers(init?.headers)), origin: ORIGIN, host: "localhost:3101" } })),
  });

  /** One turn of the pencil, with the requests that follow by themselves. */
  private async answer(): Promise<ChatMessage> {
    do {
      const last = this.messages.at(-1)!;
      const continued = last.role === "assistant" ? structuredClone(last) : undefined;
      const message = await this.request(continued);
      this.messages = [...(continued ? this.messages.slice(0, -1) : this.messages), message];
    } while (shouldContinue({ messages: this.messages }));
    return this.messages.at(-1)!;
  }

  /** Tries again when Bedrock is busy, which says nothing about the answers. */
  private async request(continued: ChatMessage | undefined): Promise<ChatMessage> {
    for (let attempt = 1; attempt <= 4; attempt++) {
      await myTurn();
      const stream = await this.transport.sendMessages({ trigger: "submit-message", chatId: "eval", messageId: undefined, messages: this.messages, abortSignal: undefined });
      let message = structuredClone(continued);
      let failed = false;
      for await (const next of readUIMessageStream<ChatMessage>({ message, stream, onError: () => (failed = true) })) message = next;
      if (message && !failed) return message;
      nextTurn = Math.max(nextTurn, Date.now() + 15_000);
    }
    throw new Error("No answer");
  }

  say(text: string, extra: ChatPart[] = []) {
    this.messages = [...this.messages, { id: `u${this.messages.length}`, role: "user", parts: [{ type: "text", text }, ...extra] }];
    return this.answer();
  }

  /** Accepts or rejects the open proposal and lets the pencil go on. */
  decide(decision: "accepted" | "rejected") {
    const part = this.messages.at(-1)!.parts.find(isPending);
    if (!part) throw new Error("Nothing to decide");
    if (decision === "accepted") this.cv = applyOperations(this.cv, part.input.operations);
    this.messages = settle(this.messages, part.toolCallId, decision);
    return this.answer();
  }
}

export const proposalIn = (message: ChatMessage): Proposal | null => message.parts.find(isPending)?.input ?? null;

/** What was said after the last decision. */
export function lastWords(message: ChatMessage): string {
  const cut = message.parts.findLastIndex((part) => part.type === "step-start");
  return messageText({ ...message, parts: message.parts.slice(cut + 1) });
}

/** Every proposal the server refused, with the reason it gave the model. */
export function refusals(talk: Talk): string[] {
  const last = talk.messages.at(-1)!;
  const said = saidBy(talk.messages);
  return last.parts.flatMap((part, i) => {
    if (part.type !== "tool-proposeChanges" || part.state !== "output-error") return [];
    const parsed = proposalSchema.safeParse(part.input);
    if (!parsed.success) return ["not in the right format"];
    const before = last.parts.slice(0, i).findLastIndex(isShown);
    const talked = before < 0 ? talk.messages.slice(0, -1) : [...talk.messages.slice(0, -1), { ...last, parts: last.parts.slice(0, before + 1) }];
    return [proposalGap(parsed.data, talk.cv, said) ?? outsideGap(parsed.data, talk.cv, said, talked) ?? "unknown"];
  });
}
