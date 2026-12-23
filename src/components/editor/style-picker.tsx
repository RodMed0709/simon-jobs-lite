import { useState } from "react";
import type { Dictionary } from "@/i18n";
import { cvAccents, cvStyles, usesAccent, type CvStyle } from "@/lib/export/styles";
import type { Doc } from "@/lib/state/doc";
import { store } from "@/lib/state/store";
import { usePhoto } from "../hooks";
import { Icon } from "../icons";
import { Miniature } from "./miniature";

/** The person's own CV in each style, when to use it, and the colours of the styles that use one. */
export function StylePicker({ doc, t, open }: { doc: Doc; t: Dictionary; open: boolean }) {
  const { photo } = usePhoto();
  /** The one under the pointer or with the focus; if none, the text is about the one in use. */
  const [looking, setLooking] = useState<CvStyle | null>(null);

  // Only offered: the order of the sections belongs to the person.
  const { sectionOrder, skills } = doc.cv;
  const top = sectionOrder[0] === "summary" ? 1 : 0;
  const lowSkills = doc.style === "tech" && !looking && skills.length > 0 && sectionOrder.indexOf("skills") > top;

  function raiseSkills() {
    const rest = sectionOrder.filter((key) => key !== "skills");
    store.setOrder([...rest.slice(0, top), "skills", ...rest.slice(top)]);
  }

  return (
    <div id="styles" className={`styles ${open ? "is-open" : ""}`} role="group" aria-label={t.sheet.style}>
      {cvStyles.map((style) => (
        <button
          key={style}
          type="button"
          className="style"
          aria-pressed={doc.style === style}
          aria-describedby="style-why"
          onClick={() => {
            store.setStyle(style);
            setLooking(null);
          }}
          onPointerEnter={(event) => {
            if (event.pointerType === "mouse") setLooking(style);
          }}
          onPointerLeave={() => setLooking(null)}
          onFocus={() => setLooking(style)}
          onBlur={() => setLooking(null)}
        >
          <Miniature cv={doc.cv} style={style} accent={doc.accent} picture={photo?.picture} />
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
      <p className="style-why" id="style-why">
        {lowSkills ? t.templates.skillsFirst : t.templates.why[looking ?? doc.style]}
        {lowSkills ? <button type="button" className="link" onClick={raiseSkills}>{t.templates.skillsMove}</button> : null}
      </p>
    </div>
  );
}
