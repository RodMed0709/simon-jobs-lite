import { createAmazonBedrock } from "@ai-sdk/amazon-bedrock";
import { fromNodeProviderChain } from "@aws-sdk/credential-providers";
import type { LanguageModel } from "ai";

let provider: ReturnType<typeof createAmazonBedrock> | undefined;

/** Throws when the environment names no region or model. */
export function getModel(): LanguageModel {
  const region = process.env.BEDROCK_REGION;
  const modelId = process.env.BEDROCK_MODEL_ID || process.env.AI_MODEL_ID;
  if (!region) throw new Error("Missing BEDROCK_REGION");
  if (!modelId) throw new Error("Missing BEDROCK_MODEL_ID or AI_MODEL_ID");
  provider ??= createAmazonBedrock({ region, credentialProvider: fromNodeProviderChain() });
  return provider(modelId);
}
