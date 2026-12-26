import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import { useEffect, useState } from "react";
import type { Dictionary } from "@/i18n";
import type { Ask } from "@/lib/advice/schema";
import { track } from "@/lib/analytics";
import { applyOperations } from "@/lib/cv/operations";
import { accounts } from "@/lib/state/account";
import { chatBody, closeReplaced, failureOf, isProposal, rewind, settle, shouldContinue, throwIfBlocked, type ChatMessage, type ProposalPart } from "@/lib/state/chat";
import type { Doc } from "@/lib/state/doc";
import { store } from "@/lib/state/store";
import { uiLang } from "@/lib/state/ui-lang";

/** A block of the page that a message is about. */
export type About = { block: string; name: string };

type Options = {
  doc: Doc;
  t: Dictionary;
  locked: boolean;
  about: About | null;
  onAbout: (about: About | null) => void;
  onTalkingAbout: (block: string | null) => void;
  onAccepted: (blocks: string[]) => void;
};

/** The talk with the model: sending, retrying and deciding on proposals. Accepting is the only way one reaches the CV. */
export function useCvChat({ doc, t, locked, about, onAbout, onTalkingAbout, onAccepted }: Options) {
  const [transport] = useState(
    () =>
      new DefaultChatTransport<ChatMessage>({
        api: "/api/chat",
        fetch: async (input, init) => throwIfBlocked(await accounts.withAccount(() => fetch(input, init))),
        prepareSendMessagesRequest: ({ messages }) => ({
          // Read when sending: the CV may have changed since the last render.
          body: chatBody(messages, store.get().doc, uiLang.get()),
        }),
      }),
  );
  /** The stream closed politely but halfway. */
  const [cut, setCut] = useState(false);
  /** The page was closed or reloaded before the answer came. */
  const [interrupted, setInterrupted] = useState(() => doc.messages.at(-1)?.role === "user");
  const [stale, setStale] = useState<string[]>([]);
  const { messages, status, error, sendMessage, setMessages, addToolOutput, stop } = useChat<ChatMessage>({
    id: doc.id,
    messages: doc.messages,
    transport,
    throttle: 50,
    sendAutomaticallyWhen: shouldContinue,
    // A blocked message would block every one after it: it leaves the talk.
    onError: (problem) => {
      if (failureOf(problem) === "blocked") setMessages((all) => (all.at(-1)?.role === "user" ? all.slice(0, -1) : all));
    },
    onFinish: ({ isAbort, isError, finishReason }) => {
      if (!isAbort && !isError && finishReason === undefined) setCut(true);
    },
  });
  const busy = status === "submitted" || status === "streaming";
  const failure = busy ? null : error ? failureOf(error) : cut ? "network" : interrupted ? "interrupted" : null;

  // Not on every token: when the person speaks, decides, or an answer ends.
  useEffect(() => {
    if (status !== "streaming") store.setMessages(doc.id, messages);
  }, [doc.id, messages, status]);

  useEffect(() => {
    if (busy) return;
    const settled = closeReplaced(messages);
    if (settled !== messages) setMessages(settled);
  }, [busy, messages, setMessages]);

  useEffect(() => () => void stop(), [stop]);

  useEffect(() => {
    if (!busy) onTalkingAbout(null);
  }, [busy, onTalkingAbout]);

  function send(text: string, isQuick = false, target = about, replaces?: string, ask?: Ask) {
    if (busy || locked) return;
    setCut(false);
    setInterrupted(false);
    // Words that go with an ask are ours, an ad or a wish: they back nothing.
    if (!isQuick && !ask) store.say(text);
    if (ask?.kind === "job") track("job_match");
    // The name of the block travels as its own part: only what the person typed counts as said.
    const said = [...(target ? [t.chat.about(target.name)] : []), text].map((value) => ({ type: "text" as const, text: value }));
    const parts = [...said, ...(ask ? [{ type: "data-ask" as const, data: ask }] : [])];
    void sendMessage({ role: "user", parts, metadata: { quick: isQuick, about: target !== null, replaces } });
    store.clearChanged();
    onTalkingAbout(target?.block ?? null);
    onAbout(null);
  }

  function retry() {
    setCut(false);
    setInterrupted(false);
    setMessages(rewind(messages));
    void sendMessage();
  }

  /** `quiet` leaves it there: the pencil does not answer with the next step. */
  function decide(part: ProposalPart & { state: "input-available" }, decision: "accepted" | "rejected", quiet = false) {
    if (decision === "accepted") {
      try {
        store.accept((cv) => applyOperations(cv, part.input.operations), part.toolCallId);
      } catch {
        setStale((ids) => [...ids, part.toolCallId]);
        return;
      }
      onAccepted(store.get().changed);
      track("proposal_accept");
    }
    setCut(false);
    // The library only answers calls of the last message. An older one is closed without giving the turn back.
    if (quiet || !messages.at(-1)?.parts.some((other) => isProposal(other) && other.toolCallId === part.toolCallId)) {
      setMessages(settle(messages, part.toolCallId, decision));
      return;
    }
    void addToolOutput({ tool: "proposeChanges", toolCallId: part.toolCallId, output: { decision } });
  }

  /** Same proposal, another way. The open one stays until a new one replaces it. */
  function redo(part: ProposalPart, text: string) {
    send(text, true, null, part.toolCallId);
  }

  return { messages, status, busy, failure, stale, send, retry, decide, redo, stop };
}
