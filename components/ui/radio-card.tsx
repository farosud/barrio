import type { ReactNode } from "react";

type RadioCardProps = {
  name: string;
  value: string;
  title: string;
  description?: ReactNode;
  defaultChecked?: boolean;
};

/**
 * One choice as a tappable row (design plan: RadioCardGroup). The native radio
 * stays (22px, global style) so keyboard, forms and screen readers work; the
 * row gets a white border when it is the selected one.
 */
export function RadioCard({ name, value, title, description, defaultChecked }: RadioCardProps) {
  return (
    <label className="flex min-h-14 cursor-pointer items-center gap-3 rounded-2xl border border-line bg-bg-card px-4 py-3 transition-colors has-[:checked]:border-white/70 has-[:checked]:bg-bg-raised has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent-warm motion-reduce:transition-none">
      <span className="min-w-0 flex-1">
        <span className="block text-[16px] leading-snug font-semibold text-text-primary">{title}</span>
        {description ? <span className="mt-0.5 block text-meta text-text-sub">{description}</span> : null}
      </span>
      <input type="radio" name={name} value={value} defaultChecked={defaultChecked} className="shrink-0" />
    </label>
  );
}
