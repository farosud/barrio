import type { ReactNode } from "react";

type EmptyStateProps = {
  title: string;
  description?: string;
  /** A 28px SVG, or any node, shown on the gradient tile. */
  icon?: ReactNode;
  /** One primary action ("proponé un plan"). */
  action?: ReactNode;
  className?: string;
};

/** Centered empty state (plan 4): gradient tile, a headline, one line of help and at most one action. */
export function EmptyState({ title, description, icon, action, className = "" }: EmptyStateProps) {
  return (
    <div className={`flex flex-col items-center gap-3 px-4 py-10 text-center ${className}`}>
      <span
        aria-hidden="true"
        className="flex h-16 w-16 items-center justify-center rounded-[20px] bg-gradient-to-br from-[#7a2e8c]/70 to-[#ff8a3d]/50 text-white"
      >
        {icon}
      </span>
      <p className="text-heading">{title}</p>
      {description ? <p className="max-w-[300px] text-secondary text-text-secondary">{description}</p> : null}
      {action ? <div className="pt-2">{action}</div> : null}
    </div>
  );
}
