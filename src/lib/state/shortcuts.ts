/** Whether the buttons over the chat box are out. Null until the person opens or closes them. */

const KEY = "simon-lite:shortcuts";
const listeners = new Set<() => void>();
let chosen: boolean | null | undefined;

export const shortcuts = {
  get(): boolean | null {
    if (chosen !== undefined) return chosen;
    let saved: string | null = null;
    try {
      saved = window.localStorage.getItem(KEY);
    } catch {}
    chosen = saved === "open" ? true : saved === "closed" ? false : null;
    return chosen;
  },
  set(open: boolean) {
    chosen = open;
    try {
      window.localStorage.setItem(KEY, open ? "open" : "closed");
    } catch {}
    listeners.forEach((listener) => listener());
  },
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
};
