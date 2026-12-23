import type { Dictionary } from "@/i18n";
import { isEmptyAnswer, isCard, isPending, isProposal, isShown, visibleParts, type ChatMessage } from "@/lib/state/chat";
import type { Doc } from "@/lib/state/doc";
import { touchedBlocks } from "@/lib/state/preview";
import { whyStopped } from "@/lib/state/stopped";
import { Pencil } from "../brand/pencil";
import { AdviceCard, type CardActions } from "./advice-cards";
import { Prose } from "./prose";
import { ProposalCard } from "./proposal-card";
import type { useCvChat } from "./use-cv-chat";

type Props = {
  message: ChatMessage;
  isLast: boolean;
  doc: Doc;
  t: Dictionary;
  chat: ReturnType<typeof useCvChat>;
  disabled: boolean;
  cheering: boolean;
  onOpenSheet: () => void;
  onSee: (blocks: string[], text?: string) => void;
  actions: CardActions;
};

/** A note from the person, or an answer of the pencil with its proposals. */
export function Message({ message, isLast, doc, t, chat, disabled, cheering, onOpenSheet, onSee, actions }: Props) {
  const { busy } = chat;
  const parts = visibleParts(message, busy && isLast);
  return message.role === "user" ? (
    <div className={`note ${message.metadata?.quick ? "note-quick" : ""}`}>
      <span className="sr">{t.chat.you}: </span>
      {message.metadata?.about ? <small>{message.parts[0]?.type === "text" ? message.parts[0].text : null}</small> : null}
      {message.parts.slice(message.metadata?.about ? 1 : 0).map((part) => (part.type === "text" ? part.text : ""))}
      {message.parts.map((part, i) =>
        part.type === "data-ask" && part.data.kind === "job" ? (
          <details key={i}>
            <summary>{t.advice.seeAd}</summary>
            <div className="note-ad" tabIndex={0}>{part.data.ad}</div>
          </details>
        ) : null,
      )}
    </div>
  ) : (
    <div className="says">
      <Pencil size={44} pose={!isLast ? "idle" : busy ? "write" : cheering ? "cheer" : message.parts.some(isPending) ? "point" : "idle"} />
      <div className="says-body">
        {isLast && !busy && !chat.failure && isEmptyAnswer(message) ? <p>{t.proposal.broken}</p> : null}
        {chat.status === "streaming" && isLast && !parts.some((part) => part.type === "text" || isProposal(part) || isCard(part)) ? <span className="scribble" aria-hidden="true" /> : null}
        {parts.map((part, i) =>
          part.type === "text" ? (
            <Prose key={i} text={part.text} />
          ) : isShown(part) ? (
            <AdviceCard key={part.toolCallId} part={part} proposal={parts.find(isPending)?.toolCallId} t={t} disabled={disabled} cv={doc.cv} onOpenSheet={onOpenSheet} onSee={onSee} {...actions} />
          ) : isCard(part) && part.state !== "output-error" && busy && isLast ? (
            <p key={part.toolCallId} className="slip slip-draft">{t.advice.preparing}…</p>
          ) : isProposal(part) ? (
            <ProposalCard
              key={part.toolCallId}
              part={part}
              stopped={isPending(part) ? whyStopped(message, part.toolCallId, doc.cv, doc.sources) : null}
              undone={doc.undone.includes(part.toolCallId)}
              cv={doc.cv}
              sources={doc.sources}
              t={t}
              disabled={disabled}
              stale={chat.stale.includes(part.toolCallId)}
              onAccept={() => isPending(part) && chat.decide(part, "accepted")}
              onReject={() => isPending(part) && chat.decide(part, "rejected")}
              onAnother={() => chat.redo(part, t.chat.anotherText)}
              onShorter={() => chat.redo(part, t.chat.shorterText)}
              onSee={() => {
                if (part.state !== "output-available") return;
                onOpenSheet();
                onSee(touchedBlocks(doc.cv, part.input.operations));
              }}
            />
          ) : null,
        )}
      </div>
    </div>
  );
}
