import { useMemo, type ReactNode } from "react";
import type { Dictionary } from "@/i18n";
import { searchUrl } from "@/lib/advice/check";
import type { Ask, Improvements, Match, Paths } from "@/lib/advice/schema";
import type { Cv } from "@/lib/cv/schema";
import type { CardPart } from "@/lib/state/chat";
import { spotOfQuote, spotOfRequirement, spotOfTip, type Spot } from "@/lib/state/locate";
import { Icon } from "../icons";

/** What the buttons of a card do: send something, or leave a sentence started for the person to finish. */
export type CardActions = {
  onAsk: (text: string, ask: Ask) => void;
  onDraft: (text: string, ask?: Ask) => void;
};
type Props = CardActions & {
  t: Dictionary;
  disabled: boolean;
  cv: Cv;
  /** On a phone the page is behind a tab. */
  onOpenSheet: () => void;
  /** Brings a text of the page into view. */
  onSee: (blocks: string[], text?: string) => void;
};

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

/** What a line of a card is about. When that is on the page, a click anywhere on the line goes there. */
function Subject({ name, spot, t, onOpenSheet, onSee, onGo }: Pick<Props, "t" | "onOpenSheet" | "onSee"> & { name: string; spot: Spot | null; onGo?: () => void }) {
  if (!spot) return <strong>{name}</strong>;
  return (
    <button
      type="button"
      className="tips-go"
      aria-label={t.page.goTo(name)}
      onClick={() => {
        onGo?.();
        onOpenSheet();
        onSee(spot.blocks, spot.text);
      }}
    >
      <strong>{name}</strong>
      <Icon name="goTo" size={16} />
    </button>
  );
}

const Quote = ({ children }: { children: ReactNode }) => <p className="tips-quote">“{children}”</p>;

const MARKS = { have: "check", ask: "chat", missing: "cross" } as const;

function MatchList({ card, t, cv, disabled, onDraft, ...go }: Props & { card: Match }) {
  const spots = useMemo(() => card.requirements.map((item) => spotOfRequirement(cv, item)), [card, cv]);
  return (
    <ul className="tips-list">
      {card.requirements.map(({ what, status, quote }, i) => (
        <li key={i} className={`is-${status}`}>
          <p><Subject name={what} spot={spots[i]} t={t} {...go} onGo={status === "have" || disabled ? undefined : () => onDraft(t.advice.haveItDraft(what))} /></p>
          <p className="tips-status"><Icon name={MARKS[status]} size={16} />{t.advice.status[status]}</p>
          {quote ? <Quote>{quote}</Quote> : null}
          {status === "have" ? null : (
            <button type="button" className="link" disabled={disabled} aria-label={t.advice.haveItLabel(what)} onClick={() => {
              onDraft(t.advice.haveItDraft(what));
              // Side by side it also shows where it would go; on a phone the person stays with the sentence.
              if (spots[i]) go.onSee(spots[i].blocks, spots[i].text);
            }}>
              {t.advice.haveIt}
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}

function ImproveList({ card, t, cv, disabled, onAsk, onOpenSheet, onSee }: Props & { card: Improvements }) {
  const spots = useMemo(() => card.items.map((item) => spotOfTip(cv, item)), [card, cv]);
  return (
    <ol className="tips-list">
      {card.items.map(({ title, why, quote, needs }, i) => (
        <li key={i}>
          <p><Subject name={`${i + 1}. ${title}`} spot={spots[i]} t={t} onOpenSheet={onOpenSheet} onSee={onSee} /></p>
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

function PathList({ card, t, cv, disabled, onDraft, onOpenSheet, onSee }: Props & { card: Paths }) {
  return (
    <>
      <p className="tips-note">{t.advice.pathsNote}</p>
      <ul className="tips-list">
        {card.paths.map(({ role, why, have, missing, learn }, i) => (
          <li key={i}>
            <p className="tips-role">{role}</p>
            <p>{why}</p>
            <Facts name={t.advice.pathHave} items={have.map(({ what, quote }) => <Subject key={what} name={what} spot={spotOfQuote(cv, quote)} t={t} onOpenSheet={onOpenSheet} onSee={onSee} />)} />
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

function Facts({ name, items }: { name: string; items: ReactNode[] }) {
  return items.length === 0 ? null : (
    <div className="tips-facts">
      <p>{name}</p>
      <ul>{items.map((item, i) => <li key={i}>{item}</li>)}</ul>
    </div>
  );
}
