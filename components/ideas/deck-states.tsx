"use client";

import Link from "next/link";
import { buttonClassName } from "@/components/ui/button";
import type { ApiDividerCard } from "@/lib/suggestions/api";

function Centered({ children, testId }: { children: React.ReactNode; testId?: string }) {
  return (
    <div data-testid={testId} className="flex h-full w-full flex-col items-center justify-center gap-5 px-[22px] text-center">
      {children}
    </div>
  );
}

/** Every 6th slot (spec 2.2). Its one button is the only primary on the card. */
export function DividerCard({ card, communitySlug, communityName, formHref }: { card: ApiDividerCard; communitySlug: string; communityName: string; formHref: string }) {
  if (card.variant === "this_week" && card.weekPlanCount) {
    return (
      <Centered testId="idea-divider">
        <p className="text-title-detail">esta semana en {communityName} ya hay {card.weekPlanCount === 1 ? "1 plan" : `${card.weekPlanCount} planes`}</p>
        <Link href={`/c/${communitySlug}`} className={buttonClassName("secondary", "lg")}>
          ver la semana
        </Link>
      </Centered>
    );
  }
  return (
    <Centered testId="idea-divider">
      <p className="text-title-detail">¿ninguna te cierra?</p>
      <p className="text-body text-text-secondary">armá el tuyo desde cero, en un minuto.</p>
      <Link href={formHref} className={buttonClassName("primary", "lg")}>
        armar desde cero
      </Link>
    </Centered>
  );
}

/** The same box as a real card, so swapping in content moves nothing (spec section 6). */
export function SkeletonCard() {
  return (
    <div aria-hidden="true" data-testid="idea-skeleton" className="relative h-full w-full overflow-hidden">
      <div className="absolute inset-0 bg-white/5 motion-safe:animate-[skeleton-pulse_1.6s_ease-in-out_infinite]" />
      <div className="absolute bottom-4 left-0 flex flex-col gap-3 pr-[84px] pl-[18px]">
        <div className="h-4 w-40 rounded-full bg-white/8" />
        <div className="h-7 w-60 max-w-full rounded-xl bg-white/8" />
        <div className="h-7 w-44 rounded-xl bg-white/8" />
        <div className="h-4 w-48 rounded-full bg-white/6" />
        <div className="h-7 w-24 rounded-full bg-white/6" />
      </div>
      <div className="absolute right-1.5 bottom-4 flex w-[68px] flex-col items-center gap-3">
        <div className="h-12 w-12 rounded-full border border-white/10" />
        <div className="h-14 w-14 rounded-full border border-white/10" />
        <div className="h-12 w-12 rounded-full border border-white/10" />
        <div className="h-12 w-12 rounded-full border border-white/10" />
      </div>
    </div>
  );
}

export function EmptyDeckCard({ formHref, linkHref }: { formHref: string; linkHref: string }) {
  return (
    <Centered testId="ideas-empty">
      <p className="text-title-detail">todavía no tenemos ideas para tu zona</p>
      <Link href={formHref} className={buttonClassName("primary", "lg")}>
        armar desde cero
      </Link>
      <Link href={linkHref} className={buttonClassName("tertiary", "md")}>
        pegar un link
      </Link>
    </Centered>
  );
}

export function ErrorCard({ onRetry }: { onRetry: () => void }) {
  return (
    <Centered testId="ideas-error">
      <p className="text-title-detail">no pudimos traer más ideas</p>
      <button type="button" onClick={onRetry} className={buttonClassName("secondary", "lg")}>
        reintentar
      </button>
    </Centered>
  );
}

