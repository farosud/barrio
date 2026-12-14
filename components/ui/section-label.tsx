import type { ReactNode } from "react";

type SectionLabelProps = {
  children: ReactNode;
  /** Heading level in the page outline. Section labels are headings, so the default is h2. */
  as?: "h2" | "h3" | "p";
  /** Right-hand text action ("editar"). Give it its own 44px hit area. */
  action?: ReactNode;
  /**
   * Space above, 8px below: "group" (32px) above grouped lists and cards on vos, ajustes and the panel,
   * "form" (28px) above form groups, "none" when the parent already spaces its children.
   */
  spacing?: "none" | "group" | "form";
  id?: string;
  className?: string;
};

const SPACING = { none: "", group: "mt-8 mb-2", form: "mt-7 mb-3" } as const;

/**
 * The one group label: lowercase, 13px/600, tracked, tertiary grey. It is always quieter than the rows
 * under it ("tus comunidades", "cuándo", "hoy"). Barrio's voice is lowercase, so the label is never upper-cased.
 */
export function SectionLabel({ children, as: Tag = "h2", action, spacing = "none", id, className = "" }: SectionLabelProps) {
  if (!action) {
    return (
      <Tag id={id} className={`text-section text-text-tertiary ${SPACING[spacing]} ${className}`}>
        {children}
      </Tag>
    );
  }
  return (
    <div className={`flex items-center justify-between gap-3 ${SPACING[spacing]} ${className}`}>
      <Tag id={id} className="min-w-0 text-section text-text-tertiary">
        {children}
      </Tag>
      <div className="shrink-0 text-label text-text-secondary">{action}</div>
    </div>
  );
}
