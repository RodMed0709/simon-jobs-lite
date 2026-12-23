import type { Dictionary } from "@/i18n";
import { Icon } from "../icons";
import { MenuButton } from "./menu-button";

type Props = {
  t: Dictionary;
  block: string;
  name: string;
  /** Leaves the box of the chat ready to write about the block. */
  onAsk: (block: string, name: string) => void;
  /** Sends a message about the block. Without `text` it asks for better wording. */
  onPolish: (block: string, name: string, text?: string) => void;
};

/** What the pencil can do with one block of the page. */
export function AskMenu({ t, block, name, onAsk, onPolish }: Props) {
  const hasLines = /^experience\.|\.entries\./.test(block);
  const send = (key: string, label: string, text?: string) => ({ key, name: label, run: () => onPolish(block, name, text) });
  return (
    <MenuButton
      className="ask"
      label={t.sheet.ask(name)}
      heading={t.page.askTitle}
      items={[
        send("improve", t.chat.improve),
        ...(hasLines || block === "summary" ? [send("shorter", t.page.shorter, t.page.shorterText)] : []),
        hasLines ? send("achievement", t.page.achievement, t.page.achievementText) : send("missing", t.chat.missing, t.chat.missingText),
        { key: "other", name: t.page.other, run: () => onAsk(block, name) },
      ]}
    >
      <Icon name="chat" size={16} />
      <span className="ask-label" aria-hidden="true">{t.sheet.askShort}</span>
    </MenuButton>
  );
}
