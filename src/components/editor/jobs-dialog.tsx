import { useEffect, useRef, useState } from "react";
import type { Dictionary } from "@/i18n";
import type { Cv, Lang } from "@/lib/cv/schema";
import { localeOf } from "@/lib/lang";
import { profileOf } from "@/lib/jobs/profile";
import type { RankedJob } from "@/lib/jobs/rank";
import { countries, MAX_WORDS, SOURCE_NAMES, type Country, type Job } from "@/lib/jobs/schema";
import { Dialog } from "../dialog";
import { useJobs, wordsIn } from "./use-jobs";

const PAGE = 10;

/** Openings that fit the resume. Choosing one leads to the same comparison as pasting its text. */
export function JobsDialog({ t, lang, cv, onMatch, onPaste, onClose }: {
  t: Dictionary;
  lang: Lang;
  cv: Cv;
  onMatch: (ad: string) => void;
  onPaste: () => void;
  onClose: () => void;
}) {
  const [profile] = useState(() => profileOf(cv));
  const [text, setText] = useState(profile.words.join(", "));
  const [country, setCountry] = useState<Country | null>(profile.country);
  const [shown, setShown] = useState(PAGE);
  const [open, setOpen] = useState<RankedJob | null>(null);
  const { state, look } = useJobs(profile);
  /** To give the focus back to the opening somebody was reading. */
  const [lastOpen, setLastOpen] = useState<string | null>(null);

  const words = wordsIn(text);
  const names = new Intl.DisplayNames(lang, { type: "region" });
  const options = countries.map((code) => ({ code, name: names.of(code) ?? code })).sort((a, b) => a.name.localeCompare(b.name, lang));

  if (open) {
    return (
      <Dialog
        key={open.job.id}
        title={open.job.title}
        onClose={() => setOpen(null)}
        actions={[
          { label: t.jobs.match, tone: "main", onClick: () => onMatch(open.job.text) },
          { label: t.jobs.back, onClick: () => setOpen(null) },
        ]}
      >
        <div className="jobs">
          <Facts job={open.job} t={t} lang={lang} country={country} />
          <Why ranked={open} t={t} />
          {/* The words of a stranger: plain text, never markup. */}
          <div className="jobs-ad" tabIndex={0} role="region" aria-label={t.jobs.ad}>{withoutHead(open.job)}</div>
          {open.job.cut ? <p className="jobs-soft">{t.jobs.cut}</p> : null}
          <p>
            <a className="jobs-link" href={open.job.url} target="_blank" rel="noopener">{t.jobs.original(SOURCE_NAMES[open.job.source])}</a>
          </p>
        </div>
      </Dialog>
    );
  }

  return (
    <Dialog
      key="list"
      title={t.jobs.title}
      onClose={onClose}
      actions={[
        { label: t.jobs.paste, onClick: onPaste },
        { label: t.jobs.close, onClick: onClose },
      ]}
    >
      <div className="jobs">
        {/* Takes the first focus, so a phone does not open its keyboard over the list. */}
        <p tabIndex={-1} className="jobs-covers">{t.jobs.covers}</p>
        <form
          className="jobs-form"
          onSubmit={(event) => {
            event.preventDefault();
            if (!words) return;
            setShown(PAGE);
            look(words, country);
          }}
        >
          <div className="jobs-words">
            <label htmlFor="jobs-words">{t.jobs.words}</label>
            <input id="jobs-words" type="text" value={text} maxLength={190} aria-describedby="jobs-hint" autoComplete="off" onChange={(event) => setText(event.target.value)} />
          </div>
          <div className="jobs-country">
            <label htmlFor="jobs-country">{t.jobs.country}</label>
            <select id="jobs-country" value={country ?? ""} onChange={(event) => setCountry((event.target.value || null) as Country | null)}>
              <option value="">{t.jobs.anywhere}</option>
              {options.map(({ code, name }) => <option key={code} value={code}>{name}</option>)}
            </select>
          </div>
          <button type="submit" className="btn btn-main" disabled={!words || state.step === "looking"}>{t.jobs.search}</button>
          <p id="jobs-hint" className="jobs-soft">{text.trim() && !words ? t.jobs.badWords(MAX_WORDS) : t.jobs.sent}</p>
        </form>

        <p className="jobs-status" role="status">
          {state.step === "looking" ? t.jobs.looking : state.step === "found" && state.jobs.length ? t.jobs.count(state.jobs.length) : null}
          {state.step === "found" && state.down.length ? ` ${t.jobs.down(state.down.map((source) => SOURCE_NAMES[source]).join(", "))}` : null}
        </p>
        {state.step === "limit" || state.step === "failed" ? <p className="jobs-empty" role="alert">{t.jobs[state.step]}</p> : null}
        {state.step === "found" && state.jobs.length === 0 ? (
          <div className="jobs-empty">
            <p>{t.jobs.none}</p>
            <ul>{t.jobs.tips.map((tip) => <li key={tip}>{tip}</li>)}</ul>
          </div>
        ) : null}

        {state.step === "found" && state.jobs.length > 0 ? (
          <>
            <ul className="jobs-list">
              {state.jobs.slice(0, shown).map((ranked) => (
                <Row
                  key={ranked.job.id}
                  ranked={ranked}
                  t={t}
                  lang={lang}
                  country={country}
                  wasOpen={lastOpen === ranked.job.id}
                  onOpen={() => {
                    setLastOpen(ranked.job.id);
                    setOpen(ranked);
                  }}
                />
              ))}
            </ul>
            {state.jobs.length > shown ? <button type="button" className="btn btn-plain" onClick={() => setShown(shown + PAGE)}>{t.jobs.more}</button> : null}
          </>
        ) : null}
      </div>
    </Dialog>
  );
}

