import { useState } from "react";
import type { Dictionary } from "@/i18n";
import { Pencil } from "../brand/pencil";
import { Icon } from "../icons";

type Answer = "open" | "accepted" | "rejected";

/** The three steps, and the second one works: what the visitor answers is what the third one shows. */
export function HowItWorks({ t }: { t: Dictionary }) {
  const [answer, setAnswer] = useState<Answer>("open");
  const accepted = answer === "accepted";
  return (
    <section className="how" aria-labelledby="how">
      <h2 id="how">{t.home.how}</h2>
      <p className="how-try">{t.home.tryIt}</p>
      <ol>
        <li className="how-say">
          <h3>{t.home.youSay}</h3>
          <p className="note">{t.home.youSayText}</p>
        </li>
        <li className="how-write">
          <Pencil className="how-pencil" size={92} pose={answer === "open" ? "point" : accepted ? "cheer" : "idle"} />
          <h3>{t.home.heWrites}</h3>
          <div className="slip">
            <p><span>{t.proposal.before}</span><del>{t.home.beforeLine}</del></p>
            <p><span>{t.proposal.after}</span><ins>{t.home.afterLine}</ins></p>
          </div>
          <div className="how-answer">
            <button type="button" className="btn btn-plain" aria-pressed={accepted} onClick={() => setAnswer("accepted")}>
              <Icon name="check" size={20} /> {t.proposal.accept}
            </button>
            <button type="button" className="btn btn-plain" aria-pressed={answer === "rejected"} onClick={() => setAnswer("rejected")}>
              <Icon name="cross" size={20} /> {t.proposal.reject}
            </button>
          </div>
        </li>
        <li className="how-decide">
          <h3>{t.home.youDecide}</h3>
          <div className="how-sheet" role="status">
            <p key={answer} className={accepted ? "is-new" : undefined}>{accepted ? t.home.afterLine : t.home.beforeLine}</p>
            <p>{t.home.answers[answer]}</p>
          </div>
          <p>{t.home.youDecideText}</p>
        </li>
      </ol>
    </section>
  );
}
