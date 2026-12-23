import { useEffect } from "react";
import { store } from "@/lib/state/store";

/** Ctrl+Z, Ctrl+Y and their Mac versions. */
export function useUndoKeys(disabled: boolean) {
  // Undo works anywhere except inside a field, which has its own.
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const inField = event.target instanceof HTMLElement && event.target.closest("textarea, input, dialog");
      if (inField || disabled || !(event.ctrlKey || event.metaKey) || event.altKey) return;
      const key = event.key.toLowerCase();
      if (key === "z" && !event.shiftKey) store.undo();
      else if (key === "y" || (key === "z" && event.shiftKey)) store.redo();
      else return;
      event.preventDefault();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [disabled]);
}
