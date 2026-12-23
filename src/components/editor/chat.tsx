"use client";

import { useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";
import type { Dictionary } from "@/i18n";
import { looksLikeJobAd } from "@/lib/advice/job-ad";
import type { Ask } from "@/lib/advice/schema";
import { isLimit, isPending, isProposal, isShown, leftOpen, messageText, pendingProposals, SAMPLE_CALL } from "@/lib/state/chat";
import type { Doc } from "@/lib/state/doc";
import { examplesFor } from "@/lib/state/examples";
import { store } from "@/lib/state/store";
import { uiLang } from "@/lib/state/ui-lang";
import { Pencil } from "../brand/pencil";
import { Icon } from "../icons";
import { AdviceBar, hasSomething } from "./advice-bar";
import { Message } from "./chat-message";
import { Composer, type ComposerHandle } from "./composer";
import { ExampleBubble } from "./example-bubble";
import { JobDialog } from "./job-dialog";
import { JobsDialog } from "./jobs-dialog";
import { OmittedLines } from "./omitted-lines";
import { ShortcutsFold } from "./shortcuts-fold";
import { useCvChat, type About } from "./use-cv-chat";
import { useLogScroll } from "./use-log-scroll";

/** What the page can ask the chat to do. */
export type ChatHandle = {
  /** Sends a message about a block. Without `text` it asks for better wording. */
  polish: (about: About, text?: string) => void;
  focus: () => void;
  /** Asks for one line of the page to be written well. */
  shine: (about: About, ask: Extract<Ask, { kind: "shine" }>) => void;
  /** The decision was made on the page. */
  decide: (toolCallId: string, decision: "accepted" | "rejected") => void;
};

type Props = {
  ref: Ref<ChatHandle>;
  doc: Doc;
  t: Dictionary;
  /** The CV is being translated: nothing may change it meanwhile. */
  locked: boolean;
  /** Brings blocks of the page into view. */
  onSee: (blocks: string[], text?: string) => void;
  /** On a phone the page is behind a tab. */
  onOpenSheet: () => void;
  /** The block the next message is about. */
  about: About | null;
  onAbout: (about: About | null) => void;
  /** A message about a block was sent; null once the pencil finished answering. */
  onTalkingAbout: (block: string | null) => void;
  /** The pencil started or finished answering. */
  onBusy: (busy: boolean) => void;
  cheering: boolean;
  /** With the blocks that changed. */
  onAccepted: (blocks: string[]) => void;
};

const quick = ["promoted", "newJob", "certificate", "polish", "next"] as const;
const quickAbout = ["improve", "missing", "question"] as const;

/** Mounted with the doc id as key: another CV is another talk. */
export function Chat({ ref, doc, t, locked, onSee, onOpenSheet, about, onAbout, onTalkingAbout, onBusy, cheering, onAccepted }: Props) {
  const chat = useCvChat({ doc, t, locked, about, onAbout, onTalkingAbout, onAccepted });
  const { messages, status, busy, failure, send, retry, stop } = chat;

  useEffect(() => onBusy(busy), [busy, onBusy]);

  const composer = useRef<ComposerHandle>(null);
  /** The dialog for a job ad, with what was pasted in the box to write in, if that is how it opened. */
  const [posting, setPosting] = useState<string | null>(null);
  const [finding, setFinding] = useState(false);
  /** Length of the talk when the person last wrote: no examples until it moves on. */
  const [wroteAt, setWroteAt] = useState<number | null>(null);
  const ask = (text: string, what: Ask) => send(text, true, null, undefined, what);
  const actions = { onAsk: ask, onDraft: (text: string, what?: Ask) => composer.current?.draft(text, what) };

  useImperativeHandle(ref, () => ({
    polish(target, text = t.chat.improveText) {
      // The pencil is still answering: leave it ready to send.
      if (busy || locked) onAbout(target);
      else send(text, true, target);
    },
    focus: () => composer.current?.focus(),
    shine(target, what) {
      if (what.answer) store.say(what.answer);
      send(what.answer ?? t.shine.sent(what.text), true, target, undefined, what);
    },
    decide(id, decision) {
      const part = pendingProposals(messages).find(({ toolCallId }) => toolCallId === id);
      if (part) chat.decide(part, decision, true);
    },
  }));

  const last = messages.at(-1);
  const { log, onScroll } = useLogScroll([messages, status, failure], busy ? undefined : (last?.parts.find(isShown) ?? last?.parts.find(isPending))?.toolCallId);
  const sampleDone =
    last?.role === "assistant" &&
    last.parts.some((part) => isProposal(part) && part.toolCallId.startsWith(SAMPLE_CALL) && part.state === "output-available");
  const waiting = busy ? null : leftOpen(messages);
  const hello = doc.origin === "file" ? t.chat.helloFile : doc.origin === "scratch" ? t.chat.helloScratch : null;

  /** Nothing to read, write or wait for. */
  const idle = !busy && !locked && !failure && !finding && posting === null && wroteAt !== messages.length && pendingProposals(messages).length === 0;
  const chips = (keys: readonly (typeof quick | typeof quickAbout)[number][]) =>
    keys.map((key) => (
      <button key={key} type="button" disabled={busy || locked} onClick={() => send(t.chat[`${key}Text`], true)}>
        {t.chat[key]}
      </button>
    ));

  // Whole answers only: a reader that hears every token hears nothing.
  const spoken = busy
    ? t.chat.writing
    : last?.role === "assistant"
      ? [messageText(last), ...last.parts.filter(isShown).map((part) => t.advice.titles[part.type]), ...last.parts.filter(isPending).map((part) => `${t.proposal.title}: ${part.input.reason}`)].join(" ")
      : "";

  return (
    <section className="chat" aria-label={t.chat.label}>
      <div
        ref={log}
        className="log"
        tabIndex={0}
        role="region"
        aria-label={t.chat.label}
        onScroll={onScroll}
      >
        {hello ? (
          <div className="says">
            <Pencil size={44} pose="wave" />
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
            actions={actions}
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
            <Pencil size={44} pose="think" />
            <div className="says-body"><span className="scribble" aria-hidden="true" /></div>
          </div>
        ) : null}

        {sampleDone && !busy && !failure ? (
          <div className="says">
            <Pencil size={44} pose="wave" />
            <div className="says-body"><p>{t.chat.sampleDone}</p></div>
          </div>
        ) : null}

        {failure ? (
          <div className="problem" role="alert">
            <Pencil size={44} pose="oops" />
            <p>{t.apiErrors[failure]}</p>
            {isLimit(failure) ? <p>{t.limitHelp}</p> : null}
            {isLimit(failure) || failure === "too_large" || failure === "blocked" ? null : (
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
      {about ? (
        <div className="quick" role="group" aria-label={t.chat.quickLabel}>{chips(quickAbout)}</div>
      ) : (
        <ShortcutsFold
          t={t}
          talking={messages.some((message) => message.role === "user" && !message.id.startsWith(SAMPLE_CALL))}
          beside={<ExampleBubble t={t} examples={examplesFor(doc.cv, t.ideas)} active={idle} onUse={(text) => composer.current?.example(text)} />}
        >
          {hasSomething(doc.cv) ? (
            <AdviceBar
              t={t}
              disabled={busy || locked}
              onJobs={() => setFinding(true)}
              onJob={() => setPosting("")}
              onImprove={() => ask(t.advice.improve, { kind: "improve" })}
              onCareer={() => ask(t.advice.career, { kind: "career" })}
            />
          ) : null}
          <div className="quick" role="group" aria-label={t.chat.quickLabel}>{chips(quick)}</div>
        </ShortcutsFold>
      )}
      <Composer
        ref={composer}
        key={about?.block ?? ""}
        focused={about !== null}
        hint={about ? t.page.askHint(about.name) : undefined}
        t={t}
        busy={busy}
        locked={locked}
        onWrite={() => setWroteAt(messages.length)}
        onSend={(text, what, ours) => {
          if (looksLikeJobAd(text)) {
            setPosting(text);
            return false;
          }
          send(text, ours, about, undefined, what);
          return true;
        }}
        onStop={() => void stop()}
      />
      {finding ? (
        <JobsDialog
          t={t}
          lang={uiLang.get()}
          cv={doc.cv}
          onClose={() => setFinding(false)}
          onPaste={() => {
            setFinding(false);
            setPosting("");
          }}
          onMatch={(ad) => {
            setFinding(false);
            ask(t.advice.jobText, { kind: "job", ad });
          }}
        />
      ) : null}
      {posting !== null ? (
        <JobDialog
          t={t}
          pasted={posting}
          onClose={() => setPosting(null)}
          onMatch={(ad) => {
            if (posting) composer.current?.clear();
            setPosting(null);
            ask(t.advice.jobText, { kind: "job", ad });
          }}
          onOwnWords={() => {
            composer.current?.clear();
            setPosting(null);
            send(posting);
          }}
        />
      ) : null}
    </section>
  );
}
