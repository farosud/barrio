"use client";

import Link from "next/link";
import { useRef } from "react";
import { SHEET_ROW_CLASS } from "@/components/ui/sheet-styles";

/** The glass + in the ideas header: start from scratch, or paste a Luma/Meetup/Eventbrite link. */
export function CreateMenu({ formHref, linkHref }: { formHref: string; linkHref: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-label="crear un plan propio"
        onClick={() => ref.current?.showModal()}
        className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-white/14 text-2xl leading-none text-white backdrop-blur-md transition active:scale-95 focus-visible:ring-2 focus-visible:ring-accent-warm focus-visible:outline-none motion-reduce:transition-none"
      >
        <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round">
          <path d="M12 5v14M5 12h14" />
        </svg>
      </button>
      <dialog
        ref={ref}
        aria-label="crear un plan"
        onClick={(event) => {
          if (event.target === ref.current) ref.current?.close();
        }}
        className="fixed inset-x-0 top-auto bottom-0 m-0 mx-auto w-full max-w-[480px] rounded-t-[28px] bg-bg-sheet p-0 text-text-primary shadow-sheet backdrop:bg-black/55 open:animate-[sheet-in_320ms_cubic-bezier(.2,.9,.3,1.1)] motion-reduce:open:animate-none"
      >
        <div className="space-y-3 px-[22px] pt-3 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
          <div aria-hidden="true" className="mx-auto h-1 w-10 rounded-full bg-white/15" />
          <h2 className="text-title-2">crear un plan</h2>
          <div className="space-y-2">
            <Link href={formHref} className={SHEET_ROW_CLASS}>
              armar desde cero
            </Link>
            <Link href={linkHref} className={SHEET_ROW_CLASS}>
              pegar un link
            </Link>
          </div>
          <button type="button" onClick={() => ref.current?.close()} className="mx-auto block min-h-11 px-4 text-text-secondary">
            cancelar
          </button>
        </div>
      </dialog>
    </>
  );
}
