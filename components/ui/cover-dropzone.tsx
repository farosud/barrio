"use client";

import { useRef, useState, type ReactNode } from "react";
import { COVER_ACCEPT } from "@/lib/events/cover";

const IMAGE_ICON = (
  <svg aria-hidden="true" viewBox="0 0 24 24" className="h-7 w-7 text-text-muted" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
    <rect x="3.5" y="4.5" width="17" height="15" rx="3" />
    <circle cx="9" cy="10" r="1.6" />
    <path d="m4 17 5-5 4 4 3-3 4 4" />
  </svg>
);

type CoverDropzoneProps = {
  /** An image to show: a signed URL (edit) or an object URL of the file just picked (propose). */
  previewUrl?: string | null;
  /** The picked file's name, shown under the picture when there is no saved cover yet. */
  fileName?: string | null;
  busy?: boolean;
  /** Called with the picked or dropped file. */
  onFile: (file: File) => void;
  /** Shown as a "sacar" button when there is a picture and it can be removed. */
  onRemove?: () => void;
  removeLabel?: string;
  /** Read out as the file control's name. */
  ariaLabel?: string;
  /** Alt text of the picture, also what tests and screen readers find it by. */
  previewAlt?: string;
  children?: ReactNode;
};

/**
 * The cover picker: a dashed Spanish drop area instead of the browser's
 * "Choose File" control. Tapping it opens the file picker; on a computer a
 * dropped image works too. The real <input type="file"> stays in the page
 * (visually hidden) so keyboards and screen readers reach it.
 */
export function CoverDropzone({ previewUrl, fileName, busy = false, onFile, onRemove, removeLabel = "sacar portada", ariaLabel = "elegir imagen de portada", previewAlt = "portada del plan", children }: CoverDropzoneProps) {
  const input = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  function pick(file: File | undefined) {
    if (file) onFile(file);
    if (input.current) input.current.value = "";
  }

  return (
    <div className="space-y-2.5">
      <label
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          pick(event.dataTransfer.files[0]);
        }}
        className={`relative flex cursor-pointer flex-col items-center justify-center overflow-hidden rounded-card border-[1.5px] border-dashed text-center transition-colors focus-within:ring-2 focus-within:ring-accent-warm motion-reduce:transition-none ${
          previewUrl ? "aspect-[16/9] border-line-strong" : "min-h-[132px] gap-1 px-6 py-6"
        } ${dragging ? "border-white bg-white/8" : "border-line-strong bg-bg-card hover:bg-bg-raised"} ${busy ? "pointer-events-none opacity-60" : ""}`}
      >
        {previewUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- a blob: URL or a short-lived signed URL from a private bucket, nothing for next/image to optimize
          <img src={previewUrl} alt={previewAlt} className="absolute inset-0 h-full w-full object-cover" />
        ) : (
          <>
            {IMAGE_ICON}
            <span className="text-[15px] font-semibold">elegir imagen</span>
            <span className="text-xs text-text-muted">JPG, PNG o WebP, hasta 5 MB</span>
          </>
        )}
        {previewUrl ? (
          <span className="absolute right-3 bottom-3 rounded-full bg-bg-base/75 px-3.5 py-1.5 text-sm font-semibold backdrop-blur">{busy ? "subiendo…" : "cambiar imagen"}</span>
        ) : null}
        <input
          ref={input}
          type="file"
          accept={COVER_ACCEPT}
          disabled={busy}
          aria-label={ariaLabel}
          onChange={(event) => pick(event.target.files?.[0])}
          className="sr-only"
        />
      </label>
      {fileName && previewUrl ? <p className="truncate text-xs text-text-muted">{fileName}</p> : null}
      {children}
      {onRemove && previewUrl ? (
        <button
          type="button"
          onClick={onRemove}
          disabled={busy}
          className="inline-flex h-11 items-center rounded-full bg-bg-raised px-5 text-sm font-semibold text-text-primary transition-colors hover:bg-bg-raised/80 focus-visible:ring-2 focus-visible:ring-accent-warm focus-visible:outline-none disabled:opacity-50"
        >
          {removeLabel}
        </button>
      ) : null}
    </div>
  );
}
