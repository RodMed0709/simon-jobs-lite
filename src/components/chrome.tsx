"use client";

import Link from "next/link";
import { useEffect, type ReactNode } from "react";
import type { Lang } from "@/lib/cv/schema";
import { uiLang } from "@/lib/state/ui-lang";
import { Pencil } from "./brand/pencil";
import { ServerLang, useUi } from "./hooks";

export function LangProvider({ lang, children }: { lang: Lang; children: ReactNode }) {
  return <ServerLang value={lang}>{children}</ServerLang>;
}

export function Wordmark() {
  return (
    <Link href="/" className="wordmark">
      <Pencil size={46} pose="wave" />
      <span>
        Simón Jobs <em>Lite</em>
      </span>
    </Link>
  );
}

const names: Record<Lang, string> = { es: "Español", en: "English" };

export function LangSwitch() {
  const { lang, t } = useUi();

  useEffect(() => {
    document.documentElement.lang = lang === "es" ? "es-MX" : "en";
    document.title = t.title;
    document.querySelector('meta[name="description"]')?.setAttribute("content", t.home.lead);
  }, [lang, t]);

  return (
    <div className="lang" role="group" aria-label={t.uiLanguage}>
      {(["es", "en"] as const).map((code) => (
        <button key={code} type="button" lang={code} aria-pressed={lang === code} aria-label={names[code]} onClick={() => uiLang.set(code)}>
          <span className="lang-long">{names[code]}</span>
          <span className="lang-short">{code.toUpperCase()}</span>
        </button>
      ))}
    </div>
  );
}
