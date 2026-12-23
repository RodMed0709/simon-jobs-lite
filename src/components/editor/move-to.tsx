import { useRef, useState } from "react";
import { Icon } from "../icons";

type Place = { key: string; name: string };

/** After a move the old place is gone, and the focus with it: it follows to the item, or to the section that got it. */
export function focusMoved(id: string) {
  requestAnimationFrame(() => {
    const name = CSS.escape(id);
    document.querySelector<HTMLElement>(`[data-block$=".${name}"] .ask, [data-section="${name}"] .grip`)?.focus();
  });
}

/** A button with the list of places something can go to. Nothing shows when there is none. */
export function MoveTo({ label, title, places, onPick }: { label: string; title: string; places: Place[]; onPick: (key: string) => void }) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  if (places.length === 0) return null;

  return (
    <span
      className="move-to"
      onKeyDown={(event) => {
        if (event.key !== "Escape" || !open) return;
        event.stopPropagation();
        setOpen(false);
        button.current?.focus();
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <button
        ref={button}
        type="button"
        aria-label={label}
        title={label}
        aria-expanded={open}
        // Keeps the line focused, and with it this button, until the click arrives.
        onMouseDown={(event) => event.preventDefault()}
        onClick={(event) => {
          // A field still being typed in is saved first. Safari does not focus a button on its own.
          event.currentTarget.focus();
          setOpen(!open);
        }}
      >
        <Icon name="moveTo" size={16} />
      </button>
      {open ? (
        <span className="move-menu" role="group" aria-label={label}>
          <span className="move-title">{title}</span>
          {places.map((place, i) => (
            <button key={place.key} type="button" autoFocus={i === 0} onMouseDown={(event) => event.preventDefault()} onClick={() => { setOpen(false); onPick(place.key); }}>
              {place.name}
            </button>
          ))}
        </span>
      ) : null}
    </span>
  );
}
