import type { HTMLAttributes } from "react";

/**
 * Spec 7 frosted card: warm light glass (rgba(245,240,232,.86), 18px blur)
 * with dark text. Wrap keywords in <mark> to get the #FFD9A8 highlight.
 */
export function FrostedCard({ className = "", ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={`rounded-frost bg-glass p-[18px] text-glass-ink backdrop-blur-[18px] [&_mark]:rounded-[5px] [&_mark]:bg-highlight [&_mark]:px-1 [&_mark]:font-semibold [&_mark]:text-glass-ink ${className}`}
      {...props}
    />
  );
}
