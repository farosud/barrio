import type { MemberRole } from "@/lib/policy";

/** es-AR label for each fixed role (AGENTS.md: UI copy is Argentine Spanish, lowercase). */
export const ROLE_LABELS: Record<MemberRole, string> = {
  member: "miembro",
  trusted_host: "host de confianza",
  organizer: "organizador",
  admin: "admin",
};

export function roleLabel(role: MemberRole): string {
  return ROLE_LABELS[role];
}
