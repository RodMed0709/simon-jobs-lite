import type { CSSProperties, ReactNode } from "react";
import type { Dictionary } from "@/i18n";
import { store } from "@/lib/state/store";
import { Pencil, type Pose } from "../brand/pencil";
import { Icon } from "../icons";
import { AskMenu } from "./ask-menu";
import { HoldButton } from "./hold-button";

/** A label on the edge of a block, with the pencil standing on it when it is his turn there. */
export function Marker({ pose, text, isNew }: { pose: Pose | null; text?: string; isNew?: boolean }) {
  return (
    <span className={`marker ${isNew ? "marker-new" : ""}`}>
      {pose ? <Pencil size={46} pose={pose} /> : null}
      {text ? <span className="tag">{text}</span> : null}
    </span>
  );
}

/** One piece of the CV that can be asked about, moved or removed: a job, a diploma, the summary... */
export function Block({ id, t, proposed, changed, name, pose, held, active, line, actions, onAsk, onPolish, moves, grip, children }: {
  id: string;
  t: Dictionary;
  proposed: boolean;
  changed: boolean;
  name: string;
  pose: Pose | null;
  /** It is being dragged. */
  held: boolean;
  /** The one in use, the only one with tools on a touch screen. */
  active: boolean;
  /** Where the line in use is: the tools go next to it. */
  line: number | null;
  /** What can be added to it or done with it, before the usual tools. */
  actions?: ReactNode;
  onAsk: (block: string, name: string) => void;
  onPolish: (block: string, name: string, text?: string) => void;
  moves: ReactNode;
  grip: ReactNode;
  children: ReactNode;
}) {
  // "experience.<id>", "custom.<id>.entries.<id>", or a block that is not in a list.
  const cut = id.lastIndexOf(".");
  const text = proposed ? t.sheet.proposed : changed ? t.sheet.changed : undefined;
  return (
    <div
      data-block={id}
      className={`block ${proposed ? "is-proposed" : ""} ${changed ? "is-changed" : ""} ${pose ? "has-mascot" : ""} ${held ? "is-held" : ""} ${active ? "is-active" : ""} ${line === null ? "" : "has-line"}`}
      style={line === null ? undefined : ({ "--line": `${line}px` } as CSSProperties)}
    >
      {text || pose ? <Marker pose={pose} text={text} isNew={changed && !proposed} /> : null}
      {grip}
      {children}
      <div className="block-tools" role="group" aria-label={t.margin.tools(name)}>
        {actions}
        <AskMenu t={t} block={id} name={name} onAsk={onAsk} onPolish={onPolish} />
        {moves}
        {cut > 0 ? (
          <HoldButton t={t} className="remove" label={t.sheet.removeItem(name)} onErase={() => store.removeItem(id.slice(0, cut), id.slice(cut + 1))}>
            <Icon name="trash" size={16} />
          </HoldButton>
        ) : null}
      </div>
    </div>
  );
}
