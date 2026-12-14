import type { ReactNode } from "react";

/** A titled group on the vos hub: a headline, an optional right-hand action, and hairline-separated <li> rows. */
export function HubSection({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section aria-labelledby={`hub-${title.replace(/\s+/g, "-")}`} className="space-y-1">
      <div className="flex min-h-11 items-center justify-between gap-3">
        <h2 id={`hub-${title.replace(/\s+/g, "-")}`} className="text-headline lowercase">
          {title}
        </h2>
        {action}
      </div>
      <ul className="divide-y divide-line">{children}</ul>
    </section>
  );
}
