"use client";

import { createContext, useContext, useSyncExternalStore } from "react";
import { dictionaryOf } from "@/i18n";
import type { Lang } from "@/lib/cv/schema";
import { photoStore, type PhotoState } from "@/lib/photo/store";
import { loadingState, store } from "@/lib/state/store";
import { uiLang } from "@/lib/state/ui-lang";

export function useDoc() {
  return useSyncExternalStore(store.subscribe, store.get, () => loadingState);
}

const noPhoto: PhotoState = { photo: null, saving: "ok" };

export function usePhoto() {
  return useSyncExternalStore(photoStore.subscribe, photoStore.get, () => noPhoto);
}

/** The language the server chose for this visit; the first paint has to match its HTML. */
export const ServerLang = createContext<Lang>("es");

export function useUi() {
  const first = useContext(ServerLang);
  const lang = useSyncExternalStore<Lang>(uiLang.subscribe, uiLang.get, () => first);
  // LangProvider waited for the first one, and uiLang never changes to one that is not here.
  return { lang, t: dictionaryOf(lang)! };
}
