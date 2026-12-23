import type { ReactNode } from "react";
import type { Dictionary } from "@/i18n";
import { Icon } from "../icons";

type Props = {
  t: Dictionary;
  name: string;
  index: number;
  total: number;
  /** Finds these same arrows once the thing is in its new place. */
  selector: (to: number) => string;
  run: (step: 1 | -1) => boolean;
  announce: (text: string) => void;
  /** Other ways to move it, next to the arrows. */
  children?: ReactNode;
};

/** On a phone the arrows of a line only show while the line has focus, and focus cannot go to something hidden. */
function holdOpen(spot: HTMLElement) {
  spot.classList.add("is-held");
  const release = (event: FocusEvent) => {
    if (event.relatedTarget instanceof Node && spot.contains(event.relatedTarget)) return;
    spot.classList.remove("is-held");
    spot.removeEventListener("focusout", release);
  };
  spot.addEventListener("focusout", release);
}

/** Up and down arrows for a line or an item of the CV. */
export function Moves({ t, name, index, total, selector, run, announce, children }: Props) {
  if (total < 2) return children ? <span className="moves">{children}</span> : null;

  function move(step: 1 | -1) {
    // A field still being typed in is saved first, before its line changes place.
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    if (!run(step)) return;
    const to = index + step;
    announce(t.sheet.moved(name, to + 1, total));
    requestAnimationFrame(() => {
      const spot = document.querySelector<HTMLElement>(selector(to));
      // Same direction again; at either end only the other button is left to press.
      const buttons = spot?.querySelectorAll<HTMLButtonElement>("button") ?? [];
      if (spot) holdOpen(spot);
      const same = buttons[step > 0 ? 1 : 0];
      (same?.disabled ? buttons[step > 0 ? 0 : 1] : same)?.focus({ preventScroll: true });
      spot?.scrollIntoView({ block: "nearest" });
    });
  }

  return (
    <span className="moves">
      {([-1, 1] as const).map((step) => (
        <button
          key={step}
          type="button"
          disabled={index + step < 0 || index + step >= total}
          aria-label={step < 0 ? t.sheet.itemUp(name) : t.sheet.itemDown(name)}
          title={step < 0 ? t.sheet.itemUp(name) : t.sheet.itemDown(name)}
          // Keeps the line focused, and with it these arrows, until the click arrives.
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => move(step)}
        >
          <Icon name={step < 0 ? "up" : "down"} size={16} />
        </button>
      ))}
      {children}
    </span>
  );
}
