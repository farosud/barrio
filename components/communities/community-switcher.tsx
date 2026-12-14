"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import type React from "react";
import { buttonClassName } from "@/components/ui/button";
import { FIELD_CLASS } from "@/components/ui/field-styles";
import type { MemberCommunity } from "@/lib/communities/service";

type CommunitySwitcherProps = {
  communities: MemberCommunity[];
  currentSlug?: string;
  /** Rendered at the right end of the pill's row (the feed's bell and avatar, mockup 04). */
  trailing?: React.ReactNode;
};

const TILE_GRADIENTS = [
  "from-[#ff8a3d] to-[#c2410c]",
  "from-[#34d399] to-[#047857]",
  "from-[#a78bfa] to-[#6d28d9]",
  "from-[#60a5fa] to-[#1d4ed8]",
  "from-[#f472b6] to-[#be185d]",
  "from-[#fbbf24] to-[#b45309]",
];

function tileGradient(id: string): string {
  let hash = 0;
  for (const ch of id) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return TILE_GRADIENTS[hash % TILE_GRADIENTS.length];
}

/**
 * Mockup 08: the current community as a "faro ▾" pill that opens a bottom
 * sheet listing the member's communities, plus "crear comunidad" and
 * "unirme con código" (an invite code opens /invite/<code>).
 */
export function CommunitySwitcher({ communities, currentSlug, trailing }: CommunitySwitcherProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  const [code, setCode] = useState("");
  if (communities.length === 0) return null;
  const current = communities.find((c) => c.slug === currentSlug) ?? communities[0];

  const close = () => dialogRef.current?.close();

  return (
    <div className="flex items-center justify-between gap-3 px-[22px] pt-[max(12px,env(safe-area-inset-top))] pb-1">
      <button
        type="button"
        aria-haspopup="dialog"
        aria-label={`${current.name.toLowerCase()}, cambiar de comunidad`}
        onClick={() => dialogRef.current?.showModal()}
        className="inline-flex h-[38px] items-center gap-1.5 rounded-full border border-line-strong bg-white/8 pr-3 pl-4 text-button-sm lowercase transition active:scale-[0.98] focus-visible:ring-2 focus-visible:ring-accent-warm focus-visible:outline-none"
      >
        {current.name}
        <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4 text-text-tertiary" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>

      {trailing ? <div className="flex shrink-0 items-center gap-2">{trailing}</div> : null}

      <dialog
        ref={dialogRef}
        aria-label="tus comunidades"
        onClick={(event) => {
          if (event.target === dialogRef.current) close();
        }}
        className="fixed inset-x-0 top-auto bottom-0 m-0 mx-auto max-h-[85dvh] w-full max-w-[480px] overflow-y-auto rounded-t-[28px] bg-bg-sheet p-0 text-text-primary shadow-sheet backdrop:bg-black/55 open:animate-[sheet-in_320ms_cubic-bezier(.2,.9,.3,1.1)] motion-reduce:open:animate-none"
      >
        <div className="space-y-4 px-[22px] pt-3 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
          <div aria-hidden="true" className="mx-auto h-1 w-10 rounded-full bg-white/15" />
          <div className="space-y-1">
            <h2 className="text-title-detail lowercase">tus comunidades</h2>
            <p className="text-body text-text-secondary">cada una con su semana, su gente y sus reglas.</p>
          </div>
          <ul className="space-y-1">
            {communities.map((community) => {
              const isCurrent = community.slug === current.slug;
              return (
                <li key={community.id}>
                  <Link
                    href={`/c/${community.slug}`}
                    onClick={close}
                    aria-current={isCurrent ? "page" : undefined}
                    className={`flex min-h-16 items-center gap-3 rounded-[20px] px-3 py-2 focus-visible:ring-2 focus-visible:ring-accent-warm focus-visible:outline-none ${isCurrent ? "bg-bg-raised" : "hover:bg-white/5"}`}
                  >
                    <span aria-hidden="true" className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br text-heading text-white ${tileGradient(community.id)}`}>
                      {community.name.charAt(0).toUpperCase()}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-heading lowercase">{community.name}</span>
                    {isCurrent ? (
                      <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="m5 12 5 5 9-10" />
                      </svg>
                    ) : null}
                  </Link>
                </li>
              );
            })}
          </ul>
          <form
            className="flex gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              const trimmed = code.trim();
              if (!trimmed) return;
              close();
              router.push(`/invite/${encodeURIComponent(trimmed)}`);
            }}
          >
            <input
              aria-label="código de invitación"
              placeholder="código de invitación"
              value={code}
              onChange={(event) => setCode(event.target.value)}
              className={`${FIELD_CLASS} h-11 flex-1`}
            />
            <button type="submit" className={buttonClassName("secondary", "md")}>
              unirme
            </button>
          </form>
          <Link href="/comunidades/nueva" onClick={close} className={buttonClassName("primary", "lg", "w-full")}>
            + crear comunidad
          </Link>
        </div>
      </dialog>
    </div>
  );
}
