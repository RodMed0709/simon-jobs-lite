"use client";

import { useSyncExternalStore } from "react";
import { dictionaries } from "@/i18n";
import type { Lang } from "@/lib/cv/schema";
import { loadingState, store, uiLang } from "@/lib/state/store";

export function useDoc() {
  return useSyncExternalStore(store.subscribe, store.get, () => loadingState);
}

export function useUi() {
  const lang = useSyncExternalStore<Lang>(uiLang.subscribe, uiLang.get, () => "es");
  return { lang, t: dictionaries[lang] };
}
