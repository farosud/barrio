import type { HTMLAttributes } from "react";

/**
 * The bottom-pinned action area of a flow (onboarding, forms): the main
 * button stays in reach while the page scrolls, sits clear of the iPhone home
 * indicator, and fades the content out behind it. Use it as the last child of
 * a flex column that has the 22px screen padding (it bleeds into that padding).
 */
export function StickyCta({ className = "", ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      data-slot="sticky-cta"
      className={`sticky bottom-0 z-10 -mx-[22px] mt-auto space-y-1 bg-gradient-to-t from-bg-base from-75% to-transparent px-[22px] pt-8 pb-[max(16px,env(safe-area-inset-bottom))] ${className}`}
      {...props}
    />
  );
}
