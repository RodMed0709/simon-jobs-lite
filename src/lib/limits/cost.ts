/** What the AI costs, in millionths of a dollar, so the counters stay whole numbers. */

import { MAX_IMPORT_OUTPUT_TOKENS } from "../ai/import";
import { MAX_CHAT_OUTPUT_TOKENS } from "../ai/chat";

/** Claude Haiku 4.5 on Bedrock, "us." profile, December 2026. Dollars per million tokens are millionths per token. */
const INPUT_PRICE = 1.1;
const OUTPUT_PRICE = 5.5;

/** Instructions, tool definition and wrappers that go with every call. */
const FIXED_INPUT_TOKENS = 6000;
/** Real text is nearer 4 bytes per token; 2 leaves room for accents, JSON and other alphabets. */
const BYTES_PER_TOKEN = 2;
/** Every call has `maxRetries: 1`, so it may be sent twice. */
const SENDS = 2;

type Usage = { inputTokens?: number; outputTokens?: number };

export const usd = (dollars: number) => Math.round(dollars * 1e6);

export const costOf = (usage: Usage[]) =>
  Math.ceil(usage.reduce((sum, { inputTokens = 0, outputTokens = 0 }) => sum + inputTokens * INPUT_PRICE + outputTokens * OUTPUT_PRICE, 0));

/** The most a request can cost, counting every retry. It is set aside before calling the model. */
export function highestCost(kind: "chat" | "import" | "translate", body: unknown): number {
  const input = Buffer.byteLength(JSON.stringify(body)) / BYTES_PER_TOKEN;
  const once = (output: number) => SENDS * ((input + FIXED_INPUT_TOKENS) * INPUT_PRICE + output * OUTPUT_PRICE);
  // The second step answers a proposal that was refused.
  if (kind === "chat") return Math.ceil(2 * once(MAX_CHAT_OUTPUT_TOKENS));
  if (kind === "import") return Math.ceil(once(MAX_IMPORT_OUTPUT_TOKENS));
  // A translation is about as long as its source, and may take three rounds.
  return Math.ceil(3 * once(input));
}
