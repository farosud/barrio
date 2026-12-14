import Link from "next/link";
import type { ReactNode } from "react";

type ListRowProps = {
  title: ReactNode;
  /** Muted second line (13px). */
  meta?: ReactNode;
  /** A 40-56px tile or avatar on the left. */
  leading?: ReactNode;
  /** Right slot: a Badge, a Toggle, a count. Links get a chevron after it. */
  trailing?: ReactNode;
  /** Makes the whole row a link (and adds the chevron). */
  href?: string;
  tone?: "default" | "danger";
  className?: string;
  /** For <a download> style targets that are not routes (data export). */
  external?: boolean;
};

const CHEVRON = (
  <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4 shrink-0 text-text-muted" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="m9 6 6 6-6 6" />
  </svg>
);

/**
 * The default borderless row (spec 7, mockups 14 and 15): title + muted meta
 * on the left, a trailing slot and chevron on the right. Put rows in a
 * <ul className="divide-y divide-line"> with one <li> each for the hairlines.
 */
export function ListRow({ title, meta, leading, trailing, href, tone = "default", className = "", external = false }: ListRowProps) {
  const body = (
    <>
      {leading ? <span className="shrink-0">{leading}</span> : null}
      <span className="min-w-0 flex-1">
        <span className={`block text-[16px] leading-snug font-semibold ${tone === "danger" ? "text-danger" : "text-text-primary"}`}>{title}</span>
        {meta ? <span className="mt-0.5 block text-meta text-text-sub">{meta}</span> : null}
      </span>
      {trailing ? <span className="flex shrink-0 items-center gap-2">{trailing}</span> : null}
      {href ? CHEVRON : null}
    </>
  );
  const base = `flex min-h-[56px] items-center gap-3.5 py-3 ${className}`;
  if (!href) return <div className={base}>{body}</div>;
  const link = `${base} -mx-2 rounded-2xl px-2 transition-colors hover:bg-white/4 focus-visible:ring-2 focus-visible:ring-accent-warm focus-visible:outline-none`;
  if (external) {
    return (
      <a href={href} className={link}>
        {body}
      </a>
    );
  }
  return (
    <Link href={href} className={link}>
      {body}
    </Link>
  );
}
