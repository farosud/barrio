"use client";

import { useRef } from "react";
import type React from "react";

/**
 * A round "⋯" button that opens a bottom sheet (native <dialog>, same look
 * as the community switcher). Holds the secondary actions a screen used to
 * pile up as underlined links: calendar, hide, report, block, cancel.
 */
export function ActionSheet({
  label = "más opciones",
  title,
  children,
  triggerClassName = "bg-bg-card",
}: {
  label?: string;
  title: string;
  children: React.ReactNode;
  triggerClassName?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-label={label}
        onClick={() => ref.current?.showModal()}
        className={
          "inline-flex h-11 w-11 items-center justify-center rounded-full text-text-primary transition active:scale-95 focus-visible:ring-2 focus-visible:ring-accent-warm focus-visible:outline-none motion-reduce:transition-none " +
          triggerClassName
        }
      >
        <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor">
          <circle cx="5" cy="12" r="1.8" />
          <circle cx="12" cy="12" r="1.8" />
          <circle cx="19" cy="12" r="1.8" />
        </svg>
      </button>
      <dialog
        ref={ref}
        aria-label={title}
        onClick={(event) => {
          if (event.target === ref.current) ref.current?.close();
        }}
        className="fixed inset-x-0 top-auto bottom-0 m-0 mx-auto max-h-[85dvh] w-full max-w-[480px] overflow-y-auto rounded-t-[28px] bg-bg-sheet p-0 text-text-primary shadow-sheet backdrop:bg-black/55 open:animate-[sheet-in_320ms_cubic-bezier(.2,.9,.3,1.1)] motion-reduce:open:animate-none"
      >
        <div className="space-y-4 px-[22px] pt-3 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
          <div aria-hidden="true" className="mx-auto h-1 w-10 rounded-full bg-white/15" />
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-title-detail lowercase">{title}</h2>
            <button
              type="button"
              aria-label="cerrar"
              onClick={() => ref.current?.close()}
              className="inline-flex h-11 w-11 items-center justify-center rounded-full text-heading text-text-tertiary hover:text-text-primary"
            >
              ×
            </button>
          </div>
          {children}
        </div>
      </dialog>
    </>
  );
}
