import type { HTMLAttributes } from "react";

export function BottomSheet({
  className = "",
  children,
  ...props
}: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      className={`rounded-t-[28px] bg-bg-sheet p-5 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-sheet ${className}`}
      {...props}
    >
      <div
        aria-hidden="true"
        className="mx-auto mb-3 h-1 w-10 rounded-full bg-white/15"
      />
      {children}
    </div>
  );
}
