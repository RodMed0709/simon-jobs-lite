"use client";

import { useEffect, useImperativeHandle, useRef, type Ref } from "react";
import type { Dictionary } from "@/i18n";
import { isLimit, isPending, isProposal, leftOpen, messageText, SAMPLE_CALL } from "@/lib/state/chat";
import type { Doc } from "@/lib/state/doc";
import { Axolotl } from "../brand/axolotl";
import { Icon } from "../icons";
import { Message } from "./chat-message";
import { Composer } from "./composer";
import { OmittedLines } from "./omitted-lines";
import { useCvChat, type About } from "./use-cv-chat";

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

const quick = ["promoted", "newJob", "certificate", "polish", "next"] as const;
const quickAbout = ["improve", "missing", "question"] as const;

/** Mounted with the doc id as key: another CV is another talk. */
export function Chat({ ref, doc, t, locked, onSee, onOpenSheet, about, onAbout, onTalkingAbout, cheering, onAccepted }: Props) {
  const chat = useCvChat({ doc, t, locked, about, onAbout, onTalkingAbout, onSee, onAccepted });
  const { messages, status, busy, failure, send, retry, stop } = chat;

  useImperativeHandle(ref, () => ({
    polish(target) {
      // The axolotl is still answering: leave it ready to send.
      if (busy || locked) onAbout(target);
      else send(t.chat.improveText, true, target);
    },
  }));

  const log = useRef<HTMLDivElement>(null);
  const following = useRef(true);
  useEffect(() => {
    if (following.current) log.current?.scrollTo({ top: log.current.scrollHeight });
  }, [messages, status, failure]);

  const last = messages.at(-1);
  const sampleDone =
    last?.role === "assistant" &&
    last.parts.some((part) => isProposal(part) && part.toolCallId.startsWith(SAMPLE_CALL) && part.state === "output-available");
  const waiting = busy ? null : leftOpen(messages);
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
          <OmittedLines lines={doc.omitted} t={t} disabled={busy || locked} onAdd={(line) => send(t.chat.omittedText(line), true, null)} />
        ) : null}

        {messages.map((message) => (
          <Message
            key={message.id}
            message={message}
            isLast={message === last}
            doc={doc}
            t={t}
            chat={chat}
            disabled={busy || locked}
            cheering={cheering}
            onOpenSheet={onOpenSheet}
            onSee={onSee}
          />
        ))}

        {waiting ? (
          <p className="still-open">
            {t.chat.stillOpen}{" "}
            <button type="button" className="link" onClick={() => log.current?.querySelector(`[data-proposal="${CSS.escape(waiting)}"]`)?.scrollIntoView({ block: "start" })}>
              {t.chat.stillOpenSee}
            </button>
          </p>
        ) : null}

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
