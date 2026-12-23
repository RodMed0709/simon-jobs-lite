import type { ButtonHTMLAttributes, CSSProperties } from "react";
import type { Cv, SectionRef } from "@/lib/cv/schema";
import { customOf, defaultHeadings, isFixed } from "@/lib/cv/sections";
import { itemsOf } from "@/lib/cv/structure";
import { store } from "@/lib/state/store";
import type { Pose } from "../brand/pencil";
import { Icon } from "../icons";
import { AddButton } from "./add-button";
import { Marker } from "./block";
import { Editable, focusField } from "./editable";
import { HoldButton } from "./hold-button";
import { customContent, sectionContent, type SheetKit } from "./sheet-sections";

type Props = {
  cv: Cv;
  section: SectionRef;
  index: number;
  kit: SheetKit;
  /** An open proposal would add to it or change it. */
  proposed: boolean;
  changed: boolean;
  pose: Pose | null;
  dragged: boolean;
  style?: CSSProperties;
  grip: ButtonHTMLAttributes<HTMLButtonElement>;
  onMove: (to: number) => void;
};

/** One section of the page: its title, the ways to move it, what it holds and what can be done with it. */
export function SheetSection({ cv, section, index, kit, proposed, changed, pose, dragged, style, grip, onMove }: Props) {
  const { t } = kit;
  const name = kit.nameOf(section);
  const custom = customOf(cv, section);
  const path = isFixed(section) ? `headings.${section}` : `${section}.title`;
  // The summary is a block itself and carries its own marks.
  const isBlock = section === "summary";
  const isEmpty = !isBlock && itemsOf(cv, section).length === 0;
  const text = isBlock ? undefined : proposed ? t.sheet.proposed : changed ? t.sheet.changed : undefined;

  return (
    <section
      data-section={section}
      data-block={isBlock ? undefined : section}
      className={`section ${proposed && !isBlock ? "is-proposed" : ""} ${dragged ? "is-dragged" : ""} ${isEmpty ? "is-empty" : ""} ${kit.active.section === section ? "is-active" : ""}`}
      style={style}
      aria-label={name}
    >
      <div className={`section-head ${changed && !isBlock ? "is-changed" : ""}`}>
        <button type="button" className="grip" aria-label={t.sheet.move(name)} aria-describedby="grip-hint" title={t.sheet.moveHint} {...grip}>
          <Icon name="grip" size={20} />
        </button>
        <h2 className="h2">
          <Title path={path} section={section} cv={cv} kit={kit} />
        </h2>
        {text ? <Marker pose={pose} text={text} isNew={changed && !proposed} /> : null}
        <div className="steps">
          <button type="button" disabled={index === 0} aria-label={t.sheet.moveUp(name)} onClick={() => onMove(index - 1)}>
            <Icon name="up" size={20} />
          </button>
          <button type="button" disabled={index === cv.sectionOrder.length - 1} aria-label={t.sheet.moveDown(name)} onClick={() => onMove(index + 1)}>
            <Icon name="down" size={20} />
          </button>
        </div>
      </div>
      <div className="section-body">
        {kit.notes(path)}
        {isFixed(section) ? sectionContent[section](cv, kit) : custom ? customContent(cv, custom, kit) : null}
        <div className="section-tools" role="group" aria-label={t.margin.tools(name)}>
          {section !== "summary" ? (
            <AddButton
              onClick={() => {
                const id = store.addItem(section);
                if (id) focusField(isFixed(section) ? `${section}.${id}` : `${section}.entries.${id}`);
              }}
            >
              {isFixed(section) ? t.add[section] : t.structure.addEntry}
            </AddButton>
          ) : null}
          <button type="button" className="quiet" aria-label={t.structure.hideOf(name)} onClick={() => store.hideSection(section)}>
            {t.structure.hide}
          </button>
          {custom ? (
            <HoldButton t={t} className="quiet" label={t.structure.removeOf(name)} onErase={() => store.removeSection(section)}>
              {t.structure.remove}
            </HoldButton>
          ) : null}
        </div>
      </div>
    </section>
  );
}

/** The title is also a field. A fixed section left blank goes back to its usual title. */
function Title({ path, section, cv, kit }: { path: string; section: SectionRef; cv: Cv; kit: SheetKit }) {
  const usual = isFixed(section) ? defaultHeadings[cv.lang][section] : "";
  const value = isFixed(section) ? (cv.headings[section] ?? usual) : (customOf(cv, section)?.title ?? "");
  return (
    <Editable
      path={path}
      value={value}
      label={kit.t.fields.sectionTitle}
      hint={usual || undefined}
      max={80}
      flags={kit.at(path)}
      onSave={isFixed(section) ? (text) => store.renameSection(section, text === usual ? "" : text) : undefined}
    />
  );
}
