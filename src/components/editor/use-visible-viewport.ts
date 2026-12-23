import { useEffect } from "react";

/** Keeps the editor inside the part of the window that the on-screen keyboard leaves free. */
export function useVisibleViewport() {
  // iOS draws the keyboard over the page: follow the part that is really visible.
  useEffect(() => {
    const view = window.visualViewport;
    if (!view) return;
    const fit = () => {
      if (view.scale !== 1) return;
      document.documentElement.style.setProperty("--viewport", `${view.height}px`);
      window.scrollTo(0, 0);
    };
    view.addEventListener("resize", fit);
    return () => {
      view.removeEventListener("resize", fit);
      document.documentElement.style.removeProperty("--viewport");
    };
  }, []);
}
