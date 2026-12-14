/** The vos hub's edit screens. Each one holds the existing profile form for its part. */
export const PROFILE_SECTIONS = ["datos", "redes", "intereses", "zona", "disponibilidad", "privacidad"] as const;
export type ProfileSection = (typeof PROFILE_SECTIONS)[number];

export const SECTION_PATH: Record<ProfileSection, string> = {
  datos: "/profile/editar/datos",
  redes: "/profile/editar/redes",
  intereses: "/profile/editar/intereses",
  zona: "/profile/editar/zona",
  disponibilidad: "/profile/editar/disponibilidad",
  privacidad: "/profile/editar/privacidad",
};

export function isProfileSection(value: string): value is ProfileSection {
  return (PROFILE_SECTIONS as readonly string[]).includes(value);
}
