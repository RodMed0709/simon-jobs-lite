"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { HOLD_LONG_MS } from "@/lib/state/hold";
import { store } from "@/lib/state/store";
import { Pencil } from "../brand/pencil";
import { LangSwitch, Wordmark } from "../chrome";
import { useDoc, useUi } from "../hooks";
import { Icon } from "../icons";
import { Desk } from "./desk";
import { HoldButton } from "./hold-button";
import { useVisibleViewport } from "./use-visible-viewport";

/** The /editor page: its header, and the open CV or a way back when there is none. */
export function Editor() {
  const { doc, status, synced } = useDoc();
  const { t } = useUi();
  const router = useRouter();
  /** The download button lives in the header but belongs to the open CV. */
  const [slot, setSlot] = useState<HTMLElement | null>(null);

  useVisibleViewport();

  return (
    <div className="editor">
      <a className="skip" href="#cv">{t.skip}</a>
      <header className="editor-top">
        <Wordmark />
        {doc?.origin === "sample" ? (
          <p className="sample-note">
            <span>{t.editor.sampleNote}</span> <Link href="/">{t.editor.useMine}</Link>
          </p>
        ) : null}
        <LangSwitch />
        {doc ? (
          <HoldButton
            t={t}
            className="erase"
            label={t.editor.erase}
            ms={HOLD_LONG_MS}
            ask={{ title: t.editor.eraseTitle, text: t.editor.eraseText, go: t.editor.eraseGo }}
            onErase={() => {
              store.erase();
              router.push("/");
            }}
          >
            <Icon name="trash" />
            <span className="erase-name">{t.editor.erase}</span>
          </HoldButton>
        ) : null}
        <div className="top-slot" ref={setSlot} />
      </header>

      {doc ? (
        <Desk key={`${doc.id}-${synced}`} doc={doc} slot={slot} />
      ) : (
        <main id="cv" className="nothing">
          <Pencil size={120} pose={status === "loading" ? "write" : "think"} />
          <p role="status">{status === "loading" ? t.editor.opening : t.editor.none}</p>
          {status === "empty" ? <Link className="btn btn-main btn-big" href="/">{t.editor.goHome}</Link> : null}
        </main>
      )}
    </div>
  );
}
