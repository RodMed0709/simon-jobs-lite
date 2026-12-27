import type { Dictionary } from "@/i18n";
import { track } from "@/lib/analytics";
import { Pencil } from "../brand/pencil";
import { Icon } from "../icons";

const SURVEY = "https://resumegenius.com/blog/job-hunting/state-of-job-hunting";

/** The problem, in two numbers with their source. */
export function Problem({ t }: { t: Dictionary }) {
  return (
    <section className="need" aria-labelledby="problem">
      <h2 id="problem">{t.pitch.problem}</h2>
      <p className="need-text">{t.pitch.problemText}</p>
      <dl>
        {t.pitch.numbers.map(([value, text]) => (
          <div key={value}>
            <dt>{value}</dt>
            <dd>{text}</dd>
          </div>
        ))}
      </dl>
      <p className="source">
        <a href={SURVEY} rel="noopener noreferrer" target="_blank">{t.pitch.source}</a>
      </p>
    </section>
  );
}

/** What the page does for the person. */
export function Benefits({ t }: { t: Dictionary }) {
  const icons = ["spark", "lock", "page", "person"] as const;
  return (
    <section className="benefits" aria-labelledby="benefits">
      <h2 id="benefits">{t.pitch.benefits}</h2>
      <ul>
        {t.pitch.benefitList.map(([title, text], i) => (
          <li key={title}>
            <Icon name={icons[i]} size={30} />
            <h3>{title}</h3>
            <p>{text}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The same job done in a general AI chat and done here. */
export function Compare({ t }: { t: Dictionary }) {
  const [task, chat, here] = t.pitch.compareHead;
  return (
    <section className="versus" aria-labelledby="compare">
      <h2 id="compare">{t.pitch.compare}</h2>
      <table>
        <thead>
          <tr><th scope="col">{task}</th><th scope="col">{chat}</th><th scope="col">{here}</th></tr>
        </thead>
        <tbody>
          {t.pitch.compareRows.map(([name, inChat, inHere]) => (
            <tr key={name}>
              <th scope="row">{name}</th>
              <td data-label={chat}>{inChat}</td>
              <td data-label={here}>{inHere}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

/** The other product of the same author, and where this one ends. */
export function SimonJobs({ t }: { t: Dictionary }) {
  const { title, lite, full, link } = t.pitch.simonJobs;
  return (
    <section className="sibling" aria-labelledby="simon-jobs">
      <h2 id="simon-jobs">{title}</h2>
      <p>{lite}</p>
      <p>{full}</p>
      <a className="btn btn-line" href="https://simonjobs.com.mx" rel="noopener noreferrer" onClick={() => track("simonjobs_click", { place: "home" })}>
        {link} <Icon name="goTo" size={20} />
      </a>
    </section>
  );
}

/** The last thing on the page: the way back to the upload. */
export function Closing({ t }: { t: Dictionary }) {
  return (
    <section className="closing">
      <Pencil size={150} pose="wave" />
      <h2>{t.pitch.closing}</h2>
      <a className="btn btn-main" href="#upload">{t.pitch.closingButton}</a>
      <p>{t.pitch.closingNote}</p>
    </section>
  );
}
