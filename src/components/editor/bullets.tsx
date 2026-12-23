import type { ReactNode } from "react";
import type { Cv } from "@/lib/cv/schema";
import { bulletDestinations } from "@/lib/cv/destinations";
import { store } from "@/lib/state/store";
import { Icon } from "../icons";
import { Editable, focusField } from "./editable";
import { DragGrip } from "./drag-grip";
import { focusMoved, MoveTo } from "./move-to";
import { Moves } from "./moves";
import type { SheetKit } from "./sheet-sections";

/** The lines under a job or an entry. `base` is its path, and `children` goes before the button that adds a line. */
export function Bullets({ cv, base, id, bullets, kit, children }: { cv: Cv; base: string; id: string; bullets: string[]; kit: SheetKit; children?: ReactNode }) {
  const { t, at, notes, announce, nameOf, held, onGrab } = kit;
  const { items, sections } = bulletDestinations(cv, id);
  const places = [...items.map((item) => ({ key: item.id, name: item.name })), ...sections.map((ref) => ({ key: ref, name: nameOf(ref) }))];

  return (
    <>
      <ul className="bullets">
        {bullets.map((bullet, i) => {
          const name = `${t.fields.bullets} ${i + 1}`;
          return (
            <li key={i} className={held?.id === id && held.line === i ? "is-held" : undefined}>
              {bullets.length > 1 || places.length > 0 ? <DragGrip t={t} thing={{ id, name: bullet || name, line: i }} onGrab={onGrab} /> : null}
              <Editable path={`${base}.bullets.${i}`} value={bullet} label={t.fields.bullets} max={600} listItem flags={at(`${base}.bullets.${i}`)} />
              <Moves
                t={t}
                name={name}
                index={i}
                total={bullets.length}
                selector={(to) => `[data-block="${CSS.escape(base)}"] .bullets > li:nth-child(${to + 1}) .moves`}
                run={(step) => store.moveLine(`${base}.bullets.${i}`, step)}
                announce={announce}
              >
                {bullet ? (
                  <MoveTo
                    label={t.structure.moveOther(name)}
                    title={t.structure.moveTo}
                    places={places}
                    onPick={(key) => {
                      if (!store.moveBulletTo(id, bullet, key)) return;
                      announce(t.structure.movedTo(name, places.find((place) => place.key === key)!.name));
                      focusMoved(key);
                    }}
                  />
                ) : null}
              </Moves>
              {notes(`${base}.bullets.${i}`)}
            </li>
          );
        })}
      </ul>
      {children}
      {bullets.length < 12 ? (
        <button
          type="button"
          className="add add-small"
          onClick={() => {
            const last = bullets.length;
            if (store.addLine(`${base}.bullets`, last - 1)) focusField(`${base}.bullets.${last}`);
          }}
        >
          <Icon name="plus" size={14} />
          {t.sheet.addBullet}
        </button>
      ) : null}
    </>
  );
}
