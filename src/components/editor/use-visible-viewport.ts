import { useEffect } from "react";

/** Less than this cannot be a phone without its keyboard, not even lying down. */
const LOW = 260;
/** Browser bars that hide are smaller than this; keyboards are taller. */
const KEYBOARD = 140;

/**
 * Keeps the editor inside the part of the window that the on-screen keyboard leaves free, and the field being
 * edited in view. Sets `data-keyboard` on <html>, so the CSS can put away what is not needed while typing.
 */
export function useVisibleViewport() {
  // iOS draws the keyboard over the page: follow the part that is really visible.
  useEffect(() => {
    const view = window.visualViewport;
    if (!view) return;
    const root = document.documentElement;
    // Android shrinks the window itself, so the keyboard only shows against the tallest height seen at this width.
    let [width, tallest] = [view.width, view.height];
    const fit = () => {
      if (view.scale !== 1) return;
      if (view.width !== width) [width, tallest] = [view.width, 0];
      tallest = Math.max(tallest, view.height);
      const field = document.activeElement instanceof HTMLTextAreaElement ? document.activeElement : null;
      root.style.setProperty("--viewport", `${view.height}px`);
      root.toggleAttribute("data-keyboard", field !== null && (tallest - view.height > KEYBOARD || view.height < LOW));
      window.scrollTo(0, 0);
      // The chat box is always in sight; a field of the page may have ended up under the keyboard.
      if (field?.closest(".mat")) requestAnimationFrame(() => field.scrollIntoView({ block: "center" }));
    };
    view.addEventListener("resize", fit);
    return () => {
      view.removeEventListener("resize", fit);
      root.style.removeProperty("--viewport");
      root.removeAttribute("data-keyboard");
    };
  }, []);
}
