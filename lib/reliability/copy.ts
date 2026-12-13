// Ticket 022: Argentine Spanish (voseo) strings for the profile card and the
// host's no-show controls, externalized like the rest of the app.
import { RELIABILITY_WINDOW_DAYS } from "./constants";
import type { ReliabilitySummary } from "./score";

export const RELIABILITY_COPY = {
  title: "tu confiabilidad",
  privateNote: "solo la ves vos: ni otros miembros ni quienes organizan pueden verla.",
  howItWorks: `cuenta los planes a los que dijiste que ibas, de los últimos ${RELIABILITY_WINDOW_DAYS} días. si no podés ir, soltá tu lugar a tiempo y no cuenta en contra.`,
} as const;

export function reliabilityHeadline(summary: ReliabilitySummary): string {
  if (!summary.visible) {
    return `todavía no hay suficientes planes para mostrártela (${summary.counted} de ${summary.needed}).`;
  }
  return `${summary.percent}%`;
}

export function reliabilityDetail(summary: ReliabilitySummary): string | null {
  if (!summary.visible) return null;
  const missed = summary.noShows === 1 ? "te marcaron ausente 1 vez" : `te marcaron ausente ${summary.noShows} veces`;
  return summary.noShows === 0
    ? `fuiste a ${summary.attended} de ${summary.counted} planes`
    : `fuiste a ${summary.attended} de ${summary.counted} planes · ${missed}`;
}

export const NO_SHOW_COPY = {
  markingHint:
    "el check-in cerró. quienes no hicieron check-in figuran como ausentes cuando alguien entró; si no usaste check-in, marcá vos a quien no vino. podés corregirlo hasta 24 h después del plan.",
  frozenHint: "pasó el plazo: la asistencia de este plan ya no se puede cambiar.",
  markButton: "no vino",
  clearButton: "sí vino",
  autoLabel: "ausente · marcado automático",
  hostLabel: "ausente · lo marcó el equipo",
  notRecorded: "no registrado",
} as const;
