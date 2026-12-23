import type { Dictionary } from "@/i18n";
import type { Cv } from "@/lib/cv/schema";

/** Nothing to advise on until the CV says something about the person. */
export const hasSomething = (cv: Cv) => Boolean(cv.summary || cv.experience.length || cv.education.length || cv.skills.length);

/** The four questions people have once the CV is there. */
export function AdviceBar({ t, disabled, onJobs, onJob, onImprove, onCareer }: {
  t: Dictionary;
  disabled: boolean;
  onJobs: () => void;
  onJob: () => void;
  onImprove: () => void;
  onCareer: () => void;
}) {
  return (
    <div className="advice" role="group" aria-label={t.advice.label}>
      <button type="button" className="advice-main" disabled={disabled} onClick={onCareer}>{t.advice.career}</button>
      <button type="button" disabled={disabled} onClick={onImprove}>{t.advice.improve}</button>
      <button type="button" disabled={disabled} aria-haspopup="dialog" onClick={onJobs}>{t.jobs.find}</button>
      <button type="button" disabled={disabled} aria-haspopup="dialog" onClick={onJob}>{t.advice.job}</button>
    </div>
  );
}
