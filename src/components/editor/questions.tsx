import type { Dictionary } from "@/i18n";
import type { Flag } from "@/lib/cv/contracts";
import { isProse } from "@/lib/state/paths";
import { store } from "@/lib/state/store";
import { HoldButton } from "./hold-button";

/** Facts without a source, next to the line that has them, to confirm or remove. */
export function Questions({ flags, t }: { flags: Flag[]; t: Dictionary }) {
  return flags.map((flag) => (
    <div key={flag.id} className="question" data-flag>
      <p id={`flag-${flag.id}`}>
        <strong>{t.sheet.question}</strong> {t.sheet.unsupported(flag.value)}
      </p>
      <button type="button" className="btn btn-small btn-main" onClick={() => store.confirm(flag)}>{t.sheet.yes}</button>
      <HoldButton t={t} className="btn btn-small btn-plain" label={isProse(flag.path) ? t.sheet.removeSentence : t.sheet.remove} onErase={() => store.discard(flag)}>
        {isProse(flag.path) ? t.sheet.removeSentence : t.sheet.remove}
      </HoldButton>
    </div>
  ));
}
