import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { Dictionary } from "@/i18n";
import { WHOLE } from "@/lib/photo/crop";
import { PHOTO_TYPES, PhotoError, readPhoto, type Photo, type PhotoErrorCode } from "@/lib/photo/file";
import { photoStore } from "@/lib/photo/store";
import { usePhoto } from "../hooks";
import { Icon } from "../icons";
import { PhotoDialog, type Draft } from "./photo-dialog";

/** The place of the photo on the page: where it is dropped or uploaded and, once there, the way to adjust it. */
export function PhotoSlot({ t }: { t: Dictionary }) {
  const { photo, saving } = usePhoto();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [over, setOver] = useState(false);
  const [reading, setReading] = useState(false);
  const [problem, setProblem] = useState<PhotoErrorCode | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  const editing = draft !== null;

  async function read(file: File | undefined) {
    if (!file) return;
    setProblem(null);
    setReading(true);
    try {
      const picture = await readPhoto(file);
      setDraft((open) => ({ ...picture, crop: WHOLE, shape: open?.shape ?? photoStore.get().photo?.shape ?? "circle" }));
    } catch (error) {
      setProblem(error instanceof PhotoError ? error.code : "unreadable");
    } finally {
      setReading(false);
    }
  }

  // A photo that misses the frame still counts: otherwise the browser would leave the page to open it.
  useEffect(() => {
    const isFile = (event: DragEvent) => event.dataTransfer?.types.includes("Files");
    const onOver = (event: DragEvent) => {
      if (!isFile(event)) return;
      event.preventDefault();
      setOver(true);
    };
    const onLeave = (event: DragEvent) => {
      if (!event.relatedTarget) setOver(false);
    };
    const onDrop = (event: DragEvent) => {
      if (!isFile(event)) return;
      event.preventDefault();
      setOver(false);
      void read(event.dataTransfer?.files[0]);
    };
    window.addEventListener("dragover", onOver);
    window.addEventListener("dragleave", onLeave);
    window.addEventListener("drop", onDrop);
    return () => {
      window.removeEventListener("dragover", onOver);
      window.removeEventListener("dragleave", onLeave);
      window.removeEventListener("drop", onDrop);
    };
  }, []);

  const choose = () => picker.current?.click();
  const bad = problem !== null || saving === "failed";
  const said = reading ? t.photo.reading : problem ? t.photo.errors[problem] : saving === "failed" ? t.photo.notSaved : null;

  return (
    <div className={`photo ${over ? "is-over" : ""}`}>
      <input
        ref={picker}
        type="file"
        accept={PHOTO_TYPES}
        hidden
        onChange={(event) => {
          void read(event.target.files?.[0]);
          // So the same file can be chosen again.
          event.target.value = "";
        }}
      />
      {photo ? (
        <button type="button" className={`photo-done is-${photo.shape}`} aria-label={t.photo.edit} title={t.photo.edit} onClick={() => setDraft(photo)}>
          {/* eslint-disable-next-line @next/next/no-img-element -- it only exists in this browser */}
          <img src={photo.picture} alt="" draggable={false} />
        </button>
      ) : (
        <button type="button" className="photo-empty" aria-label={t.photo.add} aria-describedby="photo-private" onClick={choose}>
          <Icon name="person" size={26} />
          <span>{t.photo.drop}</span>
          <strong>{t.photo.upload}</strong>
        </button>
      )}
      {photo ? null : <p className="photo-note" id="photo-private" hidden={bad && !editing}>{t.photo.private}</p>}
      <p className={`photo-note ${bad ? "is-bad" : ""}`} role="status">{editing ? null : said}</p>
      {/* Out of the page, so it does not take the letter and colours of the CV. */}
      {draft ? createPortal(
        <PhotoDialog
          key={draft.source}
          t={t}
          draft={draft}
          problem={reading || problem ? said : null}
          onChoose={choose}
          onRemove={
            photo
              ? () => {
                  setDraft(null);
                  setProblem(null);
                  void photoStore.remove();
                }
              : undefined
          }
          onClose={() => {
            setDraft(null);
            setProblem(null);
          }}
          onDone={(done: Photo) => {
            setDraft(null);
            setProblem(null);
            void photoStore.set(done);
          }}
        />,
        document.body,
      ) : null}
    </div>
  );
}
