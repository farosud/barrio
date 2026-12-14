import { Card } from "@/components/ui/card";
import { paletteGradientStyle, type PaletteKey } from "@/lib/communities/palette";

type CommunityPreviewCardProps = {
  name: string;
  slug: string;
  accentKey: PaletteKey | null;
  /** The host the app is served from, e.g. "barrio-seven.vercel.app". */
  host: string;
};

/** Mockup 12's preview card: name + color + <host>/c/<slug>, live as the wizard's steps are filled in. */
export function CommunityPreviewCard({ name, slug, accentKey, host }: CommunityPreviewCardProps) {
  return (
    <Card className="space-y-0 overflow-hidden p-0">
      <div className="h-20 w-full" style={accentKey ? paletteGradientStyle(accentKey) : { backgroundColor: "var(--bg-sheet)" }} />
      <div className="space-y-1 p-4">
        <p className="text-lg font-semibold tracking-tight">{name.trim() || "tu comunidad"}</p>
        <p className="font-mono text-sm break-all text-text-muted">{host}/c/{slug.trim() || "..."}</p>
      </div>
    </Card>
  );
}
