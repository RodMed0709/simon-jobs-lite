"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { store } from "@/lib/state/store";
import { Axolotl } from "../brand/axolotl";
import { LangSwitch, Wordmark } from "../chrome";
import { Dialog } from "../dialog";
import { useDoc, useUi } from "../hooks";
import { Icon } from "../icons";
import { Desk } from "./desk";
import { useVisibleViewport } from "./use-visible-viewport";

/** The /editor page: its header, and the open CV or a way back when there is none. */
export function Editor() {
  const { doc, status, synced } = useDoc();
  const { t } = useUi();
  const router = useRouter();
  const [erasing, setErasing] = useState(false);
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
          <button type="button" className="erase" onClick={() => setErasing(true)} aria-label={t.editor.erase}>
            <Icon name="trash" />
            <span>{t.editor.erase}</span>
          </button>
        ) : null}
        <div className="top-slot" ref={setSlot} />
      </header>

      {doc ? (
        <Desk key={`${doc.id}-${synced}`} doc={doc} slot={slot} />
      ) : (
        <main id="cv" className="nothing">
          <Axolotl size={120} pose={status === "loading" ? "write" : "think"} />
          <p role="status">{status === "loading" ? t.editor.opening : t.editor.none}</p>
          {status === "empty" ? <Link className="btn btn-main btn-big" href="/">{t.editor.goHome}</Link> : null}
        </main>
      )}

      {erasing ? (
        <Dialog
          title={t.editor.eraseTitle}
          onClose={() => setErasing(false)}
          actions={[
            { label: t.cancel, onClick: () => setErasing(false) },
            {
              label: t.editor.eraseGo,
              tone: "danger",
              onClick: () => {
                setErasing(false);
                store.erase();
                router.push("/");
              },
            },
          ]}
        >
          <p>{t.editor.eraseText}</p>
        </Dialog>
      ) : null}
    </div>
  );
}
