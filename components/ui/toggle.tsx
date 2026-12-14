"use client";

import { useFormStatus } from "react-dom";

type ToggleProps = {
  /** The saved state (what assistive tech reads). While the surrounding form's action runs, the switch already draws the flipped state. */
  checked: boolean;
  /** What the switch controls; read out as its name ("recordatorios, en la app"). */
  label: string;
  size?: "md" | "sm";
  disabled?: boolean;
  /** "submit" flips it by posting the surrounding form's server action; "button" is for client handlers. */
  type?: "submit" | "button";
  onClick?: () => void;
  className?: string;
};

const TRACK = {
  md: "h-[31px] w-[51px]",
  sm: "h-[26px] w-[44px]",
};
const KNOB = {
  md: "h-[27px] w-[27px]",
  sm: "h-[22px] w-[22px]",
};
const SHIFT = {
  md: "translate-x-5",
  sm: "translate-x-[18px]",
};

/**
 * The spec's switch (mockup 15): 51x31, charcoal track when off, white when
 * on, with the knob swapping colors. A real role="switch" button: it works
 * with no JavaScript inside a server-action form (the form posts the current
 * state and the action flips it), and it moves the moment you tap while the
 * action runs.
 */
export function Toggle({ checked, label, size = "md", disabled = false, type = "submit", onClick, className = "" }: ToggleProps) {
  const { pending } = useFormStatus();
  const shown = type === "submit" && pending ? !checked : checked;
  return (
    <button
      type={type}
      role="switch"
      aria-checked={checked}
      aria-busy={pending || undefined}
      aria-label={label}
      disabled={disabled || (type === "submit" && pending)}
      onClick={onClick}
      className={`relative inline-flex shrink-0 items-center rounded-full p-0.5 transition-colors duration-200 before:absolute before:-inset-2 before:content-[''] focus-visible:ring-2 focus-visible:ring-accent-warm focus-visible:ring-offset-2 focus-visible:ring-offset-bg-base focus-visible:outline-none disabled:cursor-not-allowed motion-reduce:transition-none ${TRACK[size]} ${shown ? "bg-white" : "bg-bg-raised"} ${disabled ? "opacity-50" : ""} ${className}`}
    >
      <span
        aria-hidden="true"
        className={`block rounded-full shadow-sm transition-transform duration-200 motion-reduce:transition-none ${KNOB[size]} ${shown ? `${SHIFT[size]} bg-bg-base` : "translate-x-0 bg-white"}`}
      />
    </button>
  );
}
