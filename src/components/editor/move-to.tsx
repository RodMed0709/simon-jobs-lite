import { Icon } from "../icons";
import { MenuButton } from "./menu-button";

type Place = { key: string; name: string };

/** After a move the old place is gone, and the focus with it: it follows to the item, or to the section that got it. */
export function focusMoved(id: string) {
  requestAnimationFrame(() => {
    const name = CSS.escape(id);
    document.querySelector<HTMLElement>(`[data-block$=".${name}"] > .block-tools .ask > button, [data-section="${name}"] .grip`)?.focus();
  });
}

/** The places something can go to, for whoever does not drag. Nothing shows when there is none. */
export function MoveTo({ label, title, places, onPick }: { label: string; title: string; places: Place[]; onPick: (key: string) => void }) {
  if (places.length === 0) return null;
  return (
    <MenuButton label={label} heading={title} items={places.map(({ key, name }) => ({ key, name, run: () => onPick(key) }))}>
      <Icon name="moveTo" size={16} />
    </MenuButton>
  );
}
