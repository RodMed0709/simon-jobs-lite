"use client";

import { useState, type CSSProperties, type ReactNode } from "react";
import type { Dictionary } from "@/i18n";
import type { Flag } from "@/lib/cv/contracts";
import { itemDestinations } from "@/lib/cv/destinations";
import type { Cv, SectionRef } from "@/lib/cv/schema";
import { hiddenSections, listOf } from "@/lib/cv/sections";
import { getAt } from "@/lib/state/paths";
import type { CvStyle } from "@/lib/export/styles";
import { store } from "@/lib/state/store";
import type { Pose } from "../brand/pencil";
import { Icon } from "../icons";
import { AddSection } from "./add-section";
import { Block } from "./block";
import { Editable, focusField } from "./editable";
import { MoveTo } from "./move-to";
import { Moves } from "./moves";
import { Questions } from "./questions";
import { sectionNamer } from "./section-name";
import { SheetSection } from "./sheet-section";
import type { SheetKit } from "./sheet-sections";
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
  /** Where the pencil stands on the page and what he is doing there. */
  helper: { block: string; pose: Pose } | null;
  onAsk: (block: string, name: string) => void;
  onPolish: (block: string, name: string) => void;
};

/** The CV on screen, where every text is also a field. The exported files have their own layout in lib/export. */
export function Sheet({ cv, style, accent, t, flags, proposed, changed, helper, onAsk, onPolish }: Props) {
  /** The last move, for screen readers. */
  const [moved, setMoved] = useState("");
  const { list, dragged, grip, move, offset } = useSectionOrder(cv, t, setMoved);

  const named = sectionNamer(t);
  const nameOf = (ref: string) => named(ref, cv);

  function itemMoves(key: string, name: string) {
    const cut = key.lastIndexOf(".");
    if (cut < 0) return null;
    const [path, id] = [key.slice(0, cut), key.slice(cut + 1)];
    const items = getAt(cv, path) as { id: string }[];
    return (
      <Moves
        t={t}
        name={name}
        index={items.findIndex((item) => item.id === id)}
        total={items.length}
        selector={() => `[data-block="${CSS.escape(key)}"] > .block-tools .moves`}
        run={(step) => store.moveItem(path, id, step)}
        announce={setMoved}
      >
        <MoveTo
          label={t.structure.moveOther(name)}
          title={t.structure.moveTo}
          places={itemDestinations(cv, id).map((ref) => ({ key: ref, name: nameOf(ref) }))}
          onPick={(ref) => {
            if (!store.moveItemTo(id, ref as SectionRef)) return;
            setMoved(t.structure.movedTo(name, nameOf(ref)));
            // Its old place is gone, and the focus with it.
            requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-block="${CSS.escape(`${listOf(ref as SectionRef)}.${id}`)}"] .ask`)?.focus());
          }}
        />
      </Moves>
    );
  }

  const at = (path: string) => flags.filter((flag) => flag.path === path || flag.path.startsWith(`${path}.`));
  const field = (path: string, value: string, key: string, max: number, className = "") => (
    <Editable path={path} value={value} label={t.fields[key]} max={max} className={className} flags={at(path)} />
  );
  /** For a block with nothing written yet: its section, "custom.<id>" or a fixed one. */
  const blockName = (key: string) => nameOf(key.replace(/\.(?:entries\.)?[^.]+$/, ""));
  const block = (key: string, children: ReactNode, name?: string) => (
    <Block
      key={key}
      id={key}
      t={t}
      proposed={proposed.includes(key)}
      changed={changed.includes(key)}
      name={name || blockName(key)}
      pose={helper?.block === key ? helper.pose : null}
      onAsk={onAsk}
      moves={itemMoves(key, name || blockName(key))}
    >
      {children}
    </Block>
  );
  const notes = (...paths: string[]) => <Questions flags={paths.flatMap(at)} t={t} />;
  const kit: SheetKit = { t, at, field, block, notes, nameOf, announce: setMoved, onPolish };
  const { person } = cv;
  const hidden = hiddenSections(cv);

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
        {cv.sectionOrder.map((key, index) => (
          <SheetSection
            key={key}
            cv={cv}
            section={key}
            index={index}
            kit={kit}
            proposed={proposed.includes(key)}
            changed={changed.includes(key)}
            pose={helper?.block === key ? helper.pose : null}
            dragged={dragged === key}
            style={offset(index)}
            grip={grip(key, index)}
            onMove={(to) => move(key, to)}
          />
        ))}
      </div>
      <p id="grip-hint" hidden>{t.sheet.moveHint}</p>
      <p className="sr" role="status">{moved}</p>

      {hidden.length > 0 ? (
        <p className="hidden-sections">
          {t.sheet.bring}
          {hidden.map((key) => (
            <button key={key} type="button" className="add add-small" onClick={() => store.showSection(key)}>
              <Icon name="plus" size={14} />
              {nameOf(key)}
            </button>
          ))}
        </p>
      ) : null}
      <AddSection cv={cv} t={t} />
    </article>
  );
}
