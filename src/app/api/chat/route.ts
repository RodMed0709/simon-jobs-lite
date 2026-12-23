import { createUIMessageStreamResponse, isStepCount, streamText, toUIMessageStream } from "ai";
import { chatModelMessages, chatTools, MAX_CHAT_OUTPUT_TOKENS, saidBy } from "../../../lib/ai/chat";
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
import { getModel } from "../../../lib/ai/model";
import { chatInstructions } from "../../../lib/ai/prompts";
import { repairProposal } from "../../../lib/ai/proposal-repair";
import { checkLimit } from "../../../lib/limits";

export const maxDuration = 60;

export async function POST(request: Request) {
  if (!isAllowedOrigin(request)) return errorResponse("bad_request", 403);
  try {
    const input = parseChatRequest(await readJson(request));
    const messages = await chatModelMessages(input);
    const tools = chatTools(input);
    const model = getModel();

    const limit = await checkLimit(request, "chat", input);
    if (!limit.ok) return errorResponse(limit.error, limit.status);

    const result = streamText({
      model,
      instructions: chatInstructions(input.lang, input.cv.lang),
      messages,
      tools,
      // A valid proposal ends the turn. The second step only happens after one that proposalGap refused.
      stopWhen: isStepCount(2),
      repairToolCall: async ({ toolCall }) => {
        const repaired = repairProposal(toolCall.input, input.cv, saidBy(input.messages));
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
