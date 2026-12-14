import type { ReactNode } from "react";
import { SectionLabel } from "@/components/ui/section-label";

/** A titled group on the vos hub: a headline, an optional right-hand action, and hairline-separated <li> rows. */
export function HubSection({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section aria-labelledby={`hub-${title.replace(/\s+/g, "-")}`} className="space-y-1">
      <SectionLabel id={`hub-${title.replace(/\s+/g, "-")}`} action={action} className="flex min-h-11 items-center">
        {title}
      </SectionLabel>
      <ul className="divide-y divide-line">{children}</ul>
    </section>
  );
}
