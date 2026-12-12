import type { HTMLAttributes } from "react";

export function FrostedCard({
  className = "",
  ...props
}: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={`rounded-2xl border border-glass/10 bg-glass/6 p-4 backdrop-blur-xl ${className}`}
      {...props}
    />
  );
}
