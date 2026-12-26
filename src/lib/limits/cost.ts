/** What the AI costs, in millionths of a dollar, so the counters stay whole numbers. */

import { MAX_IMPORT_OUTPUT_TOKENS } from "../ai/import";
import { MAX_CHAT_OUTPUT_TOKENS } from "../ai/chat";
import { MAX_TRANSLATE_OUTPUT_TOKENS, TRANSLATE_ROUNDS, translationSize } from "../ai/translate";
import type { Cv } from "../cv/schema";

/** Claude Haiku 4.5 on Bedrock, "us." profile, December 2026. Dollars per million tokens are millionths per token. */
const INPUT_PRICE = 1.1;
const OUTPUT_PRICE = 5.5;
/** Instructions sent again within five minutes are read from the cache for a tenth; writing them there costs a quarter more. */
const CACHE_READ_PRICE = 0.11;
const CACHE_WRITE_PRICE = 1.375;

/** Instructions, tool definition and wrappers that go with every call. */
const FIXED_INPUT_TOKENS = 9500;
/** The same for one call of a translation. */
const FIXED_TRANSLATE_TOKENS = 1500;
/** Real text is nearer 4 bytes per token; 2 leaves room for accents, JSON and other alphabets. */
const BYTES_PER_TOKEN = 2;
/** Every call has `maxRetries: 1`, so it may be sent twice. */
const SENDS = 2;

export type Usage = { inputTokens?: number; outputTokens?: number; inputTokenDetails?: { cacheReadTokens?: number; cacheWriteTokens?: number } };

export const usd = (dollars: number) => Math.round(dollars * 1e6);

/** Null when the model did not say: an answer that was cut off is billed too, so nobody may take it as free. */
export function costOf(usage: Usage[]): number | null {
  if (usage.length === 0 || usage.some(({ inputTokens, outputTokens }) => inputTokens === undefined || outputTokens === undefined)) return null;
  return Math.ceil(
    usage.reduce((sum, { inputTokens = 0, outputTokens = 0, inputTokenDetails: { cacheReadTokens = 0, cacheWriteTokens = 0 } = {} }) => {
      const plain = Math.max(0, inputTokens - cacheReadTokens - cacheWriteTokens);
      return sum + plain * INPUT_PRICE + cacheReadTokens * CACHE_READ_PRICE + cacheWriteTokens * CACHE_WRITE_PRICE + outputTokens * OUTPUT_PRICE;
    }, 0),
  );
}

/** The most a request can cost, counting every retry. It is set aside before calling the model. */
export function highestCost(kind: "chat" | "import" | "translate", body: unknown): number {
  const input = Buffer.byteLength(JSON.stringify(body)) / BYTES_PER_TOKEN;
  const once = (output: number) => SENDS * (input * INPUT_PRICE + FIXED_INPUT_TOKENS * CACHE_WRITE_PRICE + output * OUTPUT_PRICE);
  // The second step answers a proposal that was refused.
  if (kind === "chat") return Math.ceil(2 * once(MAX_CHAT_OUTPUT_TOKENS));
  if (kind === "import") return Math.ceil(once(MAX_IMPORT_OUTPUT_TOKENS));
  // Many short texts take more calls than one long text, so it is the calls that count.
  const { calls, bytes } = translationSize((body as { cv: Cv }).cv);
  const round = (bytes / BYTES_PER_TOKEN) * INPUT_PRICE + calls * (FIXED_TRANSLATE_TOKENS * INPUT_PRICE + MAX_TRANSLATE_OUTPUT_TOKENS * OUTPUT_PRICE);
  return Math.ceil(TRANSLATE_ROUNDS * SENDS * round);
}
