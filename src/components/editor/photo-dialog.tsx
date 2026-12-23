import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import type { Dictionary } from "@/i18n";
import { clampCrop, MAX_ZOOM, pan, placement, WHOLE, zoomTo } from "@/lib/photo/crop";
import { cutPhoto, type Photo } from "@/lib/photo/file";
import { Dialog } from "../dialog";
import { HoldButton } from "./hold-button";

/** A photo still without its cut. */
export type Draft = Omit<Photo, "picture">;

type Props = {
  t: Dictionary;
  draft: Draft;
  /** What went wrong with another file chosen from here. */
  problem: string | null;
  onChoose: () => void;
  /** Missing while there is no photo on the page. */
  onRemove?: () => void;
  onClose: () => void;
  onDone: (photo: Photo) => void;
};

const STEP = 0.04;
const percent = (part: number) => `${part * 100}%`;

/** Move, zoom and shape of the photo. The frame shows exactly what the CV will have. */
export function PhotoDialog({ t, draft, problem, onChoose, onRemove, onClose, onDone }: Props) {
  const { size, source } = draft;
  const [crop, setCrop] = useState(() => clampCrop(draft.crop, size));
  const [shape, setShape] = useState(draft.shape);
  const [failed, setFailed] = useState(false);
  const frame = useRef<HTMLDivElement>(null);
  const fingers = useRef(new Map<number, { x: number; y: number }>());
  const hint = useId();
  const spot = placement(crop, size);

  /** A point of the screen, from the centre of the frame and in parts of its side. */
  function inFrame(x: number, y: number) {
    const box = frame.current!.getBoundingClientRect();
    return { right: (x - box.left) / box.width - 0.5, down: (y - box.top) / box.height - 0.5 };
  }

  // React listens to the wheel without being able to stop the page from scrolling.
  useEffect(() => {
    const target = frame.current;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const { right, down } = inFrame(event.clientX, event.clientY);
      // Some mice count lines and not pixels.
      const distance = event.deltaY * (event.deltaMode === 1 ? 30 : 1);
      setCrop((now) => zoomTo(now, size, now.zoom * Math.exp(-distance / 600), right, down));
    };
    target?.addEventListener("wheel", onWheel, { passive: false });
    return () => target?.removeEventListener("wheel", onWheel);
  }, [size]);

  function onPointerMove(event: PointerEvent) {
    const before = [...fingers.current.values()];
    const from = fingers.current.get(event.pointerId);
    if (!from) return;
    fingers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const after = [...fingers.current.values()];
    const side = frame.current!.clientWidth;
    const middle = (all: typeof after) => ({ x: all.reduce((sum, p) => sum + p.x, 0) / all.length, y: all.reduce((sum, p) => sum + p.y, 0) / all.length });
    const spread = (all: typeof after) => (all.length < 2 ? 1 : Math.max(1, Math.hypot(all[0].x - all[1].x, all[0].y - all[1].y)));
    const [was, is] = [middle(before), middle(after)];
    const { right, down } = inFrame(is.x, is.y);
    const grown = spread(after) / spread(before);
    setCrop((now) => {
      const moved = pan(now, size, (is.x - was.x) / side, (is.y - was.y) / side);
      return zoomTo(moved, size, moved.zoom * grown, right, down);
    });
  }

  const lift = (event: PointerEvent) => void fingers.current.delete(event.pointerId);

  function onKeyDown(event: KeyboardEvent) {
    const moves: Record<string, [number, number]> = { ArrowLeft: [-STEP, 0], ArrowRight: [STEP, 0], ArrowUp: [0, -STEP], ArrowDown: [0, STEP] };
    const move = moves[event.key];
    if (move) setCrop((now) => pan(now, size, ...move));
    else if (event.key === "+" || event.key === "=") setCrop((now) => zoomTo(now, size, now.zoom + 0.1));
    else if (event.key === "-") setCrop((now) => zoomTo(now, size, now.zoom - 0.1));
    else return;
    event.preventDefault();
  }

  async function save() {
    try {
      const done = { source, size, crop, shape };
      onDone({ ...done, picture: await cutPhoto(done) });
    } catch {
      setFailed(true);
    }
  }

  const said = failed ? t.photo.errors.unreadable : problem;

  return (
    <Dialog
      title={t.photo.title}
      onClose={onClose}
      actions={[{ label: t.cancel, onClick: onClose }, { label: t.photo.save, tone: "main", onClick: () => void save() }]}
    >
      <div
        ref={frame}
        className={`photo-frame is-${shape}`}
        role="group"
        tabIndex={0}
        aria-label={t.photo.frame}
        aria-describedby={hint}
        onKeyDown={onKeyDown}
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          fingers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
        }}
        onPointerMove={onPointerMove}
        onPointerUp={lift}
        onPointerCancel={lift}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- it only exists in this browser */}
        <img
          src={source}
          alt=""
          draggable={false}
          style={{ width: percent(spot.width), height: percent(spot.height), left: percent(spot.left), top: percent(spot.top) }}
        />
      </div>
      <p className="photo-hint" id={hint}>{t.photo.hint}</p>

      <label className="photo-zoom">
        {t.photo.zoom}
        <input
          type="range"
          min={1}
          max={MAX_ZOOM}
          step={0.01}
          value={crop.zoom}
          aria-valuetext={`${Math.round(crop.zoom * 100)}%`}
          onChange={(event) => setCrop(zoomTo(crop, size, Number(event.target.value)))}
        />
      </label>
      <div className="choice" role="group" aria-label={t.photo.shape}>
        <span aria-hidden="true">{t.photo.shape}</span>
        {(["circle", "rounded"] as const).map((name) => (
          <button key={name} type="button" aria-pressed={shape === name} onClick={() => setShape(name)}>{t.photo[name]}</button>
        ))}
      </div>
      <div className="photo-more">
        <button type="button" className="link" onClick={() => setCrop(WHOLE)}>{t.photo.reset}</button>
        <button type="button" className="link" onClick={onChoose}>{t.photo.change}</button>
        {onRemove ? (
          <HoldButton t={t} className="link" label={t.photo.remove} ask={{ title: t.hold.ask(t.photo.remove), text: t.hold.photo, go: t.hold.go }} onErase={onRemove}>
            {t.photo.remove}
          </HoldButton>
        ) : null}
      </div>
      <p className="photo-error" role="status">{said}</p>
      <p className="photo-hint">{t.photo.private} {t.photo.region}</p>
    </Dialog>
  );
}
