"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";

type Action = { label: string; onClick: () => void; tone?: "main" | "danger"; disabled?: boolean };

/** Native modal: it traps focus and closes with Escape. */
export function Dialog({ title, children, actions, onClose }: {
  title: string;
  children: ReactNode;
  actions: Action[];
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    const opener = document.activeElement;
    if (dialog && !dialog.open) dialog.showModal();
    return () => {
      dialog?.close();
      // By now the dialog is out of the page, so the browser no longer gives focus back by itself.
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);

  return (
    <dialog
      ref={ref}
      className="dialog"
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        // React also tells the dialog that this one was opened from.
        if (event.target === ref.current) onClose();
      }}
      onClick={(event) => {
        if (event.target === ref.current) onClose();
      }}
    >
      <div className="dialog-body">
        <h2 id={titleId}>{title}</h2>
        {children}
        <div className="dialog-actions">
          {actions.map((action) => (
            <button key={action.label} type="button" className={`btn btn-${action.tone ?? "plain"}`} disabled={action.disabled} onClick={action.onClick}>
              {action.label}
            </button>
          ))}
        </div>
      </div>
    </dialog>
  );
}
