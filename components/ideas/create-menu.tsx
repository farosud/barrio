"use client";

import Link from "next/link";
import type { RefObject } from "react";
import { SHEET_ROW_CLASS } from "@/components/ui/sheet-styles";

/** The "crear un plan" sheet: start from scratch, or paste a Luma/Meetup/Eventbrite link. Opened by the + at the bottom of each card's right rail. */
export function CreateSheet({ dialogRef, formHref, linkHref }: { dialogRef: RefObject<HTMLDialogElement | null>; formHref: string; linkHref: string }) {
  return (
    <dialog
      ref={dialogRef}
      aria-label="crear un plan"
      onClick={(event) => {
        if (event.target === dialogRef.current) dialogRef.current?.close();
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
        <button type="button" onClick={() => dialogRef.current?.close()} className="mx-auto block min-h-11 px-4 text-text-secondary">
          cancelar
        </button>
      </div>
    </dialog>
  );
}
