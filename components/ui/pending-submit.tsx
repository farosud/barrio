"use client";

// QA-07: small text/toggle submit buttons (links styled as buttons, notification switches)
// that aren't the pill-shaped Button. Like SubmitButton, they disable themselves while
// their form's server action is in flight, so a second tap can't queue the action again.
import { useFormStatus } from "react-dom";
import type { ButtonHTMLAttributes } from "react";

type PendingSubmitProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "type">;

export function PendingSubmit({ disabled, className = "", ...props }: PendingSubmitProps) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending || disabled}
      aria-disabled={pending}
      className={`disabled:pointer-events-none disabled:opacity-50 ${className}`}
      {...props}
    />
  );
}
