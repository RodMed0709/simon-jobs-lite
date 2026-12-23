import type { Lang } from "@/lib/cv/schema";
import { langNames, langs } from "@/lib/lang";
import { Icon } from "./icons";

/** A native list over a small button, so phones and screen readers use their own. On a narrow screen it shows only the code. */
export function LangSelect({ label, value, onChange, disabled, className }: {
  label: string;
  value: Lang;
  onChange: (lang: Lang) => void;
  disabled?: boolean;
  className: string;
}) {
  return (
    <span className={`lang-select ${className}`}>
      <span className="lang-now" aria-hidden="true">
        <span className="lang-long">{langNames[value].split(" (")[0]}</span>
        <span className="lang-short">{value.toUpperCase()}</span>
        <Icon name="down" size={16} />
      </span>
      <select aria-label={label} title={label} value={value} disabled={disabled} onChange={(event) => onChange(event.target.value as Lang)}>
        {langs.map((code) => (
          <option key={code} value={code} lang={code}>{langNames[code]}</option>
        ))}
      </select>
    </span>
  );
}
