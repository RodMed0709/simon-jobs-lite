"use client";

import { useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { dictionaries, type Dictionary } from "@/i18n";
import type { Flag } from "@/lib/cv/contracts";
import { sectionKeys, type Cv, type SectionKey } from "@/lib/cv/schema";
import { isProse, type ListSection } from "@/lib/state/paths";
import type { CvStyle } from "@/lib/export/styles";
import { store } from "@/lib/state/store";
import { Axolotl, type Pose } from "../brand/axolotl";
import { Icon } from "../icons";
import { Editable, focusField } from "./editable";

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

type Drag = { key: SectionKey; from: number; to: number; shift: number };

/** Height of a section while they are folded to be moved. Same value as --row in the CSS. */
const ROW = 52;

function add(section: ListSection) {
  const id = store.addItem(section);
  if (id) focusField(`${section}.${id}`);
}

const splitList = (text: string) =>
  text.split(",").map((item) => item.trim().slice(0, 80)).filter(Boolean).slice(0, 40);

export function Sheet({ cv, style, accent, t, flags, proposed, changed, helper, onAsk, onPolish }: Props) {
  const [drag, setDrag] = useState<Drag | null>(null);
  const [moved, setMoved] = useState("");
  const list = useRef<HTMLDivElement>(null);
  /** Pointer position, and where it was over the folded list when the drag began. */
  const grab = useRef({ y: 0, origin: 0 });

  const draggedKey = drag?.key;
  // Folding changes the page under the pointer: bring the grabbed section back to it before painting.
  useLayoutEffect(() => {
    if (!draggedKey || !list.current) return;
    const row = list.current.querySelector(`[data-section="${draggedKey}"]`);
    const pane = list.current.closest(".mat");
    if (!row || !pane) return;
    const center = () => row.getBoundingClientRect().top + ROW / 2;
    pane.scrollTop += center() - grab.current.y;
    grab.current.origin = grab.current.y;
  }, [draggedKey]);

  function move(key: SectionKey, to: number) {
    const order = cv.sectionOrder.filter((other) => other !== key);
    order.splice(to, 0, key);
    store.setOrder(order);
    setMoved(t.sheet.moved(t.sections[key], to + 1, order.length));
    requestAnimationFrame(() => {
      const handle = document.querySelector<HTMLElement>(`[data-section="${key}"] .grip`);
      handle?.focus({ preventScroll: true });
      handle?.scrollIntoView({ block: "center" });
    });
  }

  const grip = (key: SectionKey, index: number) => ({
    onPointerDown(event: PointerEvent<HTMLButtonElement>) {
      if (event.button !== 0) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      grab.current = { y: event.clientY, origin: event.clientY };
      setDrag({ key, from: index, to: index, shift: 0 });
    },
    onPointerMove(event: PointerEvent<HTMLButtonElement>) {
      if (!drag) return;
      const shift = event.clientY - grab.current.origin;
      const to = Math.max(0, Math.min(cv.sectionOrder.length - 1, Math.round(drag.from + shift / ROW)));
      setDrag({ ...drag, shift, to });
    },
    onPointerUp() {
      if (!drag) return;
      setDrag(null);
      if (drag.to !== drag.from) move(drag.key, drag.to);
    },
    onPointerCancel: () => setDrag(null),
    onKeyDown(event: KeyboardEvent) {
      const step = event.key === "ArrowUp" ? -1 : event.key === "ArrowDown" ? 1 : 0;
      if (event.key === "Escape") setDrag(null);
      if (!step) return;
      event.preventDefault();
      const to = index + step;
      if (to >= 0 && to < cv.sectionOrder.length) move(key, to);
    },
  });

  /** A field still being typed in is saved first, before its line changes place. */
  function shift(run: () => boolean, name: string, to: number, total: number, selector: string, down: boolean) {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    if (!run()) return;
    setMoved(t.sheet.moved(name, to + 1, total));
    requestAnimationFrame(() => {
      const spot = document.querySelector<HTMLElement>(selector);
      // Same direction again; at either end only the other button is left to press.
      const buttons = spot?.querySelectorAll<HTMLButtonElement>("button") ?? [];
      const same = buttons[down ? 1 : 0];
      (same?.disabled ? buttons[down ? 0 : 1] : same)?.focus({ preventScroll: true });
      spot?.scrollIntoView({ block: "nearest" });
    });
  }

  function moves(name: string, index: number, total: number, selector: (to: number) => string, run: (step: 1 | -1) => boolean) {
    if (total < 2) return null;
    return (
      <span className="moves">
        {([-1, 1] as const).map((step) => (
          <button
            key={step}
            type="button"
            disabled={index + step < 0 || index + step >= total}
            aria-label={step < 0 ? t.sheet.itemUp(name) : t.sheet.itemDown(name)}
            title={step < 0 ? t.sheet.itemUp(name) : t.sheet.itemDown(name)}
            onClick={() => shift(() => run(step), name, index + step, total, selector(index + step), step > 0)}
          >
            <Icon name={step < 0 ? "up" : "down"} size={16} />
          </button>
        ))}
      </span>
    );
  }

  function itemMoves(key: string, name: string) {
    const [section, id] = key.split(".");
    if (!id) return null;
    const list = cv[section as ListSection] as { id: string }[];
    return moves(name, list.findIndex((item) => item.id === id), list.length, () => `[data-block="${CSS.escape(key)}"] > .block-tools .moves`, (step) =>
      store.moveItem(section as ListSection, id, step),
    );
  }

  /** The others step aside while one is dragged; the real order changes on release. */
  function offset(index: number): CSSProperties | undefined {
    if (!drag) return undefined;
    if (index === drag.from) return { transform: `translateY(${drag.shift}px)` };
    const gap = index > drag.from && index <= drag.to ? -ROW : index < drag.from && index >= drag.to ? ROW : 0;
    return { transform: `translateY(${gap}px)` };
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
  /** Questions about short fields go under the lines they belong to. */
  const notes = (...paths: string[]) => <Questions flags={paths.flatMap(at)} t={t} />;
  const { person } = cv;

  const sections: Record<SectionKey, () => ReactNode> = {
    summary: () =>
      block(
        "summary",
        <>
          <Editable path="summary" value={cv.summary} label={t.fields.summary} hint={t.fieldSummaryHint} max={1500} multiline flags={at("summary")} />
          {notes("summary")}
        </>,
      ),

    experience: () =>
      cv.experience.map((item) => {
        const base = `experience.${item.id}`;
        return block(
          base,
          <>
            <div className="line">
              {field(`${base}.role`, item.role, "role", 160, "strong")}
              <span className="dates">
                {field(`${base}.start`, item.start, "start", 40)}
                <i>-</i>
                {field(`${base}.end`, item.end, "end", 40)}
              </span>
            </div>
            <div className="line line-sub">
              {field(`${base}.company`, item.company, "company", 160, "company")}
              {field(`${base}.location`, item.location, "location", 120)}
            </div>
            {notes(`${base}.role`, `${base}.start`, `${base}.end`, `${base}.company`, `${base}.location`)}
            <ul className="bullets">
              {item.bullets.map((bullet, i) => (
                <li key={i}>
                  <Editable path={`${base}.bullets.${i}`} value={bullet} label={t.fields.bullets} max={600} listItem flags={at(`${base}.bullets.${i}`)} />
                  {moves(
                    `${t.fields.bullets} ${i + 1}`,
                    i,
                    item.bullets.length,
                    (to) => `[data-block="${CSS.escape(base)}"] .bullets > li:nth-child(${to + 1}) .moves`,
                    (step) => store.moveLine(`${base}.bullets.${i}`, step),
                  )}
                  {notes(`${base}.bullets.${i}`)}
                </li>
              ))}
            </ul>
            <button
              type="button"
              className="polish"
              aria-label={t.sheet.polishOf(item.role || item.company || t.fields.role)}
              onClick={() => onPolish(base, item.role || item.company || t.fields.role)}
            >
              <Icon name="spark" size={16} />
              {t.sheet.polish}
            </button>
            {item.bullets.length < 12 ? (
              <button
                type="button"
                className="add add-small"
                onClick={() => {
                  const last = item.bullets.length;
                  if (store.addLine(`${base}.bullets`, last - 1)) focusField(`${base}.bullets.${last}`);
                }}
              >
                <Icon name="plus" size={14} />
                {t.sheet.addBullet}
              </button>
            ) : null}
          </>,
          item.role || item.company,
        );
      }),

    education: () =>
      cv.education.map((item) => {
        const base = `education.${item.id}`;
        return block(
          base,
          <>
            <div className="line">
              {field(`${base}.degree`, item.degree, "degree", 200, "strong")}
              <span className="dates">
                {field(`${base}.start`, item.start, "start", 40)}
                <i>-</i>
                {field(`${base}.end`, item.end, "end", 40)}
              </span>
            </div>
            <div className="line line-sub">{field(`${base}.school`, item.school, "school", 200, "company")}</div>
            <Editable path={`${base}.details`} value={item.details} label={t.fields.details} max={600} multiline flags={at(`${base}.details`)} />
            {notes(base)}
          </>,
          item.degree || item.school,
        );
      }),

    certifications: () =>
      cv.certifications.map((item) => {
        const base = `certifications.${item.id}`;
        return block(
          base,
          <>
            <div className="line">
              {field(`${base}.name`, item.name, "name", 200, "strong")}
              <span className="dates">{field(`${base}.date`, item.date, "date", 40)}</span>
            </div>
            <div className="line line-sub">{field(`${base}.issuer`, item.issuer, "issuer", 160)}</div>
            {notes(base)}
          </>,
          item.name,
        );
      }),

    skills: () =>
      cv.skills.map((item) => {
        const base = `skills.${item.id}`;
        return block(
          base,
          <>
            <div className="line line-pair">
              {field(`${base}.label`, item.label, "label", 80, "strong")}
              <Editable path={`${base}.items`} value={item.items.join(", ")} label={t.fields.items} max={3200} parse={splitList} flags={at(`${base}.items`)} />
            </div>
            {notes(base)}
          </>,
          item.label,
        );
      }),

    languages: () =>
      cv.languages.map((item) => {
        const base = `languages.${item.id}`;
        return block(
          base,
          <>
            <div className="line line-pair">
              {field(`${base}.name`, item.name, "name", 60, "strong")}
              {field(`${base}.level`, item.level, "level", 60)}
            </div>
            {notes(base)}
          </>,
          item.name,
        );
      }),
  };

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

      <div ref={list} className={`sections ${drag ? "is-sorting" : ""}`}>
        {cv.sectionOrder.map((key, index) => {
          const receives = proposed.includes(key) && key !== "summary";
          return (
            <section
              key={key}
              data-section={key}
              data-block={key === "summary" ? undefined : key}
              className={`section ${receives ? "is-proposed" : ""} ${drag?.key === key ? "is-dragged" : ""}`}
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
                {sections[key]()}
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

/** A label on the edge of a block, with the axolotl standing on it when it is his turn there. */
function Marker({ pose, text, isNew }: { pose: Pose | null; text?: string; isNew?: boolean }) {
  return (
    <span className={`marker ${isNew ? "marker-new" : ""}`}>
      {pose ? <Axolotl size={46} pose={pose} /> : null}
      {text ? <span className="tag">{text}</span> : null}
    </span>
  );
}

function Block({ id, t, proposed, changed, name, pose, onAsk, moves, children }: {
  id: string;
  t: Dictionary;
  proposed: boolean;
  changed: boolean;
  name?: string;
  pose: Pose | null;
  onAsk: Props["onAsk"];
  moves: ReactNode;
  children: ReactNode;
}) {
  const [section, itemId] = id.split(".");
  const called = name || t.sections[section];
  const text = proposed ? t.sheet.proposed : changed ? t.sheet.changed : undefined;
  return (
    <div data-block={id} className={`block ${proposed ? "is-proposed" : ""} ${changed ? "is-changed" : ""} ${pose ? "has-mascot" : ""}`}>
      {text || pose ? <Marker pose={pose} text={text} isNew={changed && !proposed} /> : null}
      {children}
      <div className="block-tools">
        <button type="button" className="ask" aria-label={t.sheet.ask(called)} title={t.sheet.ask(called)} onClick={() => onAsk(id, called)}>
          <Axolotl size={26} />
        </button>
        {moves}
        {itemId ? (
          <button
            type="button"
            className="remove"
            aria-label={t.sheet.removeItem(name ?? "")}
            title={t.sheet.removeItem(name ?? "")}
            onClick={() => store.removeItem(section as ListSection, itemId)}
          >
            <Icon name="cross" size={16} />
          </button>
        ) : null}
      </div>
    </div>
  );
}

function Questions({ flags, t }: { flags: Flag[]; t: Dictionary }) {
  return flags.map((flag) => (
    <div key={flag.id} className="question" data-flag>
      <p id={`flag-${flag.id}`}>
        <strong>{t.sheet.question}</strong> {t.sheet.unsupported(flag.value)}
      </p>
      <button type="button" className="btn btn-small btn-main" onClick={() => store.confirm(flag)}>{t.sheet.yes}</button>
      <button type="button" className="btn btn-small btn-plain" onClick={() => store.discard(flag)}>
        {isProse(flag.path) ? t.sheet.removeSentence : t.sheet.remove}
      </button>
    </div>
  ));
}
