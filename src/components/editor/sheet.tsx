"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import type { Dictionary } from "@/i18n";
import type { Flag } from "@/lib/cv/contracts";
import { itemDestinations } from "@/lib/cv/destinations";
import type { Cv, SectionRef } from "@/lib/cv/schema";
import { hiddenSections } from "@/lib/cv/sections";
import { changedTexts } from "@/lib/state/marks";
import { getAt } from "@/lib/state/paths";
import type { CvStyle } from "@/lib/export/styles";
import { store } from "@/lib/state/store";
import type { Pose } from "../brand/pencil";
import { Icon } from "../icons";
import { AddButton } from "./add-button";
import { AddSection } from "./add-section";
import { Block } from "./block";
import { DragGrip } from "./drag-grip";
import { Editable, focusField, JustChanged } from "./editable";
import { focusMoved, MoveTo } from "./move-to";
import { PhotoSlot } from "./photo-slot";
import { Moves } from "./moves";
import { Questions } from "./questions";
import { sectionNamer } from "./section-name";
import { SheetSection } from "./sheet-section";
import type { SheetKit } from "./sheet-sections";
import type { ShineKit } from "./shine";
import { useActive } from "./use-active";
import { useDrag } from "./use-drag";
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
  /** The CV before those changes. */
  before: Cv | null;
  /** Where the pencil stands on the page and what he is doing there. */
  helper: { block: string; pose: Pose } | null;
  /** Writing a line well, on the line itself. */
  shine: ShineKit;
  onAsk: (block: string, name: string) => void;
  onPolish: (block: string, name: string, text?: string) => void;
};

/** How long the marker stays over what changed. Same as in styles/page-tools.css. */
const MARKER_STAYS = 4000;

/** The CV on screen, where every text is also a field. The exported files have their own layout in lib/export. */
export function Sheet({ cv, style, accent, t, flags, proposed, changed, before, helper, shine, onAsk, onPolish }: Props) {
  /** The last move, for screen readers. */
  const [moved, setMoved] = useState("");
  const { list, dragged, slot, grip, move, offset } = useSectionOrder(cv, t, setMoved);
  const page = useRef<HTMLElement>(null);
  const { active, leaveLine, follow } = useActive();
  const { start, held, line, label } = useDrag(page, t, setMoved);

  const marks = useMemo(() => (before ? changedTexts(before, cv) : {}), [before, cv]);
  // The time starts when the page is seen: on a phone it may be behind its tab.
  useEffect(() => {
    if (changed.length === 0 || !page.current) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const watcher = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) timer ??= setTimeout(store.clearChanged, MARKER_STAYS);
    });
    watcher.observe(page.current);
    return () => {
      watcher.disconnect();
      clearTimeout(timer);
    };
  }, [changed]);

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
            focusMoved(id);
          }}
        />
      </Moves>
    );
  }

  function itemGrip(key: string, name: string) {
    const cut = key.lastIndexOf(".");
    const id = key.slice(cut + 1);
    if (cut < 0 || ((getAt(cv, key.slice(0, cut)) as unknown[]).length < 2 && itemDestinations(cv, id).length === 0)) return null;
    return <DragGrip t={t} thing={{ id, name }} onGrab={start} />;
  }

  const at = (path: string) => flags.filter((flag) => flag.path === path || flag.path.startsWith(`${path}.`));
  const field = (path: string, value: string, key: string, max: number, className = "") => (
    <Editable path={path} value={value} label={t.fields[key]} max={max} className={className} flags={at(path)} />
  );
  /** For a block with nothing written yet: its section, "custom.<id>" or a fixed one. */
  const blockName = (key: string) => nameOf(key.replace(/\.(?:entries\.)?[^.]+$/, ""));
  const block = (key: string, children: ReactNode, name?: string, actions?: ReactNode) => (
    <Block
      key={key}
      id={key}
      t={t}
      proposed={proposed.includes(key)}
      changed={changed[0] === key}
      name={name || blockName(key)}
      pose={helper?.block === key ? helper.pose : null}
      held={held?.line === undefined && held !== null && key.endsWith(`.${held.id}`)}
      active={active.block === key}
      line={active.block === key && active.line !== null ? active.at : null}
      actions={actions}
      grip={itemGrip(key, name || blockName(key))}
      onAsk={onAsk}
      onPolish={onPolish}
      moves={itemMoves(key, name || blockName(key))}
    >
      {children}
    </Block>
  );
  const notes = (...paths: string[]) => <Questions flags={paths.flatMap(at)} t={t} />;
  const kit: SheetKit = { t, at, field, block, notes, nameOf, announce: setMoved, onPolish, onGrab: start, held, active, leaveLine, shine };
  const { person } = cv;
  const hidden = hiddenSections(cv);

  return (
    <JustChanged value={marks}>
    <div className="page">
    <article ref={page} {...follow} className={`paper sheet sheet-${style} ${held ? "is-moving" : ""}`} style={{ "--accent": accent } as CSSProperties} aria-label={t.sheet.label}>
      {block(
        "person",
        <header className="sheet-head">
          {style === "photo" ? <PhotoSlot t={t} /> : null}
          {field("person.name", person.name, "name", 120, "cv-name")}
          {field("person.headline", person.headline, "headline", 160, "cv-headline")}
          <div className="contact">
            {field("person.email", person.email, "email", 160)}
            {field("person.phone", person.phone, "phone", 60)}
            {field("person.location", person.location, "location", 120)}
            {person.links.map((link, i) => (
              <Editable key={i} path={`person.links.${i}`} value={link} label={t.fields.links} max={200} listItem flags={at(`person.links.${i}`)} />
            ))}
          </div>
          {notes("person")}
        </header>,
        undefined,
        person.links.length < 6 ? (
          <AddButton
            onClick={() => {
              const last = store.linesAt("person.links");
              if (store.addLine("person.links", last - 1)) focusField(`person.links.${last}`);
            }}
          >
            {t.sheet.addLink}
          </AddButton>
        ) : null,
      )}

      <div ref={list} className={`sections ${dragged ? "is-sorting" : ""}`}>
        {slot ? <span className="drop-slot" style={slot} aria-hidden="true" /> : null}
        {cv.sectionOrder.map((key, index) => (
          <SheetSection
            key={key}
            cv={cv}
            section={key}
            index={index}
            kit={kit}
            proposed={proposed.includes(key)}
            changed={changed[0] === key}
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
      {line ? <span className="drop-line" style={line} aria-hidden="true" /> : null}
      {held ? <span ref={label} className="drag-name" aria-hidden="true">{held.name}</span> : null}
    </article>
    <div className="page-end">
      <AddSection cv={cv} t={t} />
      {hidden.length > 0 ? (
        <div className="hidden-sections" role="group" aria-label={t.sheet.bring}>
          <span aria-hidden="true">{t.sheet.bring}</span>
          {hidden.map((key) => (
            <button key={key} type="button" className="quiet" onClick={() => store.showSection(key)}>
              <Icon name="plus" size={14} />
              {nameOf(key)}
            </button>
          ))}
        </div>
      ) : null}
    </div>
    </div>
    </JustChanged>
  );
}
