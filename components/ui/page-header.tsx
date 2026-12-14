import type { ReactNode } from "react";
import { BackButton } from "./back-button";

type PageHeaderProps = {
  title: ReactNode;
  subtitle?: ReactNode;
  /** Where the back arrow goes when there's no in-app history. Omit on tab roots. */
  backHref?: string;
  /** Right-hand slot (bell, avatar, a count). */
  right?: ReactNode;
  /** Tab roots get the big title; screens below a tab get the smaller one. */
  size?: "root" | "detail";
  className?: string;
};

/** One header for every screen: optional back arrow, lowercase title, optional subtitle and right slot. No eyebrow labels. */
export function PageHeader({ title, subtitle, backHref, right, size = backHref ? "detail" : "root", className = "" }: PageHeaderProps) {
  return (
    <header className={`space-y-3 ${className}`}>
      {backHref ? (
        <div className="flex items-center justify-between">
          <BackButton href={backHref} />
          {right}
        </div>
      ) : null}
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0 space-y-1.5">
          <h1 className={`lowercase ${size === "root" ? "text-title" : "text-title-detail"}`}>{title}</h1>
          {subtitle ? <p className="text-secondary text-text-secondary">{subtitle}</p> : null}
        </div>
        {!backHref && right ? <div className="shrink-0">{right}</div> : null}
      </div>
    </header>
  );
}

/** Just the back arrow row, for screens that keep their own title markup. */
export function BackBar({ href, right }: { href: string; right?: ReactNode }) {
  return (
    <div className="flex items-center justify-between px-[22px] pt-[max(12px,env(safe-area-inset-top))] pb-1">
      <BackButton href={href} />
      {right}
    </div>
  );
}
