import { useState } from "react";
import type { Dictionary } from "@/i18n";
import { MAX_AD_CHARS, MIN_AD_CHARS } from "@/lib/advice/schema";
import { Dialog } from "../dialog";

/** Where a job ad is pasted. `pasted` is a text from the box to write in that looks like one: the person says what it is. */
export function JobDialog({ t, pasted, onMatch, onOwnWords, onClose }: {
  t: Dictionary;
  pasted: string;
  onMatch: (ad: string) => void;
  onOwnWords: () => void;
  onClose: () => void;
}) {
  const [ad, setAd] = useState(pasted);
  const size = ad.trim().length;
  const isTooLong = size > MAX_AD_CHARS;
  return (
    <Dialog
      title={pasted ? t.advice.jobSure : t.advice.jobTitle}
      onClose={onClose}
      actions={[
        { label: t.advice.jobGo, tone: "main", disabled: size < MIN_AD_CHARS || isTooLong, onClick: () => onMatch(ad.trim()) },
        pasted ? { label: t.advice.jobMine, onClick: onOwnWords } : { label: t.cancel, onClick: onClose },
      ]}
    >
      <label htmlFor="job-ad">{t.advice.jobHelp}</label>
      <textarea id="job-ad" className="job-ad" rows={8} autoFocus value={ad} aria-describedby="job-ad-size" onChange={(event) => setAd(event.target.value)} />
      <p id="job-ad-size" className={`job-ad-size ${isTooLong ? "is-over" : ""}`} role={isTooLong ? "alert" : undefined}>
        {isTooLong ? t.advice.jobTooLong(size - MAX_AD_CHARS) : t.advice.jobSize(size)}
      </p>
    </Dialog>
  );
}
