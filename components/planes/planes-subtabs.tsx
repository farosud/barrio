import { SegmentedControl } from "@/components/ui/segmented-control";

type PlanesSubtab = "proximos" | "pasados";

type PlanesSubtabsProps = {
  communitySlug: string;
  active: PlanesSubtab;
};

/** The próximos/pasados switch shared by both "mis planes" pages (ticket 015). */
export function PlanesSubtabs({ communitySlug, active }: PlanesSubtabsProps) {
  return (
    <SegmentedControl
      label="mis planes"
      active={active}
      items={[
        { key: "proximos", label: "próximos", href: `/c/${communitySlug}/planes/proximos` },
        { key: "pasados", label: "pasados", href: `/c/${communitySlug}/planes/pasados` },
      ]}
    />
  );
}
