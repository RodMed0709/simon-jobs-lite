import type { Dictionary } from "@/i18n";
import { cvAccents, cvStyles, usesAccent } from "@/lib/export/styles";
import type { Doc } from "@/lib/state/doc";
import { store } from "@/lib/state/store";
import { Icon } from "../icons";
import { Miniature } from "./miniature";

/** The person's own CV in each style, and the colours of the styles that use one. */
export function StylePicker({ doc, t, open }: { doc: Doc; t: Dictionary; open: boolean }) {
  return (
    <div id="styles" className={`styles ${open ? "is-open" : ""}`} role="group" aria-label={t.sheet.style}>
      {cvStyles.map((style) => (
        <button key={style} type="button" className="style" aria-pressed={doc.style === style} onClick={() => store.setStyle(style)}>
          <Miniature cv={doc.cv} style={style} accent={doc.accent} />
          {t.sheet.styles[style]}
        </button>
      ))}
      {usesAccent(doc.style) ? (
        <div className="accents" role="group" aria-label={t.sheet.accent}>
          {cvAccents.map((accent, i) => (
            <button
              key={accent}
              type="button"
              aria-pressed={doc.accent === accent}
              aria-label={t.sheet.accents[i]}
              title={t.sheet.accents[i]}
              style={{ background: accent }}
              onClick={() => store.setAccent(accent)}
            >
              {doc.accent === accent ? <Icon name="check" /> : null}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
