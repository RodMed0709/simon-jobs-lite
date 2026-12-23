import type { Dictionary } from "@/i18n";
import { Icon } from "../icons";
import type { SheetKit } from "./sheet-sections";
import type { Held } from "./use-drag";

/** The dots to drag something by. Only for a pointer: the keyboard has the arrows and "Move to". */
export function DragGrip({ t, thing, onGrab }: { t: Dictionary; thing: Held; onGrab: SheetKit["onGrab"] }) {
  return (
    <span
      className="drag-grip"
      aria-hidden="true"
      title={t.page.drag}
      // Dragging must not select the text around.
      onMouseDown={(event) => event.preventDefault()}
      onPointerDown={(event) => onGrab(event, thing)}
    >
      <Icon name="grip" size={18} />
    </span>
  );
}
