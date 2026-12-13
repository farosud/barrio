"use client";

import { useFormStatus } from "react-dom";
import { Button } from "./button";
import type { ComponentProps } from "react";

type SubmitButtonProps = Omit<ComponentProps<typeof Button>, "type"> & {
  /** Label shown while the form's server action is running. */
  pendingLabel?: string;
};

/**
 * A submit button that disables itself while its form's server action is in
 * flight. Without this, a second tap on a slow connection queues another
 * action (and another redirect) before the first one's navigation lands, and
 * the screen looks like nothing happened.
 */
export function SubmitButton({ children, pendingLabel, disabled, ...props }: SubmitButtonProps) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" disabled={pending || disabled} aria-disabled={pending} {...props}>
      {pending && pendingLabel ? pendingLabel : children}
    </Button>
  );
}
