import type { ReactNode } from "react";
import type { Dictionary } from "@/i18n";
import { searchUrl } from "@/lib/advice/check";
import type { Ask, Improvements, Match, Paths } from "@/lib/advice/schema";
import type { CardPart } from "@/lib/state/chat";
import { Icon } from "../icons";

/** What the buttons of a card do: send something, or leave a sentence started for the person to finish. */
export type CardActions = {
  onAsk: (text: string, ask: Ask) => void;
  onDraft: (text: string, ask?: Ask) => void;
};
type Props = CardActions & { t: Dictionary; disabled: boolean };

export function AdviceCard({ part, proposal, ...props }: Props & {
  part: CardPart & { state: "output-available" };
  /** The open proposal that came with the card, which starts out of sight below it. */
  proposal?: string;
}) {
  const title = props.t.advice.titles[part.type];
  const body =
    part.type === "tool-matchJob" ? <MatchList card={part.output} {...props} />
    : part.type === "tool-suggestImprovements" ? <ImproveList card={part.output} {...props} />
    : <PathList card={part.output} {...props} />;
  return (
    <div className="slip tips" data-card={part.toolCallId} role="group" aria-label={title}>
      <p className="slip-title">{title}</p>
      {proposal ? (
        <button
          type="button"
          className="link tips-below"
          onClick={() => document.querySelector(`[data-proposal="${CSS.escape(proposal)}"]`)?.scrollIntoView({ block: "start" })}
        >
          {props.t.advice.below}
        </button>
      ) : null}
      {body}
    </div>
  );
}

const Quote = ({ children }: { children: ReactNode }) => <p className="tips-quote">“{children}”</p>;

const MARKS = { have: "check", ask: "chat", missing: "cross" } as const;

function MatchList({ card, t, disabled, onDraft }: Props & { card: Match }) {
  return (
    <ul className="tips-list">
      {card.requirements.map(({ what, status, quote }, i) => (
        <li key={i} className={`is-${status}`}>
          <p><strong>{what}</strong></p>
          <p className="tips-status"><Icon name={MARKS[status]} size={16} />{t.advice.status[status]}</p>
          {quote ? <Quote>{quote}</Quote> : null}
          {status === "have" ? null : (
            <button type="button" className="link" disabled={disabled} aria-label={t.advice.haveItLabel(what)} onClick={() => onDraft(t.advice.haveItDraft(what))}>
              {t.advice.haveIt}
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}

function ImproveList({ card, t, disabled, onAsk }: Props & { card: Improvements }) {
  return (
    <ol className="tips-list">
      {card.items.map(({ title, why, quote, needs }, i) => (
        <li key={i}>
          <p><strong>{i + 1}. {title}</strong></p>
          {quote ? <Quote>{quote}</Quote> : null}
          <p>{why}</p>
          <button
            type="button"
            className="btn btn-small btn-plain"
            disabled={disabled}
            aria-label={`${t.advice.needs[needs]}: ${title}`}
            onClick={() => onAsk(title, { kind: "fix", what: `${title}. ${why}`.slice(0, 600), needs })}
          >
            {t.advice.needs[needs]}
          </button>
        </li>
      ))}
    </ol>
  );
}

function PathList({ card, t, disabled, onDraft }: Props & { card: Paths }) {
  return (
    <>
      <p className="tips-note">{t.advice.pathsNote}</p>
      <ul className="tips-list">
        {card.paths.map(({ role, why, have, missing, learn }, i) => (
          <li key={i}>
            <p className="tips-role">{role}</p>
            <p>{why}</p>
            <Facts name={t.advice.pathHave} items={have.map(({ what }) => what)} />
            <Facts name={t.advice.pathMissing} items={missing} />
            {learn.length > 0 ? (
              <div className="tips-facts">
                <p>{t.advice.pathLearn}</p>
                <ul>
                  {learn.map(({ topic, kind }) => (
                    <li key={topic}>
                      <a href={searchUrl(`${topic} ${t.advice.searchWord[kind]}`)} target="_blank" rel="noopener noreferrer">{topic}</a> ({t.advice.learnKind[kind]})
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </li>
        ))}
      </ul>
      <button type="button" className="btn btn-small btn-plain" disabled={disabled} onClick={() => onDraft(t.advice.interestDraft, { kind: "career" })}>
        {t.advice.interest}
      </button>
    </>
  );
}

function Facts({ name, items }: { name: string; items: string[] }) {
  return items.length === 0 ? null : (
    <div className="tips-facts">
      <p>{name}</p>
      <ul>{items.map((item) => <li key={item}>{item}</li>)}</ul>
    </div>
  );
}
