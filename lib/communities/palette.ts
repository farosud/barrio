// Ticket 017, step 2 of the wizard ("portada y color"): no upload, no
// external image URLs, nothing hosted (AGENTS.md: no new hosted services;
// the ticket itself rules out cover upload for P0b). A curated, fixed
// palette of 8 gradients instead - one choice sets both
// communities.accent_key and communities.cover_key (see the migration's
// comment). Keep PALETTE_KEYS in sync with the CHECK constraints in
// supabase/migrations/20261213120001_ticket017_communities_access.sql and
// supabase/migrations/20261213120004_ticket017_create_community.sql.
export const PALETTE_KEYS = ["sunset", "ocean", "forest", "berry", "citrus", "dusk", "mint", "rose"] as const;

export type PaletteKey = (typeof PALETTE_KEYS)[number];

export type PaletteEntry = {
  key: PaletteKey;
  label: string;
  from: string;
  to: string;
};

export const PALETTE: Record<PaletteKey, PaletteEntry> = {
  sunset: { key: "sunset", label: "atardecer", from: "#ff9a4d", to: "#ff5f6d" },
  ocean: { key: "ocean", label: "océano", from: "#38bdf8", to: "#0ea5e9" },
  forest: { key: "forest", label: "bosque", from: "#4ade80", to: "#16a34a" },
  berry: { key: "berry", label: "frutilla", from: "#f472b6", to: "#be185d" },
  citrus: { key: "citrus", label: "cítrico", from: "#facc15", to: "#f97316" },
  dusk: { key: "dusk", label: "crepúsculo", from: "#a78bfa", to: "#7c3aed" },
  mint: { key: "mint", label: "menta", from: "#2dd4bf", to: "#0d9488" },
  rose: { key: "rose", label: "rosa", from: "#fb7185", to: "#e11d48" },
};

export function isPaletteKey(key: string): key is PaletteKey {
  return (PALETTE_KEYS as readonly string[]).includes(key);
}

export function paletteGradientStyle(key: PaletteKey): { backgroundImage: string } {
  const entry = PALETTE[key];
  return { backgroundImage: `linear-gradient(135deg, ${entry.from}, ${entry.to})` };
}
