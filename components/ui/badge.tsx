import type { HTMLAttributes } from "react";

export type BadgeTone = "neutral" | "accent" | "success" | "warning" | "danger";

const TONES: Record<BadgeTone, string> = {
  neutral: "bg-white/8 text-[#e9e9ec] border-line-strong",
  accent: "bg-accent-warm/12 text-accent-reason border-warning-line",
  success: "bg-success-surface text-success border-transparent",
  warning: "bg-warning-surface text-warning border-warning-line",
  danger: "bg-danger-surface text-danger border-transparent",
};

/** A non-interactive label ("online", "2 de 12", "pendiente"). Chips are for choices; badges are for facts. */
export function Badge({ tone = "neutral", className = "", ...props }: HTMLAttributes<HTMLSpanElement> & { tone?: BadgeTone }) {
  return (
    <span
      className={`inline-flex h-6 shrink-0 items-center whitespace-nowrap rounded-full border px-2.5 text-caption font-medium ${TONES[tone]} ${className}`}
      {...props}
    />
  );
}
