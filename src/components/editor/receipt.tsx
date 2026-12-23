import type { Dictionary } from "@/i18n";
import type { ReceiptLine } from "@/lib/state/receipt";
import { Dialog } from "../dialog";

/** What changed in the CV and which words of the person each change came from. */
export function Receipt({ lines, toCheck, t, onClose }: { lines: ReceiptLine[]; toCheck: number; t: Dictionary; onClose: () => void }) {
  return (
    <Dialog title={t.receipt.title} onClose={onClose} actions={[{ label: t.close, tone: "main", onClick: onClose }]}>
      <ol className="receipt">
        {lines.map(({ change, from }, i) => (
          <li key={i}>
            <strong>{change}</strong>
            {from ? <span>{t.receipt.from(from)}</span> : null}
          </li>
        ))}
      </ol>
      <p>{toCheck > 0 ? t.receipt.toCheck(toCheck) : t.receipt.allBacked}</p>
    </Dialog>
  );
}
