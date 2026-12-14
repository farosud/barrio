import Link from "next/link";

export type SegmentedItem = { key: string; label: string; href: string };

/** A pill track of 2-5 sections where the current one is white (próximos/pasados, panel sections). */
export function SegmentedControl({ items, active, label }: { items: SegmentedItem[]; active: string; label: string }) {
  return (
    <nav aria-label={label} className="-mx-[22px] overflow-x-auto px-[22px] [scrollbar-width:none]">
      <div className="inline-flex min-w-full gap-1 rounded-full border border-line bg-bg-card p-1">
        {items.map((item) =>
          item.key === active ? (
            <span
              key={item.key}
              aria-current="page"
              className="inline-flex h-11 flex-1 items-center justify-center whitespace-nowrap rounded-full bg-white px-4 text-sm font-semibold text-bg-base"
            >
              {item.label}
            </span>
          ) : (
            <Link
              key={item.key}
              href={item.href}
              className="inline-flex h-11 flex-1 items-center justify-center whitespace-nowrap rounded-full px-4 text-sm text-text-muted transition-colors hover:text-text-primary focus-visible:ring-2 focus-visible:ring-accent-warm focus-visible:outline-none"
            >
              {item.label}
            </Link>
          ),
        )}
      </div>
    </nav>
  );
}
