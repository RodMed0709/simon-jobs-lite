import type { Dictionary } from "@/i18n";
import type { Cv } from "@/lib/cv/schema";
import { parts, type Part } from "@/lib/state/progress";
import { store } from "@/lib/state/store";
import { focusField } from "./editable";

function complete({ fix }: Part) {
  if ("field" in fix) {
    // The summary can be hidden; the field has to exist before going to it.
    if (fix.field === "summary") store.showSection("summary");
    focusField(fix.field);
  } else if ("line" in fix) {
    if (store.addLine(fix.line, -1)) focusField(`${fix.line}.0`);
  } else {
    const id = store.addItem(fix.add);
    if (id) focusField(`${fix.add}.${id}`);
  }
}

export function Progress({ cv, t, toCheck, onCheck }: { cv: Cv; t: Dictionary; toCheck: number; onCheck: () => void }) {
  const all = parts(cv);
  const missing = all.filter((part) => !part.done);
  const done = all.length - missing.length;
  const count = t.progress.count(done, all.length);

  return (
    <div className="progress">
      <div className="progress-bar" role="img" aria-label={count}>
        {all.map((part) => <i key={part.key} className={part.done ? "is-done" : ""} />)}
      </div>
      <p>
        <span>{count}.</span>
        {missing.length > 0 ? (
          <>
            <span>{t.progress.missing}</span>
            {missing.map((part) => (
              <button key={part.key} type="button" className="link" onClick={() => complete(part)}>{t.progress.parts[part.key]}</button>
            ))}
          </>
        ) : (
          <span>{t.progress.full}</span>
        )}
        {toCheck > 0 ? <button type="button" className="link to-check" onClick={onCheck}>{t.editor.toCheck(toCheck)}</button> : null}
      </p>
    </div>
  );
}
