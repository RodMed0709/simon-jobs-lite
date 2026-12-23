"use client";

import Link from "next/link";
import { use, useEffect, type ReactNode } from "react";
import { loadDictionary } from "@/i18n";
import type { Lang } from "@/lib/cv/schema";
import { htmlLang } from "@/lib/lang";
import { uiLang } from "@/lib/state/ui-lang";
import { Pencil } from "./brand/pencil";
import { ServerLang, useUi } from "./hooks";
import { LangSelect } from "./lang-select";

export function LangProvider({ lang, children }: { lang: Lang; children: ReactNode }) {
  use(loadDictionary(lang));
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

export function LangSwitch() {
  const { lang, t } = useUi();

  useEffect(() => {
    document.documentElement.lang = htmlLang(lang);
    document.title = t.title;
    document.querySelector('meta[name="description"]')?.setAttribute("content", t.home.lead);
  }, [lang, t]);

  return <LangSelect className="lang" label={t.uiLanguage} value={lang} onChange={uiLang.set} />;
}
