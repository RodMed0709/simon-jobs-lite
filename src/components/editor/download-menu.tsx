import { useEffect, useRef } from "react";
import type { Dictionary } from "@/i18n";
import { Icon } from "../icons";

type Props = {
  t: Dictionary;
  open: boolean;
  disabled: boolean;
  onToggle: () => void;
  onPick: (ext: "pdf" | "docx") => void;
  /** Missing while there is nothing to tell. */
  onReceipt?: () => void;
};

export function DownloadMenu({ t, open, disabled, onToggle, onPick, onReceipt }: Props) {
  const button = useRef<HTMLButtonElement>(null);

  // Off while the file is made, the button loses the focus: give it back unless it went somewhere else.
  const wasOff = useRef(disabled);
  useEffect(() => {
    if (wasOff.current && !disabled && document.activeElement === document.body) button.current?.focus({ preventScroll: true });
    wasOff.current = disabled;
  }, [disabled]);

  /** The menu is about to go away with the focus in it. */
  function pick(ext: "pdf" | "docx") {
    button.current?.focus();
    onPick(ext);
  }

  return (
    <div
      className="downloads"
      onKeyDown={(event) => {
        // The toolbar closes the menu.
        if (event.key === "Escape" && open) button.current?.focus();
      }}
    >
      <button
        ref={button}
        type="button"
        className="btn btn-main"
        aria-expanded={open}
        aria-controls="downloads"
        disabled={disabled}
        onClick={onToggle}
      >
        <Icon name="download" size={18} />
        <span>{t.sheet.download}</span>
      </button>
      {open ? (
        <div id="downloads" className="download-menu" role="group" aria-label={t.sheet.download}>
          <button type="button" className="btn btn-plain" autoFocus onClick={() => pick("pdf")}>{t.sheet.pdf}</button>
          <button type="button" className="btn btn-plain" onClick={() => pick("docx")}>{t.sheet.word}</button>
          {onReceipt ? <button type="button" className="link" onClick={onReceipt}>{t.receipt.open}</button> : null}
        </div>
      ) : null}
    </div>
  );
}
