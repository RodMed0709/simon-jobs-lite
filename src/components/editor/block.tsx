import type { ReactNode } from "react";
import type { Dictionary } from "@/i18n";
import type { ListSection } from "@/lib/state/paths";
import { store } from "@/lib/state/store";
import { Axolotl, type Pose } from "../brand/axolotl";
import { Icon } from "../icons";

/** A label on the edge of a block, with the axolotl standing on it when it is his turn there. */
export function Marker({ pose, text, isNew }: { pose: Pose | null; text?: string; isNew?: boolean }) {
  return (
    <span className={`marker ${isNew ? "marker-new" : ""}`}>
      {pose ? <Axolotl size={46} pose={pose} /> : null}
      {text ? <span className="tag">{text}</span> : null}
    </span>
  );
}

/** One piece of the CV that can be asked about, moved or removed: a job, a diploma, the summary... */
export function Block({ id, t, proposed, changed, name, pose, onAsk, moves, children }: {
  id: string;
  t: Dictionary;
  proposed: boolean;
  changed: boolean;
  name?: string;
  pose: Pose | null;
  onAsk: (block: string, name: string) => void;
  moves: ReactNode;
  children: ReactNode;
}) {
  const [section, itemId] = id.split(".");
  const called = name || t.sections[section];
  const text = proposed ? t.sheet.proposed : changed ? t.sheet.changed : undefined;
  return (
    <div data-block={id} className={`block ${proposed ? "is-proposed" : ""} ${changed ? "is-changed" : ""} ${pose ? "has-mascot" : ""}`}>
      {text || pose ? <Marker pose={pose} text={text} isNew={changed && !proposed} /> : null}
      {children}
      <div className="block-tools">
        <button type="button" className="ask" aria-label={t.sheet.ask(called)} title={t.sheet.ask(called)} onClick={() => onAsk(id, called)}>
          <Axolotl size={26} />
        </button>
        {moves}
        {itemId ? (
          <button
            type="button"
            className="remove"
            aria-label={t.sheet.removeItem(name ?? "")}
            title={t.sheet.removeItem(name ?? "")}
            onClick={() => store.removeItem(section as ListSection, itemId)}
          >
            <Icon name="cross" size={16} />
          </button>
        ) : null}
      </div>
    </div>
  );
}
