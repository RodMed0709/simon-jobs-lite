"use client";

import { createContext, useContext, useSyncExternalStore } from "react";
import { dictionaries } from "@/i18n";
import type { Lang } from "@/lib/cv/schema";
import { loadingState, store } from "@/lib/state/store";
import { uiLang } from "@/lib/state/ui-lang";

export function useDoc() {
  return useSyncExternalStore(store.subscribe, store.get, () => loadingState);
}

/** The language the server chose for this visit; the first paint has to match its HTML. */
export const ServerLang = createContext<Lang>("es");

export function useUi() {
  const first = useContext(ServerLang);
  const lang = useSyncExternalStore<Lang>(uiLang.subscribe, uiLang.get, () => first);
  return { lang, t: dictionaries[lang] };
}
