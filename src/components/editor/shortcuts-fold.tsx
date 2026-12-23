import { useId, useLayoutEffect, useRef, useSyncExternalStore, type ReactNode } from "react";
import type { Dictionary } from "@/i18n";
import { shortcuts } from "@/lib/state/shortcuts";
import { Icon } from "../icons";

/** The buttons over the box, behind an arrow. `beside` shares its row. Out by default only until the talk starts. */
export function ShortcutsFold({ t, talking, beside, children }: { t: Dictionary; talking: boolean; beside: ReactNode; children: ReactNode }) {
  const open = useSyncExternalStore(shortcuts.subscribe, shortcuts.get, () => null) ?? !talking;
  const panel = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const id = useId();

  // The button that was pressed may be one of those going away.
  useLayoutEffect(() => {
    if (!open && panel.current?.contains(document.activeElement)) toggle.current?.focus({ preventScroll: true });
  }, [open]);

  return (
    <div className="fold">
      <div className="fold-row">
        <button ref={toggle} type="button" className="fold-toggle" aria-expanded={open} aria-controls={id} onClick={() => shortcuts.set(!open)}>
          {t.chat.quickLabel}
          <Icon name="down" size={16} />
        </button>
        {beside}
      </div>
      <div ref={panel} id={id} className="fold-panel" data-open={open}>
        <div className="fold-inner">{children}</div>
      </div>
    </div>
  );
}
