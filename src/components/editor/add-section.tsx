import { useRef, useState } from "react";
import type { Dictionary } from "@/i18n";
import { MAX_CUSTOM_SECTIONS, type Cv } from "@/lib/cv/schema";
import { findSection, suggestedSections } from "@/lib/cv/sections";
import { store } from "@/lib/state/store";
import { Icon } from "../icons";
import { focusField } from "./editable";

/** At the end of the page: a section with a usual name, or a blank one to name. */
export function AddSection({ cv, t }: { cv: Cv; t: Dictionary }) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  if (cv.custom.length >= MAX_CUSTOM_SECTIONS) return null;

  function create(title: string) {
    const made = store.addSection(title);
    setOpen(false);
    if (made) focusField(title ? `${made.section}.entries.${made.entry}` : `${made.section}.title`);
  }

  return (
    <div
      className="add-section"
      onKeyDown={(event) => {
        if (event.key !== "Escape" || !open) return;
        setOpen(false);
        button.current?.focus();
      }}
    >
      <button ref={button} type="button" className="add" aria-expanded={open} onClick={() => setOpen(!open)}>
        <Icon name="plus" size={16} />
        {t.structure.add}
      </button>
      {open ? (
        <div role="group" aria-label={t.structure.add}>
          {suggestedSections[cv.lang].filter((title) => !findSection(cv, title)).map((title) => (
            <button key={title} type="button" className="add add-small" onClick={() => create(title)}>{title}</button>
          ))}
          <button type="button" className="add add-small" onClick={() => create("")}>{t.structure.other}</button>
        </div>
      ) : null}
    </div>
  );
}
