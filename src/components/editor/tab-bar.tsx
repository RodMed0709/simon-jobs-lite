import type { Dictionary } from "@/i18n";
import { Icon } from "../icons";
import type { Panel } from "./toolbar";

export type Tab = "chat" | "cv";

type Props = {
  t: Dictionary;
  tab: Tab;
  panel: Panel;
  /** Facts waiting for an answer on the page. */
  toCheck: number;
  onTab: (tab: Tab) => void;
  onStyles: () => void;
};

/** Bottom bar of narrow screens, where the chat and the page take turns. */
export function TabBar({ t, tab, panel, toCheck, onTab, onStyles }: Props) {
  return (
    <nav className="bar" aria-label={t.sheet.label}>
      {(["chat", "cv"] as const).map((name) => (
        <button
          key={name}
          type="button"
          aria-pressed={tab === name && panel !== "style"}
          onClick={() => onTab(name)}
        >
          <Icon name={name === "chat" ? "chat" : "page"} size={22} />
          {name === "chat" ? t.editor.chatTab : t.editor.cvTab}
          {name === "cv" && toCheck > 0 ? <b aria-label={t.editor.toCheck(toCheck)}>{toCheck}</b> : null}
        </button>
      ))}
      <button
        type="button"
        aria-expanded={panel === "style"}
        aria-controls="styles"
        onClick={onStyles}
      >
        <Icon name="spark" size={22} />
        {t.sheet.style}
      </button>
    </nav>
  );
}
