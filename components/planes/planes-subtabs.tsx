import Link from "next/link";
import { Chip } from "@/components/ui/chip";

type PlanesSubtab = "proximos" | "pasados";

type PlanesSubtabsProps = {
  communitySlug: string;
  active: PlanesSubtab;
};

const SUBTABS: { key: PlanesSubtab; label: string }[] = [
  { key: "proximos", label: "próximos" },
  { key: "pasados", label: "pasados" },
];

/** The próximos/pasados switch shared by both "mis planes" pages (ticket 015). */
export function PlanesSubtabs({ communitySlug, active }: PlanesSubtabsProps) {
  return (
    <div className="flex gap-2">
      {SUBTABS.map((tab) => (
        <Link key={tab.key} href={`/c/${communitySlug}/planes/${tab.key}`}>
          <Chip selected={tab.key === active} aria-current={tab.key === active ? "page" : undefined}>
            {tab.label}
          </Chip>
        </Link>
      ))}
    </div>
  );
}
