import type { Dictionary } from "@/i18n";

export function HowItWorks({ t }: { t: Dictionary }) {
  return (
    <section className="how" aria-labelledby="how">
      <h2 id="how">{t.home.how}</h2>
      <ol>
        <li className="how-say">
          <h3>{t.home.youSay}</h3>
          <p className="note">{t.home.youSayText}</p>
        </li>
        <li className="how-write">
          <h3>{t.home.heWrites}</h3>
          <div className="slip">
            <p><span>{t.proposal.before}</span><del>{t.home.beforeLine}</del></p>
            <p><span>{t.proposal.after}</span><ins>{t.home.afterLine}</ins></p>
          </div>
        </li>
        <li className="how-decide">
          <h3>{t.home.youDecide}</h3>
          <p>{t.home.youDecideText}</p>
        </li>
      </ol>
    </section>
  );
}
