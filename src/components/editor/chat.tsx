"use client";

import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import { Fragment, useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";
import type { Dictionary } from "@/i18n";
import { applyOperations } from "@/lib/cv/operations";
import {
  failureOf,
  isEmptyAnswer,
  isLimit,
  isPending,
  isProposal,
  messageText,
  outgoing,
  rejectCall,
  rewind,
  SAMPLE_CALL,
  shouldContinue,
  visibleParts,
  type ChatMessage,
  type ProposalPart,
} from "@/lib/state/chat";
import { touchedBlocks } from "@/lib/state/preview";
import type { Doc } from "@/lib/state/doc";
import { store } from "@/lib/state/store";
import { uiLang } from "@/lib/state/ui-lang";
import { Axolotl } from "../brand/axolotl";
import { Icon } from "../icons";
import { ProposalCard } from "./proposal-card";

/** What the page can ask the chat to do. */
export type ChatHandle = { polish: (about: About) => void };

type Props = {
  ref: Ref<ChatHandle>;
  doc: Doc;
  t: Dictionary;
  /** The CV is being translated: nothing may change it meanwhile. */
  locked: boolean;
  /** Brings blocks of the page into view. */
  onSee: (blocks: string[]) => void;
  /** On a phone the page is behind a tab. */
  onOpenSheet: () => void;
  /** The block the next message is about. */
  about: About | null;
  onAbout: (about: About | null) => void;
  /** A message about a block was sent; null once the axolotl finished answering. */
  onTalkingAbout: (block: string | null) => void;
  cheering: boolean;
  onAccepted: () => void;
};

export type About = { block: string; name: string };

const quick = ["promoted", "newJob", "certificate", "polish", "next"] as const;
const quickAbout = ["improve", "missing", "question"] as const;

/** Mounted with the doc id as key: another CV is another talk. */
export function Chat({ ref, doc, t, locked, onSee, onOpenSheet, about, onAbout, onTalkingAbout, cheering, onAccepted }: Props) {
  const [transport] = useState(
    () =>
      new DefaultChatTransport<ChatMessage>({
        api: "/api/chat",
        prepareSendMessagesRequest: ({ messages }) => ({
          // Read when sending: the CV may have changed since the last render.
          body: { messages: outgoing(messages), cv: store.get().doc?.cv, lang: uiLang.get() },
        }),
      }),
  );
  /** The stream closed politely but halfway. */
  const [cut, setCut] = useState(false);
  const [stale, setStale] = useState<string[]>([]);
  const { messages, status, error, sendMessage, setMessages, addToolOutput, stop } = useChat<ChatMessage>({
    id: doc.id,
    messages: doc.messages,
    transport,
    throttle: 50,
    sendAutomaticallyWhen: shouldContinue,
    onFinish: ({ isAbort, isError, finishReason }) => {
      if (!isAbort && !isError && finishReason === undefined) setCut(true);
    },
  });
  const busy = status === "submitted" || status === "streaming";
  const failure = busy ? null : error ? failureOf(error) : cut ? "network" : null;

  // Not on every token: when the person speaks, decides, or an answer ends.
  useEffect(() => {
    if (status !== "streaming") store.setMessages(doc.id, messages);
  }, [doc.id, messages, status]);

  useEffect(() => () => void stop(), [stop]);

  useEffect(() => {
    if (!busy) onTalkingAbout(null);
  }, [busy, onTalkingAbout]);

  function send(text: string, isQuick = false, target = about) {
    if (busy || locked) return;
    setCut(false);
    if (!isQuick) store.say(text);
    // The name of the block travels as its own part: only what the person typed counts as said.
    const parts = [...(target ? [t.chat.about(target.name)] : []), text].map((value) => ({ type: "text" as const, text: value }));
    void sendMessage({ role: "user", parts, metadata: { quick: isQuick, about: target !== null } });
    store.clearChanged();
    onTalkingAbout(target?.block ?? null);
    onAbout(null);
  }

  useImperativeHandle(ref, () => ({
    polish(target) {
      // the axolotl is still answering: leave it ready to send.
      if (busy || locked) onAbout(target);
      else send(t.chat.improveText, true, target);
    },
  }));

  function retry() {
    setCut(false);
    setMessages(rewind(messages));
    void sendMessage();
  }

  function decide(part: ProposalPart & { state: "input-available" }, decision: "accepted" | "rejected") {
    if (decision === "accepted") {
      try {
        store.accept((cv) => applyOperations(cv, part.input.operations));
      } catch {
        setStale((ids) => [...ids, part.toolCallId]);
        return;
      }
      onAccepted();
      onSee(store.get().changed);
    }
    setCut(false);
    void addToolOutput({ tool: "proposeChanges", toolCallId: part.toolCallId, output: { decision } });
  }

  /** Same proposal, another way: the open one is closed and the axolotl writes a new one. */
  function redo(part: ProposalPart, text: string) {
    if (busy || locked) return;
    setMessages(rejectCall(messages, part.toolCallId));
    send(text, true, null);
  }

  const log = useRef<HTMLDivElement>(null);
  const following = useRef(true);
  useEffect(() => {
    if (following.current) log.current?.scrollTo({ top: log.current.scrollHeight });
  }, [messages, status, failure]);

  const last = messages.at(-1);
  const sampleDone =
    last?.role === "assistant" &&
    last.parts.some((part) => isProposal(part) && part.toolCallId.startsWith(SAMPLE_CALL) && part.state === "output-available");
  const hello = doc.origin === "file" ? t.chat.helloFile : doc.origin === "scratch" ? t.chat.helloScratch : null;

  // Whole answers only: a reader that hears every token hears nothing.
  const spoken = busy
    ? t.chat.writing
    : last?.role === "assistant"
      ? [messageText(last), ...last.parts.filter(isPending).map((part) => `${t.proposal.title}: ${part.input.reason}`)].join(" ")
      : "";

  return (
    <section className="chat" aria-label={t.chat.label}>
      <div
        ref={log}
        className="log"
        tabIndex={0}
        role="region"
        aria-label={t.chat.label}
        onScroll={({ currentTarget: el }) => {
          following.current = el.scrollHeight - el.scrollTop - el.clientHeight < 60;
        }}
      >
        {hello ? (
          <div className="says">
            <Axolotl size={44} pose="wave" />
            <div className="says-body"><p>{hello}</p></div>
          </div>
        ) : null}

        {doc.omitted.length > 0 ? (
          <div className="omitted">
            <p>{t.chat.omitted}</p>
            <ul>
              {doc.omitted.map((line) => (
                <li key={line}>
                  <span>{line}</span>
                  <button
                    type="button"
                    className="link"
                    disabled={busy || locked}
                    aria-label={t.chat.omittedAddLabel(line)}
                    onClick={() => {
                      store.dismissOmitted(line);
                      send(t.chat.omittedText(line), true, null);
                    }}
                  >
                    {t.chat.omittedAdd}
                  </button>
                </li>
              ))}
            </ul>
            <button type="button" className="btn btn-small btn-plain" onClick={() => store.dismissOmitted()}>{t.chat.omittedDone}</button>
          </div>
        ) : null}

        {messages.map((message) => {
          const parts = visibleParts(message, busy && message === last);
          return message.role === "user" ? (
            <div key={message.id} className={`note ${message.metadata?.quick ? "note-quick" : ""}`}>
              <span className="sr">{t.chat.you}: </span>
              {message.metadata?.about ? <small>{message.parts[0]?.type === "text" ? message.parts[0].text : null}</small> : null}
              {message.parts.slice(message.metadata?.about ? 1 : 0).map((part) => (part.type === "text" ? part.text : ""))}
            </div>
          ) : (
            <div key={message.id} className="says">
              <Axolotl size={44} pose={message !== last ? "idle" : busy ? "write" : cheering ? "cheer" : message.parts.some(isPending) ? "point" : "idle"} />
              <div className="says-body">
                {message === last && !busy && !failure && isEmptyAnswer({ ...message, parts }) ? <p>{t.proposal.broken}</p> : null}
                {status === "streaming" && message === last && !parts.some((part) => part.type === "text" || isProposal(part)) ? <span className="scribble" aria-hidden="true" /> : null}
                {parts.map((part, i) =>
                  part.type === "text" ? (
                    <Prose key={i} text={part.text} />
                  ) : isProposal(part) ? (
                    <ProposalCard
                      key={part.toolCallId}
                      part={part}
                      cv={doc.cv}
                      sources={doc.sources}
                      t={t}
                      disabled={busy || locked}
                      stale={stale.includes(part.toolCallId)}
                      onAccept={() => isPending(part) && decide(part, "accepted")}
                      onReject={() => isPending(part) && decide(part, "rejected")}
                      onAnother={() => redo(part, t.chat.anotherText)}
                      onShorter={() => redo(part, t.chat.shorterText)}
                      onSee={() => {
                        if (part.state !== "output-available") return;
                        onOpenSheet();
                        onSee(touchedBlocks(part.input.operations));
                      }}
                    />
                  ) : null,
                )}
              </div>
            </div>
          );
        })}

        {status === "submitted" ? (
          <div className="says">
            <Axolotl size={44} pose="think" />
            <div className="says-body"><span className="scribble" aria-hidden="true" /></div>
          </div>
        ) : null}

        {sampleDone && !busy && !failure ? (
          <div className="says">
            <Axolotl size={44} pose="wave" />
            <div className="says-body"><p>{t.chat.sampleDone}</p></div>
          </div>
        ) : null}

        {failure ? (
          <div className="problem" role="alert">
            <Axolotl size={44} pose="oops" />
            <p>{t.apiErrors[failure]}</p>
            {isLimit(failure) ? <p>{t.limitHelp}</p> : null}
            {isLimit(failure) || failure === "too_large" ? null : (
              <button type="button" className="btn btn-small btn-plain" onClick={retry}>{t.retry}</button>
            )}
          </div>
        ) : null}
      </div>

      <p className="sr" role="status">{spoken}</p>

      {about ? (
        <p className="about">
          <span>{t.chat.about(about.name)}</span>
          <button type="button" className="tool" aria-label={t.chat.aboutClear} title={t.chat.aboutClear} onClick={() => onAbout(null)}>
            <Icon name="cross" size={16} />
          </button>
        </p>
      ) : null}
      <div className="quick" role="group" aria-label={t.chat.quickLabel}>
        {(about ? quickAbout : quick).map((key) => (
          <button key={key} type="button" disabled={busy || locked} onClick={() => send(t.chat[`${key}Text`], true)}>
            {t.chat[key]}
          </button>
        ))}
      </div>
      <Composer key={about?.block ?? ""} focused={about !== null} t={t} busy={busy} locked={locked} onSend={send} onStop={() => void stop()} />
    </section>
  );
}

function Composer({ focused, t, busy, locked, onSend, onStop }: {
  /** Opened by asking about a block: the person is about to write. */
  focused: boolean;
  t: Dictionary;
  busy: boolean;
  locked: boolean;
  onSend: (text: string) => void;
  onStop: () => void;
}) {
  const [text, setText] = useState("");

  function submit() {
    if (!text.trim() || busy || locked) return;
    onSend(text.trim());
    setText("");
  }

  return (
    <form
      className="composer"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <label className="composer-label" htmlFor="say">{t.chat.write}</label>
      <div className="composer-row">
      <div className="composer-grow" data-text={`${text} `}>
        <textarea
          id="say"
          rows={1}
          autoFocus={focused}
          value={text}
          maxLength={6000}
          placeholder={t.chat.placeholder}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            // On a phone Enter is the only way to get a new line.
            const touch = window.matchMedia("(pointer: coarse)").matches;
            if (event.key === "Enter" && !event.shiftKey && !touch && !event.nativeEvent.isComposing) {
              event.preventDefault();
              submit();
            }
          }}
        />
      </div>
      {busy ? (
        <button type="button" className="send" aria-label={t.chat.stop} title={t.chat.stop} onClick={onStop}><Icon name="stop" size={22} /></button>
      ) : (
        <button type="submit" className="send" aria-label={t.chat.send} title={t.chat.send} disabled={!text.trim() || locked}><Icon name="send" size={22} /></button>
      )}
      </div>
    </form>
  );
}

/** The model sometimes answers with bold and lists. Anything else stays as text. */
function Prose({ text }: { text: string }) {
  return text
    .split(/\n+/)
    .filter((line) => line.trim())
    .map((line, i) => (
      <p key={i}>
        {line
          .replace(/^\s*[-*]\s+/, "• ")
          .replace(/^#+\s+/, "")
          .split(/\*\*(.+?)\*\*/)
          .map((piece, j) => (j % 2 ? <strong key={j}>{piece}</strong> : <Fragment key={j}>{piece}</Fragment>))}
      </p>
    ));
}
