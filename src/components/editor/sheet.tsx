"use client";

import { useState, type CSSProperties, type ReactNode } from "react";
import { dictionaries, type Dictionary } from "@/i18n";
import type { Flag } from "@/lib/cv/contracts";
import { sectionKeys, type Cv } from "@/lib/cv/schema";
import type { ListSection } from "@/lib/state/paths";
import type { CvStyle } from "@/lib/export/styles";
import { store } from "@/lib/state/store";
import type { Pose } from "../brand/axolotl";
import { Icon } from "../icons";
import { Block, Marker } from "./block";
import { Editable, focusField } from "./editable";
import { Moves } from "./moves";
import { Questions } from "./questions";
import { sectionContent, type SheetKit } from "./sheet-sections";
import { useSectionOrder } from "./use-section-order";

type Props = {
  cv: Cv;
  style: CvStyle;
  t: Dictionary;
  flags: Flag[];
  accent: string;
  /** Blocks an open proposal would touch. */
  proposed: string[];
  changed: string[];
  /** Where the axolotl stands on the page and what he is doing there. */
  helper: { block: string; pose: Pose } | null;
  onAsk: (block: string, name: string) => void;
  onPolish: (block: string, name: string) => void;
};

function add(section: ListSection) {
  const id = store.addItem(section);
  if (id) focusField(`${section}.${id}`);
}

/** The CV on screen, where every text is also a field. The exported files have their own layout in lib/export. */
export function Sheet({ cv, style, accent, t, flags, proposed, changed, helper, onAsk, onPolish }: Props) {
  /** The last move, for screen readers. */
  const [moved, setMoved] = useState("");
  const { list, dragged, grip, move, offset } = useSectionOrder(cv, t, setMoved);

  function itemMoves(key: string, name: string) {
    const [section, id] = key.split(".");
    if (!id) return null;
    const items = cv[section as ListSection] as { id: string }[];
    return (
      <Moves
        t={t}
        name={name}
        index={items.findIndex((item) => item.id === id)}
        total={items.length}
        selector={() => `[data-block="${CSS.escape(key)}"] > .block-tools .moves`}
        run={(step) => store.moveItem(section as ListSection, id, step)}
        announce={setMoved}
      />
    );
  }

  const at = (path: string) => flags.filter((flag) => flag.path === path || flag.path.startsWith(`${path}.`));
  const field = (path: string, value: string, key: string, max: number, className = "") => (
    <Editable path={path} value={value} label={t.fields[key]} max={max} className={className} flags={at(path)} />
  );
  const block = (key: string, children: ReactNode, name?: string) => (
    <Block
      key={key}
      id={key}
      t={t}
      proposed={proposed.includes(key)}
      changed={changed.includes(key)}
      name={name}
      pose={helper?.block === key ? helper.pose : null}
      onAsk={onAsk}
      moves={itemMoves(key, name || t.sections[key.split(".")[0]])}
    >
      {children}
    </Block>
  );
  const notes = (...paths: string[]) => <Questions flags={paths.flatMap(at)} t={t} />;
  const kit: SheetKit = { t, at, field, block, notes, announce: setMoved, onPolish };
  const { person } = cv;
  const hidden = sectionKeys.filter((key) => !cv.sectionOrder.includes(key));

  return (
    <article className={`paper sheet sheet-${style}`} style={{ "--accent": accent } as CSSProperties} aria-label={t.sheet.label}>
      {block(
        "person",
        <header className="sheet-head">
          {field("person.name", person.name, "name", 120, "cv-name")}
          {field("person.headline", person.headline, "headline", 160, "cv-headline")}
          <div className="contact">
            {field("person.email", person.email, "email", 160)}
            {field("person.phone", person.phone, "phone", 60)}
            {field("person.location", person.location, "location", 120)}
            {person.links.map((link, i) => (
              <Editable key={i} path={`person.links.${i}`} value={link} label={t.fields.links} max={200} listItem flags={at(`person.links.${i}`)} />
            ))}
            {person.links.length < 6 ? (
              <button
                type="button"
                className="add add-small"
                onClick={() => {
                  const last = person.links.length;
                  if (store.addLine("person.links", last - 1)) focusField(`person.links.${last}`);
                }}
              >
                <Icon name="plus" size={14} />
                {t.sheet.addLink}
              </button>
            ) : null}
          </div>
          {notes("person")}
        </header>,
      )}

      <div ref={list} className={`sections ${dragged ? "is-sorting" : ""}`}>
        {cv.sectionOrder.map((key, index) => {
          const receives = proposed.includes(key) && key !== "summary";
          return (
            <section
              key={key}
              data-section={key}
              data-block={key === "summary" ? undefined : key}
              className={`section ${receives ? "is-proposed" : ""} ${dragged === key ? "is-dragged" : ""}`}
              style={offset(index)}
              aria-label={t.sections[key]}
            >
              <div className="section-head">
                <button type="button" className="grip" aria-label={t.sheet.move(t.sections[key])} aria-describedby="grip-hint" title={t.sheet.moveHint} {...grip(key, index)}>
                  <Icon name="grip" size={20} />
                </button>
                <h2 className="h2">{dictionaries[cv.lang].headings[key]}</h2>
                {receives ? <Marker pose={helper?.block === key ? helper.pose : null} text={t.sheet.proposedAdd} /> : null}
                <div className="steps">
                  <button type="button" disabled={index === 0} aria-label={t.sheet.moveUp(t.sections[key])} onClick={() => move(key, index - 1)}>
                    <Icon name="up" size={20} />
                  </button>
                  <button type="button" disabled={index === cv.sectionOrder.length - 1} aria-label={t.sheet.moveDown(t.sections[key])} onClick={() => move(key, index + 1)}>
                    <Icon name="down" size={20} />
                  </button>
                </div>
              </div>
              <div className="section-body">
                {sectionContent[key](cv, kit)}
                {key !== "summary" ? (
                  <button type="button" className="add" onClick={() => add(key)}>
                    <Icon name="plus" size={16} />
                    {t.add[key]}
                  </button>
                ) : null}
              </div>
            </section>
          );
        })}
      </div>
      <p id="grip-hint" hidden>{t.sheet.moveHint}</p>
      <p className="sr" role="status">{moved}</p>

      {hidden.length > 0 ? (
        <p className="hidden-sections">
          {t.sheet.bring}
          {hidden.map((key) => (
            <button key={key} type="button" className="add add-small" onClick={() => store.showSection(key)}>
              <Icon name="plus" size={14} />
              {t.sections[key]}
            </button>
          ))}
        </p>
      ) : null}
    </article>
  );
}
