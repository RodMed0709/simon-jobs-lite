import type { Dictionary } from "@/i18n";
import { store } from "@/lib/state/store";

/** Lines of the uploaded file that did not fit in the CV, so nothing goes missing in silence. */
export function OmittedLines({ lines, t, disabled, onAdd }: { lines: string[]; t: Dictionary; disabled: boolean; onAdd: (line: string) => void }) {
  return (
    <div className="omitted">
      <p>{t.chat.omitted}</p>
      <ul>
        {lines.map((line) => (
          <li key={line}>
            <span>{line}</span>
            <button
              type="button"
              className="link"
              disabled={disabled}
              aria-label={t.chat.omittedAddLabel(line)}
              onClick={() => {
                store.dismissOmitted(line);
                onAdd(line);
              }}
            >
              {t.chat.omittedAdd}
            </button>
          </li>
        ))}
      </ul>
      <button type="button" className="btn btn-small btn-plain" onClick={() => store.dismissOmitted()}>{t.chat.omittedDone}</button>
    </div>
  );
}
