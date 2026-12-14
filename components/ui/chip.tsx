import type { ButtonHTMLAttributes } from "react";

type ChipProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  selected?: boolean;
};

/** Spec 7 chip (34px to the eye, 44px to the finger via the ::after hit area): selected is white with dark text; unselected is a faint pill. For choices and filters only - use Badge for labels. */
export const CHIP_BASE =
  "relative inline-flex h-[34px] shrink-0 items-center justify-center whitespace-nowrap rounded-full border px-4 text-label transition-colors motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-warm focus-visible:ring-offset-2 focus-visible:ring-offset-bg-base after:absolute after:inset-x-0 after:-inset-y-[5px] after:content-['']";
export const CHIP_SELECTED = "border-white bg-white font-semibold text-bg-base";
export const CHIP_UNSELECTED = "border-line-strong bg-white/8 text-[#e9e9ec] hover:bg-white/12";

export function Chip({ selected = false, className = "", type = "button", ...props }: ChipProps) {
  return (
    <button
      type={type}
      aria-pressed={selected}
      className={`${CHIP_BASE} ${selected ? CHIP_SELECTED : CHIP_UNSELECTED} ${className}`}
      {...props}
    />
  );
}
