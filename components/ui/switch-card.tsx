import type { ReactNode } from "react";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";

type SwitchCardProps = {
  title: string;
  hint: ReactNode;
  checked: boolean;
  onChange: (next: boolean) => void;
};

/**
 * A whole card that flips one switch. The whole card is the tap target, so
 * the chip inside has no handler of its own: a tap on the chip bubbles up to
 * the card, which flips the switch exactly once (a handler on both used to
 * flip it twice, so tapping the chip itself did nothing).
 */
export function SwitchCard({ title, hint, checked, onChange }: SwitchCardProps) {
  return (
    <Card className="flex cursor-pointer items-center justify-between gap-3 p-4" onClick={() => onChange(!checked)}>
      <div>
        <p className="text-sm font-semibold">{title}</p>
        <p className="text-xs text-text-muted">{hint}</p>
      </div>
      <Chip selected={checked} role="switch" aria-checked={checked} aria-label={title}>
        {checked ? "activado" : "desactivado"}
      </Chip>
    </Card>
  );
}
