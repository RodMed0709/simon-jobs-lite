import { useRef } from "react";
import type { Dictionary } from "@/i18n";
import { isLimit } from "@/lib/state/chat";
import { Pencil } from "../brand/pencil";
import { Icon } from "../icons";
import type { useImport } from "./use-import";

type Props = {
  t: Dictionary;
  upload: ReturnType<typeof useImport>;
  /** A file is being dragged over the page. */
  over: boolean;
  onFile: (file: File) => void;
};

/** The sheet of paper where the file goes, and what happens to it. */
export function DropZone({ t, upload: { stage, busy, problem, cancel }, over, onFile }: Props) {
  const picker = useRef<HTMLInputElement>(null);
  return (
    <div className="drop-stage">
      <div className={`paper drop ${over ? "is-over" : ""}`} aria-busy={busy}>
        <Pencil className="drop-mascot" size={190} pose={busy ? "write" : over ? "think" : "wave"} />
        <div className="drop-lines" aria-hidden="true">
          <i /><i /><i /><i />
        </div>
        {busy ? (
          <>
            <p className="drop-title" role="status">{stage === "reading" ? t.home.reading : t.home.sorting}</p>
            <span className="scribble" aria-hidden="true" />
            <button type="button" className="btn btn-plain" onClick={cancel}>{t.cancel}</button>
          </>
        ) : (
          // The whole area opens the picker; the button inside is what the keyboard and screen readers use.
          <div className="drop-area" onClick={() => picker.current?.click()}>
            <p className="drop-title">{t.home.drop}</p>
            <button type="button" className="btn btn-main btn-upload">
              <Icon name="upload" size={26} /> {t.home.choose}
            </button>
            <p className="drop-hint">{t.home.dropHint}</p>
          </div>
        )}
        <input
          ref={picker}
          type="file"
          hidden
          aria-label={t.home.choose}
          accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) onFile(file);
          }}
        />
        {problem ? (
          <div className="problem" role="alert">
            <p>{problem.kind === "file" ? t.importErrors[problem.code] : t.apiErrors[problem.code]}</p>
            {isLimit(problem.code) ? <p>{t.importLimitHelp}</p> : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}
