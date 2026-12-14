import { Card } from "@/components/ui/card";
import { paletteGradientStyle, type PaletteKey } from "@/lib/communities/palette";

type CommunityPreviewCardProps = {
  name: string;
  slug: string;
  accentKey: PaletteKey | null;
  /** The host the app is served from, e.g. "barrio-seven.vercel.app". */
  host: string;
  /** One row with a color tile instead of the cover banner: for steps where the card sits under other choices. */
  compact?: boolean;
};

/** Mockup 12's preview card: name + color + <host>/c/<slug>, live as the wizard's steps are filled in. */
export function CommunityPreviewCard({ name, slug, accentKey, host, compact = false }: CommunityPreviewCardProps) {
  const title = name.trim() || "tu comunidad";
  const link = (
    <>
      {host}/c/{slug.trim() || "..."}
    </>
  );
  if (compact) {
    return (
      <Card className="flex items-center gap-3.5 px-4 py-3.5">
        <div
          aria-hidden="true"
          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-lg font-bold text-white/90"
          style={accentKey ? paletteGradientStyle(accentKey) : { backgroundColor: "var(--bg-sheet)" }}
        >
          {title.charAt(0).toLowerCase()}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[16px] font-semibold tracking-tight">{title}</p>
          <p className="font-mono text-xs break-all text-text-muted">{link}</p>
        </div>
      </Card>
    );
  }
  return (
    <Card className="space-y-0 overflow-hidden p-0">
      <div className="h-20 w-full" style={accentKey ? paletteGradientStyle(accentKey) : { backgroundColor: "var(--bg-sheet)" }} />
      <div className="space-y-1 p-4">
        <p className="text-lg font-semibold tracking-tight">{title}</p>
        <p className="font-mono text-sm break-all text-text-muted">{link}</p>
      </div>
    </Card>
  );
}
