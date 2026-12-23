/** Every accepted change next to the words of the person that led to it. */

import { isProposal, type ChatMessage } from "./chat";

export type ReceiptLine = { change: string; from: string };

const textOf = (message: ChatMessage) => message.parts.map((part) => (part.type === "text" ? part.text : "")).filter(Boolean).join(" ").trim();

export function receipt(messages: ChatMessage[], undone: string[]): ReceiptLine[] {
  let from = "";
  return messages.flatMap((message) => {
    if (message.role === "user") {
      from = textOf(message) || from;
      return [];
    }
    return message.parts.flatMap((part) =>
      isProposal(part) && part.state === "output-available" && part.output.decision === "accepted" && !undone.includes(part.toolCallId)
        ? [{ change: part.input.reason, from }]
        : [],
    );
  });
}
