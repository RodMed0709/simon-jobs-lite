import { useMemo } from "react";
import type { Dictionary } from "@/i18n";
import type { Sources } from "@/lib/cv/contracts";
import { proposalSchema, type Operation } from "@/lib/cv/proposal";
import type { Cv } from "@/lib/cv/schema";
import { SAMPLE_CALL, type ProposalPart } from "@/lib/state/chat";
import { describe, type Change, type ChangeGroup, type Piece } from "@/lib/state/preview";
import { review } from "@/lib/state/review";
import type { Stopped } from "@/lib/state/stopped";
import { Icon } from "../icons";
import { sectionNamer } from "./section-name";

type Props = {
  part: ProposalPart;
  cv: Cv;
  sources: Sources;
  t: Dictionary;
  disabled: boolean;
  stale: boolean;
  undone: boolean;
  stopped: Stopped | null;
  onAccept: () => void;
  onReject: () => void;
  onSee: () => void;
  onAnother: () => void;
  onShorter: () => void;
};

export function ProposalCard({ part, cv, sources, t, disabled, stale, undone, stopped, onAccept, onReject, onSee, onAnother, onShorter }: Props) {
  const parsed = proposalSchema.safeParse(part.input);

  if (part.state === "input-streaming") return <p className="slip slip-draft">{t.chat.preparing}…</p>;
  // The server turned it down (made-up facts, bad format) and the model tries again.
  if (part.state === "output-error" || !parsed.success) return null;

  const { operations } = parsed.data;
  // The model sometimes closes a quote it never opened.
  const reason = parsed.data.reason.replace(/^([^"]*)"$/, "$1");

  if (part.state === "output-available") {
    const accepted = part.output.decision === "accepted" && !undone;
    return (
      <div className={`slip slip-done ${accepted ? "" : "is-rejected"}`}>
        <p className="slip-verdict">
          <Icon name={accepted ? "check" : "cross"} size={16} />
          {accepted ? t.proposal.accepted : undone ? t.proposal.undone : t.proposal.rejected}
        </p>
        <p>{reason}</p>
        {accepted ? <button type="button" className="link slip-see" onClick={onSee}>{t.proposal.see}</button> : null}
      </div>
    );
  }

  const groups = describe(cv, operations, sectionNamer(t));
  return (
    <div className="slip" data-proposal={part.toolCallId} role="group" aria-label={t.proposal.title}>
      {stopped ? (
        <div className="stopped">
          <p className="stopped-title"><Icon name="lock" size={18} /> <strong>{t.stopped.title}</strong></p>
          {stopped.line ? <p>{t.stopped.wrote(stopped.line)}</p> : null}
          <p>{t.stopped[stopped.kind](stopped.value)}</p>
          {part.toolCallId.startsWith(SAMPLE_CALL) ? <p className="stopped-sample">{t.stopped.sample}</p> : null}
        </div>
      ) : null}
      <p className="slip-title">{t.proposal.title}</p>
      <p className="slip-reason">{reason}</p>
      {groups.map((group, i) => (
        <div key={i} className="slip-group">
          <p className="slip-where">
            {group.title ?? sectionNamer(t)(group.section, cv)}
            {group.item ? <span>{group.item}</span> : null}
          </p>
          {group.kind === "add" ? (
            <Added item={group.added ?? {}} t={t} />
          ) : group.kind === "hide" || group.kind === "show" ? (
            <p>{group.kind === "hide" ? t.structure.hides : t.structure.shows}</p>
          ) : group.kind === "newSection" ? (
            <NewSection group={group} t={t} />
          ) : (
            group.changes.map((change, j) => <Row key={j} change={change} t={t} named={group.changes.length > 1 || group.item !== null} />)
          )}
        </div>
      ))}
      {stale ? null : <Beware cv={cv} sources={sources} operations={operations} t={t} />}
      {stale ? <p className="slip-stale" role="alert">{t.proposal.stale}</p> : null}
      <div className="slip-actions">
        <button type="button" className="btn btn-accept" disabled={disabled || stale} onClick={onAccept}>{t.proposal.accept}</button>
        <button type="button" className="btn btn-plain" disabled={disabled} onClick={onReject}>{t.proposal.reject}</button>
      </div>
      <div className="slip-more">
        <button type="button" className="link" disabled={disabled} onClick={onAnother}>{t.proposal.another}</button>
        <button type="button" className="link" disabled={disabled} onClick={onShorter}>{t.proposal.shorter}</button>
      </div>
    </div>
  );
}

/** What accepting would bring in without backing, or take away. */
function Beware({ cv, sources, operations, t }: { cv: Cv; sources: Sources; operations: Operation[]; t: Dictionary }) {
  const found = useMemo(() => review(cv, sources, operations), [cv, sources, operations]);
  const lines = [
    ...found.unsupported.map((flag) => t.proposal.unsupported(flag.value)),
    ...found.lines.map(t.proposal.lostLine),
    ...found.lost.map(t.proposal.lost),
    ...found.skills.filter((skill) => !found.unsupported.some((flag) => flag.value === skill)).map(t.proposal.skill),
    ...found.unmentioned.filter((text) => !found.unsupported.some((flag) => flag.value === text)).map(t.proposal.unsupported),
  ];
  if (lines.length === 0) return null;
  return (
    <div className="beware">
      <p><strong>{t.proposal.beware}</strong></p>
      <ul>{[...new Set(lines)].map((line) => <li key={line}>{line}</li>)}</ul>
    </div>
  );
}

function Row({ change, t, named }: { change: Change; t: Dictionary; named: boolean }) {
  if (change.moved) {
    return (
      <dl className="diff">
        {named ? <div className="diff-name">{t.fields[change.field]}</div> : null}
        <div>
          <dt>{t.proposal.moved}</dt>
          <dd><Text pieces={change.after} as="ins" /></dd>
        </div>
      </dl>
    );
  }
  return (
    <dl className="diff">
      {named ? <div className="diff-name">{t.fields[change.field]}</div> : null}
      <div>
        <dt>{t.proposal.before}</dt>
        <dd>{change.before.length > 0 ? <Text pieces={change.before} as="del" /> : <em>{t.proposal.empty}</em>}</dd>
      </div>
      <div>
        <dt>{t.proposal.after}</dt>
        <dd>{change.after.length > 0 ? <Text pieces={change.after} as="ins" /> : <em>{t.proposal.removes}</em>}</dd>
      </div>
    </dl>
  );
}

/** Where a new section goes and what it comes with. */
function NewSection({ group, t }: { group: ChangeGroup; t: Dictionary }) {
  const entries = group.entries ?? [];
  return (
    <>
      <p>{t.structure.creates}. {group.previous ? t.structure.goesAfter(group.previous) : t.structure.first}</p>
      {entries.length > 0 ? entries.map((entry, i) => <Added key={i} item={entry} t={t} />) : <p>{t.structure.empty}</p>}
    </>
  );
}

/** A new item has no "before": it is shown the way it will read on the page. */
function Added({ item, t }: { item: Record<string, unknown>; t: Dictionary }) {
  const text = (key: string) => (typeof item[key] === "string" ? (item[key] as string) : "");
  const join = (parts: string[], separator: string) => parts.filter(Boolean).join(separator);
  const title = text("role") || text("degree") || text("name") || text("label") || text("title");
  const place = join([text("company") || text("school") || text("issuer") || text("subtitle"), text("location")], ", ");
  const dates = join([text("start"), text("end")], " - ") || text("date");
  const rest = join([text("level"), text("details"), Array.isArray(item.items) ? item.items.join(", ") : ""], ". ");
  const bullets = Array.isArray(item.bullets) ? (item.bullets as string[]) : [];
  return (
    <div className="added">
      <p className="sr">{t.proposal.adds}:</p>
      {title ? <p><ins><strong>{title}</strong></ins></p> : null}
      {[place, dates, rest].filter(Boolean).map((line) => <p key={line}><ins>{line}</ins></p>)}
      {bullets.length > 0 ? <ul>{bullets.map((bullet, i) => <li key={i}><ins>{bullet}</ins></li>)}</ul> : null}
    </div>
  );
}

function Text({ pieces, as: Tag }: { pieces: Piece[]; as: "ins" | "del" }) {
  return pieces.map((piece, i) => (
    <span key={i}>
      {i > 0 ? " " : ""}
      {piece.changed ? <Tag>{piece.text}</Tag> : piece.text}
    </span>
  ));
}
