import { useRef, useState } from "react";
import type { Dictionary } from "@/i18n";
import { MAX_CUSTOM_SECTIONS, type Cv } from "@/lib/cv/schema";
import { findSection, suggestedSections } from "@/lib/cv/sections";
import { store } from "@/lib/state/store";
import { AddButton } from "./add-button";
import { focusField } from "./editable";

/** So the last names are not left under the edge of the screen. */
const showWhole = (list: HTMLElement | null) => list?.scrollIntoView({ block: "nearest" });

/** At the end of the page: a section with a usual name, or a blank one to name. */
export function AddSection({ cv, t }: { cv: Cv; t: Dictionary }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  if (cv.custom.length >= MAX_CUSTOM_SECTIONS) return null;

  function create(title: string) {
    const made = store.addSection(title);
    setOpen(false);
    if (made) focusField(title ? `${made.section}.entries.${made.entry}` : `${made.section}.title`);
  }

  return (
    <div
      ref={box}
      className="add-section"
      onKeyDown={(event) => {
        if (event.key !== "Escape" || !open) return;
        setOpen(false);
        box.current?.querySelector("button")?.focus();
      }}
    >
      <AddButton open={open} onClick={() => setOpen(!open)}>{t.structure.add}</AddButton>
      {open ? (
        <div ref={showWhole} className="section-names" role="group" aria-label={t.structure.add}>
          {suggestedSections[cv.lang].filter((title) => !findSection(cv, title)).map((title) => (
            <button key={title} type="button" onClick={() => create(title)}>{title}</button>
          ))}
          <button type="button" onClick={() => create("")}>{t.structure.other}</button>
        </div>
      ) : null}
    </div>
  );
}
