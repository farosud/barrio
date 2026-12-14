import type { HTMLAttributes } from "react";

/** Spec 7 card: #18181B, 24px radius, hairline border, 16px padding. */
export function Card({ className = "", ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div data-slot="card" className={`rounded-card border border-line bg-bg-card p-4 ${className}`} {...props} />;
}
