// A Chip (components/ui/chip.tsx) that works as a real checkbox/radio input
// so onboarding's multi-select screens need no client-side script: Tailwind's
// peer-checked variant does the styling.
import type { InputHTMLAttributes } from "react";

type ChipInputProps = Omit<InputHTMLAttributes<HTMLInputElement>, "className" | "type" | "size"> & {
  type: "checkbox" | "radio";
  label: string;
  /** "lg" is the 44px onboarding chip (mockup 02); "md" is the 34px chip for dense forms. */
  size?: "md" | "lg";
};

const SIZES = { md: "h-[34px] px-4 text-sm", lg: "h-11 px-5 text-[15px]" };

export function ChipInput({ label, type, size = "md", ...props }: ChipInputProps) {
  return (
    <label className="inline-block py-[5px]">
      <input type={type} className="peer sr-only" {...props} />
      <span
        className={`inline-flex cursor-pointer items-center justify-center rounded-full border border-line-strong bg-white/8 text-[#e9e9ec] transition-colors peer-checked:border-white peer-checked:bg-white peer-checked:font-semibold peer-checked:text-bg-base peer-focus-visible:ring-2 peer-focus-visible:ring-accent-warm peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-bg-base hover:bg-white/12 motion-reduce:transition-none ${SIZES[size]}`}
      >
        {label}
      </span>
    </label>
  );
}
