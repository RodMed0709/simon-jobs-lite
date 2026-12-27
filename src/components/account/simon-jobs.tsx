import type { Dictionary } from "@/i18n";
import { track } from "@/lib/analytics";
import { Dialog } from "../dialog";

const SIMON_JOBS = "https://simonjobs.com.mx";

/** One line after a download. */
export function SimonJobsLine({ t }: { t: Dictionary }) {
  return (
    <span className="notice-next">
      {t.account.next} <a href={SIMON_JOBS} target="_blank" rel="noopener" onClick={() => track("simonjobs_click", { place: "after_download" })}>{t.account.nextLink}</a>
    </span>
  );
}

/** No downloads left for this email. The resume stays where it was. */
export function LimitDialog({ t, onClose }: { t: Dictionary; onClose: () => void }) {
  return (
    <Dialog title={t.account.limitTitle} onClose={onClose} actions={[{ label: t.close, onClick: onClose }]}>
      <div className="account-limit">
        <p>{t.account.limitText}</p>
        <p>{t.account.limitNext}</p>
        <a className="btn btn-main" href={SIMON_JOBS} target="_blank" rel="noopener" onClick={() => track("simonjobs_click", { place: "limit" })}>{t.account.limitGo}</a>
      </div>
    </Dialog>
  );
}
