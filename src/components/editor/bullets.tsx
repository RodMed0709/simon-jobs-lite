import type { Cv } from "@/lib/cv/schema";
import { bulletDestinations } from "@/lib/cv/destinations";
import { store } from "@/lib/state/store";
import { Icon } from "../icons";
import { AddButton } from "./add-button";
import { DragGrip } from "./drag-grip";
import { Editable, focusField } from "./editable";
import { HoldButton } from "./hold-button";
import { focusMoved, MoveTo } from "./move-to";
import { Moves } from "./moves";
import type { SheetKit } from "./sheet-sections";
import { ShineButton, ShineLine } from "./shine";

/** Goes in the margin, with the tools of the block. */
export function AddLine({ base, bullets, kit }: { base: string; bullets: string[]; kit: SheetKit }) {
  if (bullets.length >= 12) return null;
  return (
    <AddButton
      onClick={() => {
        // Counted now: a blank line goes away when it loses the focus.
        const last = store.linesAt(`${base}.bullets`);
        if (store.addLine(`${base}.bullets`, last - 1)) focusField(`${base}.bullets.${last}`);
      }}
    >
      {kit.t.sheet.addBullet}
    </AddButton>
  );
}

/** The lines under a job or an entry. `base` is its path. */
export function Bullets({ cv, base, id, bullets, kit }: { cv: Cv; base: string; id: string; bullets: string[]; kit: SheetKit }) {
  const { t, at, notes, announce, nameOf, held, onGrab, active, leaveLine, shine } = kit;
  const { items, sections } = bulletDestinations(cv, id);
  const places = [...items.map((item) => ({ key: item.id, name: item.name })), ...sections.map((ref) => ({ key: ref, name: nameOf(ref) }))];

  return (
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
            {active.block === base && active.line === i && shine.shine?.path !== `${base}.bullets.${i}` ? (
              <span className="line-tools">
                <ShineButton t={t} path={`${base}.bullets.${i}`} name={name} kit={shine} />
                <HoldButton
                  t={t}
                  className="remove"
                  label={t.hold.line(i + 1)}
                  onErase={() => {
                    leaveLine();
                    store.removeLine(`${base}.bullets.${i}`);
                  }}
                >
                  <Icon name="trash" size={16} />
                </HoldButton>
              </span>
            ) : null}
            {shine.shine?.path === `${base}.bullets.${i}` ? <ShineLine key={shine.shine.ask} t={t} shine={shine.shine} kit={shine} /> : null}
            {notes(`${base}.bullets.${i}`)}
          </li>
        );
      })}
    </ul>
  );
}
