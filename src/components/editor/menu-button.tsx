import { useRef, useState, type ReactNode } from "react";

export type MenuItem = { key: string; name: string; run: () => void };

/** So the last options are not left under the edge of the screen. */
const showWhole = (menu: HTMLElement | null) => menu?.scrollIntoView({ block: "nearest" });

/** A button that opens a short list of things to do right next to it. */
export function MenuButton({ className = "", label, heading, items, children }: {
  className?: string;
  label: string;
  heading: string;
  items: MenuItem[];
  /** What the button shows. */
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);

  return (
    <span
      className={`move-to ${className}`}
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
        className="menu-open"
        aria-label={label}
        aria-expanded={open}
        // Keeps the line focused, and with it this button, until the click arrives.
        onMouseDown={(event) => event.preventDefault()}
        onClick={(event) => {
          // A field still being typed in is saved first. Safari does not focus a button on its own.
          event.currentTarget.focus();
          setOpen(!open);
        }}
      >
        {children}
      </button>
      {open ? (
        <span ref={showWhole} className="move-menu" role="group" aria-label={label}>
          <span className="move-title">{heading}</span>
          {items.map((item, i) => (
            <button key={item.key} type="button" autoFocus={i === 0} onMouseDown={(event) => event.preventDefault()} onClick={() => { setOpen(false); item.run(); }}>
              {item.name}
            </button>
          ))}
        </span>
      ) : null}
    </span>
  );
}
