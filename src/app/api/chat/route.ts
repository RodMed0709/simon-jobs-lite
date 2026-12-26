import { createUIMessageStreamResponse, isStepCount, streamText, toUIMessageStream } from "ai";
import { repairCard, toolFor } from "../../../lib/ai/advice";
import { editsFor, editText } from "../../../lib/ai/after-decision";
import { repairAsked } from "../../../lib/ai/advice-repair";
import { chatModelMessages, chatTools, isAfterAccept, MAX_CHAT_OUTPUT_TOKENS, saidBy, writtenBy } from "../../../lib/ai/chat";
import { parseChatRequest } from "../../../lib/ai/chat-request";
import {
  errorResponse,
  isAllowedOrigin,
  logModelError,
  logUsage,
  MODEL_TIMEOUT_MS,
  readJson,
  RequestError,
} from "../../../lib/ai/http";
import { cleanCalls } from "../../../lib/ai/dashes";
import { getModel } from "../../../lib/ai/model";
import { chatInstructions } from "../../../lib/ai/prompts";
import { repairProposal } from "../../../lib/ai/proposal-repair";
import { checkLimit } from "../../../lib/limits";
import { looksLikeSample, whoAsks } from "../../../lib/users/access";

export const maxDuration = 60;

export async function POST(request: Request) {
  if (!isAllowedOrigin(request)) return errorResponse("bad_request", 403);
  try {
    const input = parseChatRequest(await readJson(request));
    const messages = await chatModelMessages(input);
    const tools = chatTools(input);
    const model = getModel();
    const written = writtenBy(input);

    const access = await whoAsks(request, input.cv);
    if (!access.ok) return errorResponse(access.error, access.status);
    const limit = await checkLimit(request, "chat", input, { payer: access.payer, sample: looksLikeSample(input.cv) });
    if (!limit.ok) return errorResponse(limit.error, limit.status);

    const result = streamText({
      model,
      // The same for everyone who shares a language, so Bedrock keeps it, tools included, for five minutes.
      instructions: {
        role: "system",
        content: chatInstructions(input.lang, input.cv.lang),
        providerOptions: { bedrock: { cachePoint: { type: "default" } } },
      },
      messages,
      tools,
      toolChoice: toolFor(input.messages),
      // A valid proposal or a card ends the turn. The second step only happens after a call that was refused.
      stopWhen: [isStepCount(2), ({ steps }) => (steps.at(-1)?.toolResults.length ?? 0) > 0],
      experimental_transform: [editText<typeof tools>(editsFor(input.cv, input.lang, isAfterAccept(input.messages), written)), cleanCalls<typeof tools>(written)],
      repairToolCall: async ({ toolCall }) => {
        const card = repairCard(toolCall.toolName, toolCall.input);
        if (card) return { ...toolCall, input: card };
        if (toolCall.toolName !== "proposeChanges") return null;
        const said = saidBy(input.messages);
        const mended = repairProposal(toolCall.input, input.cv, said);
        const repaired = repairAsked(mended ?? toolCall.input, input, said) ?? mended;
        return repaired ? { ...toolCall, input: repaired } : null;
      },
      temperature: 0.4,
      maxOutputTokens: MAX_CHAT_OUTPUT_TOKENS,
      maxRetries: 1,
      abortSignal: AbortSignal.any([request.signal, AbortSignal.timeout(MODEL_TIMEOUT_MS)]),
      onError: ({ error }) => logModelError("chat", error),
      onEnd: async ({ steps }) => {
        for (const step of steps) logUsage("chat", step.usage);
        await limit.settle(steps.map((step) => step.usage));
      },
    });
    return createUIMessageStreamResponse({
      stream: toUIMessageStream({ stream: result.stream, tools, onError: () => "model_error" }),
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    if (error instanceof RequestError) return errorResponse(error.code);
    logModelError("chat", error);
    return errorResponse("model_error");
  }
}
