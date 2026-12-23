"use client";

import Link from "next/link";
import { use, useEffect, useState, type ReactNode } from "react";
import { loadDictionary } from "@/i18n";
import type { Lang } from "@/lib/cv/schema";
import { htmlLang } from "@/lib/lang";
import { accounts } from "@/lib/state/account";
import { uiLang } from "@/lib/state/ui-lang";
import { SignUp } from "./account/sign-up";
import { Pencil } from "./brand/pencil";
import { ServerLang, useUi } from "./hooks";
import { LangSelect } from "./lang-select";

/** `registering`: whether this deployment asks people to register. */
export function LangProvider({ lang, registering, children }: { lang: Lang; registering: boolean; children: ReactNode }) {
  use(loadDictionary(lang));
  // While rendering, so the pages inside find it set in their own effects.
  useState(() => accounts.configure(registering));
  return (
    <ServerLang value={lang}>
      {children}
      {registering ? <SignUp /> : null}
    </ServerLang>
  );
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
