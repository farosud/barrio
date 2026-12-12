// A Chip (components/ui/chip.tsx) that works as a real checkbox/radio input
// so onboarding's multi-select screens need no client-side script: Tailwind's
// peer-checked variant does the styling.
import type { InputHTMLAttributes } from "react";

type ChipInputProps = Omit<InputHTMLAttributes<HTMLInputElement>, "className" | "type"> & {
  type: "checkbox" | "radio";
  label: string;
};

export function ChipInput({ label, type, ...props }: ChipInputProps) {
  return (
    <label className="inline-block">
      <input type={type} className="peer sr-only" {...props} />
      <span className="inline-flex h-9 cursor-pointer items-center justify-center rounded-full border border-white/10 bg-bg-card px-4 text-sm font-medium text-text-muted transition-colors peer-checked:border-accent-warm peer-checked:bg-accent-warm/10 peer-checked:font-semibold peer-checked:text-highlight peer-focus-visible:ring-2 peer-focus-visible:ring-accent-warm peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-bg-base hover:text-text-primary">
        {label}
      </span>
    </label>
  );
}
