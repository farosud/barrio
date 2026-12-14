import type { HTMLAttributes } from "react";
import { BottomTabBar } from "./bottom-tab-bar";

/** One gray block that pulses. Decorative: the screen announces itself with aria-busy on SkeletonScreen. */
export function Skeleton({ className = "", ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      aria-hidden="true"
      className={`rounded-2xl bg-white/6 motion-safe:animate-[skeleton-pulse_1.6s_ease-in-out_infinite] ${className}`}
      {...props}
    />
  );
}

/** The frame of every loading.tsx: the same column and padding as the real page, and the tab bar so it does not pop in later. */
export function SkeletonScreen({ children, label = "cargando", tabs = true }: { children: React.ReactNode; label?: string; tabs?: boolean }) {
  return (
    <div className="flex flex-1 flex-col" aria-busy="true" aria-label={label} role="status">
      <main className="flex-1 space-y-5 px-[22px] pt-[max(24px,env(safe-area-inset-top))] pb-10">{children}</main>
      {tabs ? (
        // Decorative copy of the tab bar so it does not pop in later; hidden from assistive tech and clicks so tests and people only meet the real one.
        <div aria-hidden="true" inert>
          <BottomTabBar />
        </div>
      ) : null}
    </div>
  );
}

function TitleSkeleton({ width = "w-48" }: { width?: string }) {
  return <Skeleton className={`h-9 ${width}`} />;
}

/** A row with a 40px circle and two lines (avisos, members, profile rows). */
function RowSkeleton() {
  return (
    <div className="flex items-center gap-3.5 py-2">
      <Skeleton className="h-10 w-10 rounded-full" />
      <div className="flex-1 space-y-2">
        <Skeleton className="h-4 w-2/3" />
        <Skeleton className="h-3 w-1/2" />
      </div>
    </div>
  );
}

/** The week: title, 7-day strip, a hero card and a few compact rows (mockup 04). */
export function FeedSkeleton() {
  return (
    <SkeletonScreen label="cargando la semana">
      <TitleSkeleton width="w-64" />
      <div className="flex gap-2">
        {Array.from({ length: 7 }, (_, i) => (
          <Skeleton key={i} className="h-16 flex-1 rounded-full" />
        ))}
      </div>
      <Skeleton className="h-56 w-full rounded-[28px]" />
      {Array.from({ length: 3 }, (_, i) => (
        <div key={i} className="flex items-center gap-3.5">
          <Skeleton className="h-14 w-14 shrink-0" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-3/4" />
            <Skeleton className="h-3 w-1/2" />
          </div>
          <Skeleton className="h-9 w-16 rounded-full" />
        </div>
      ))}
    </SkeletonScreen>
  );
}

/** A plan page (mockup 05, #106): a full-bleed hero with the back and "..." buttons, chips, title and host line, then the 2x2 facts card, who is going and the main button. */
export function PlanSkeleton() {
  return (
    <div className="flex flex-1 flex-col" aria-busy="true" aria-label="cargando el plan" role="status">
      <section className="relative flex min-h-[300px] flex-col justify-end gap-3 bg-white/4 px-[22px] pt-[max(72px,calc(env(safe-area-inset-top)+64px))] pb-5">
        <Skeleton className="absolute top-[max(12px,env(safe-area-inset-top))] left-[22px] h-11 w-11 rounded-full" />
        <Skeleton className="absolute top-[max(12px,env(safe-area-inset-top))] right-[22px] h-11 w-11 rounded-full" />
        <div className="flex gap-2">
          <Skeleton className="h-8 w-20 rounded-full" />
          <Skeleton className="h-8 w-24 rounded-full" />
        </div>
        <Skeleton className="h-9 w-4/5" />
        <Skeleton className="h-9 w-1/2" />
        <div className="flex items-center gap-2.5">
          <Skeleton className="h-7 w-7 rounded-full" />
          <Skeleton className="h-4 w-40" />
        </div>
      </section>
      <main className="flex-1 space-y-4 px-[22px] pt-4 pb-6">
        <div className="grid grid-cols-2 gap-x-4 gap-y-4 rounded-card border border-line bg-bg-card p-5">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="space-y-2">
              <Skeleton className="h-3 w-12" />
              <Skeleton className="h-4 w-24" />
            </div>
          ))}
        </div>
        <div className="flex items-center gap-3">
          <div className="flex -space-x-2">
            {Array.from({ length: 3 }, (_, i) => (
              <Skeleton key={i} className="h-9 w-9 rounded-full ring-2 ring-bg-base" />
            ))}
          </div>
          <Skeleton className="h-4 w-28" />
        </div>
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-14 w-full rounded-full" />
      </main>
      <div aria-hidden="true" inert>
        <BottomTabBar />
      </div>
    </div>
  );
}

/** Panel home: title, tab pills, four stat tiles and a few rows (mockup 09). */
export function PanelSkeleton() {
  return (
    <SkeletonScreen label="cargando el panel">
      <TitleSkeleton />
      <Skeleton className="h-14 w-full rounded-full" />
      <div className="grid grid-cols-2 gap-3">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-[116px] rounded-[24px]" />
        ))}
      </div>
      <Skeleton className="h-5 w-32" />
      <RowSkeleton />
      <RowSkeleton />
    </SkeletonScreen>
  );
}

/** Any titled list: avisos, profile sections, queue, requests. */
export function ListSkeleton({ label = "cargando", rows = 5 }: { label?: string; rows?: number }) {
  return (
    <SkeletonScreen label={label}>
      <TitleSkeleton />
      <Skeleton className="h-4 w-2/3" />
      <div className="space-y-1 pt-2">
        {Array.from({ length: rows }, (_, i) => (
          <RowSkeleton key={i} />
        ))}
      </div>
    </SkeletonScreen>
  );
}
