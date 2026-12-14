import type { ReactNode } from "react";
import { Card } from "@/components/ui/card";
import { Toggle } from "@/components/ui/toggle";

type SwitchCardProps = {
  title: string;
  hint: ReactNode;
  checked: boolean;
  onChange: (next: boolean) => void;
};

/**
 * A whole card that flips one switch. The whole card is the tap target, so
 * the Toggle inside has no handler of its own: a tap on it bubbles up to the
 * card, which flips the switch exactly once (a handler on both used to flip
 * it twice, so tapping the switch itself did nothing).
 */
export function SwitchCard({ title, hint, checked, onChange }: SwitchCardProps) {
  return (
    <Card className="flex cursor-pointer items-center justify-between gap-3 p-4" onClick={() => onChange(!checked)}>
      <div className="min-w-0">
        <p className="text-[15px] font-semibold">{title}</p>
        <p className="text-meta text-text-muted">{hint}</p>
      </div>
      <Toggle type="button" checked={checked} label={title} />
    </Card>
  );
}