function Row({ ranked, t, lang, country, wasOpen, onOpen }: { ranked: RankedJob; t: Dictionary; lang: Lang; country: Country | null; wasOpen: boolean; onOpen: () => void }) {
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!wasOpen) return;
    // Once the dialog around it is open, or the browser refuses the focus.
    const frame = requestAnimationFrame(() => button.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [wasOpen]);
  return (
    <li>
      <button ref={button} type="button" className="jobs-title" onClick={onOpen}>{ranked.job.title}</button>
      <Facts job={ranked.job} t={t} lang={lang} country={country} />
      <Why ranked={ranked} t={t} />
    </li>
  );
}

function Facts({ job, t, lang, country }: { job: Job; t: Dictionary; lang: Lang; country: Country | null }) {
  const date = new Intl.DateTimeFormat(localeOf[lang], { day: "numeric", month: "short", year: "numeric" }).format(new Date(job.published));
  return (
    <p className="jobs-soft">
      {[job.company, placesText(job.places, t, lang, country)].filter(Boolean).join(" · ")}
      <br />
      {t.jobs.source(SOURCE_NAMES[job.source], date)}
    </p>
  );
}

function Why({ ranked: { title, have, isAbove }, t }: { ranked: RankedJob; t: Dictionary }) {
  return (
    <div className="jobs-why">
      {title ? <p>{t.jobs.sameTitle(title)}</p> : null}
      {have.length ? <p>{t.jobs.have(have.join(", "))}</p> : null}
      {isAbove ? <p>{t.jobs.above}</p> : null}
    </div>
  );
}

/** The dialog already shows the title and the company. */
const withoutHead = (job: Job) => job.text.slice(job.text.indexOf("\n\n") + 2);

/** Both sites write countries in English. The one the person chose goes first. */
function placesText(places: string[], t: Dictionary, lang: Lang, country: Country | null): string {
  const english = new Intl.DisplayNames("en", { type: "region" });
  const own = new Intl.DisplayNames(lang, { type: "region" });
  const codes = new Map(countries.map((code) => [english.of(code), code]));
  const chosen = country && english.of(country);
  const sorted = [...places].sort((a, b) => Number(b === chosen) - Number(a === chosen));
  const names = sorted.slice(0, places.length > 3 ? 2 : 3).map((place) => {
    const code = codes.get(place);
    return code ? (own.of(code) ?? place) : place;
  });
  if (names.length === 0) return t.jobs.noLimit;
  return places.length > names.length ? t.jobs.morePlaces(names.join(", "), places.length - names.length) : names.join(", ");
}
