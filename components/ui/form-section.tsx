import { SectionLabel } from "./section-label";
import type { ReactNode } from "react";

/** A short titled group of fields (qué, cuándo, dónde...). The hairline above it separates it from the group before. */
export function FormSection({ title, hint, children, className = "" }: { title: string; hint?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`space-y-4 border-t border-line pt-6 first:border-t-0 first:pt-0 ${className}`}>
      <div className="space-y-0.5">
        <SectionLabel>{title}</SectionLabel>
        {hint ? <p className="text-caption text-text-tertiary">{hint}</p> : null}
      </div>
      {children}
    </section>
  );
}
