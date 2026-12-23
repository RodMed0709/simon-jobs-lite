import { useState, type SyntheticEvent } from "react";

/** What somebody is working on: where the tools go on a touch screen, and the line they are for. */
export type Active = { section: string | null; block: string | null; line: number | null; /** Where that line is inside its block, in pixels. */ at: number };

const nothing: Active = { section: null, block: null, line: null, at: 0 };

/** Goes on the page. A tool belongs to its block, so using one changes nothing. */
export function useActive() {
  const [active, setActive] = useState(nothing);

  function follow(event: SyntheticEvent) {
    const target = event.target as HTMLElement;
    if (target.closest(".block-tools, .line-tools, .section-tools")) return;
    const block = target.closest<HTMLElement>(".block")?.dataset.block ?? null;
    const line = target.closest<HTMLElement>(".bullets > li");
    const next: Active = {
      section: target.closest<HTMLElement>("[data-section]")?.dataset.section ?? null,
      block,
      line: line ? [...line.parentElement!.children].indexOf(line) : null,
      at: line?.offsetTop ?? 0,
    };
    setActive((now) => (Object.entries(next).every(([key, value]) => now[key as keyof Active] === value) ? now : next));
  }

  return { active, leaveLine: () => setActive((now) => ({ ...now, line: null, at: 0 })), follow: { onFocus: follow, onClick: follow } };
}
