import type { Dictionary } from "@/i18n";
import { Icon } from "../icons";

type Props = {
  t: Dictionary;
  open: boolean;
  disabled: boolean;
  onToggle: () => void;
  onPick: (ext: "pdf" | "docx") => void;
};

export function DownloadMenu({ t, open, disabled, onToggle, onPick }: Props) {
  return (
    <div className="downloads">
      <button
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
          <button type="button" className="btn btn-plain" autoFocus onClick={() => onPick("pdf")}>{t.sheet.pdf}</button>
          <button type="button" className="btn btn-plain" onClick={() => onPick("docx")}>{t.sheet.word}</button>
        </div>
      ) : null}
    </div>
  );
}
