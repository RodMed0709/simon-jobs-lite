import type { ReactNode } from "react";
import type { Dictionary } from "@/i18n";
import type { Flag } from "@/lib/cv/contracts";
import type { Cv, SectionKey } from "@/lib/cv/schema";
import { store } from "@/lib/state/store";
import { Icon } from "../icons";
import { Editable, focusField } from "./editable";
import { Moves } from "./moves";

/** The pieces that sheet.tsx lends to every section, already tied to the open CV. */
export type SheetKit = {
  t: Dictionary;
  /** Facts without a source at a path or under it. */
  at: (path: string) => Flag[];
  field: (path: string, value: string, key: string, max: number, className?: string) => ReactNode;
  block: (key: string, children: ReactNode, name?: string) => ReactNode;
  /** Questions about short fields go under the lines they belong to. */
  notes: (...paths: string[]) => ReactNode;
  announce: (text: string) => void;
  onPolish: (block: string, name: string) => void;
};

const splitList = (text: string) =>
  text.split(",").map((item) => item.trim().slice(0, 80)).filter(Boolean).slice(0, 40);

/** What goes inside each section of the page. */
export const sectionContent: Record<SectionKey, (cv: Cv, kit: SheetKit) => ReactNode> = {
  summary: (cv, { t, at, block, notes }) =>
    block(
      "summary",
      <>
        <Editable path="summary" value={cv.summary} label={t.fields.summary} hint={t.fieldSummaryHint} max={1500} multiline flags={at("summary")} />
        {notes("summary")}
      </>,
    ),

  experience: (cv, { t, at, field, block, notes, onPolish, announce }) =>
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
                <Moves
                  t={t}
                  name={`${t.fields.bullets} ${i + 1}`}
                  index={i}
                  total={item.bullets.length}
                  selector={(to) => `[data-block="${CSS.escape(base)}"] .bullets > li:nth-child(${to + 1}) .moves`}
                  run={(step) => store.moveLine(`${base}.bullets.${i}`, step)}
                  announce={announce}
                />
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

  education: (cv, { t, at, field, block, notes }) =>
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

  certifications: (cv, { field, block, notes }) =>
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

  skills: (cv, { t, at, field, block, notes }) =>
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

  languages: (cv, { field, block, notes }) =>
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
