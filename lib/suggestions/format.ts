// Card copy helpers for the ideas scroll (es-AR, lowercase chrome).
import type { EventType } from "@/lib/policy";

const WEEKDAYS_SHORT = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"] as const;

export const CARD_TYPE_LABELS: Record<EventType, string> = {
  casual_meetup: "juntada",
  dinner: "cena",
  workshop: "taller",
  home: "en una casa",
  trip: "salida",
  paid: "con pago",
  group_call: "llamada",
  podcast_live: "en vivo",
};

/** "1 persona", "8 personas". */
export function personas(n: number): string {
  return n === 1 ? "1 persona" : `${n} personas`;
}

/** "8 personas · vie 19:30 · cena". */
export function factsLine(input: { capacity: number; weekday: number; time: string; type: EventType }): string {
  return [personas(input.capacity), `${WEEKDAYS_SHORT[input.weekday] ?? ""} ${input.time}`, CARD_TYPE_LABELS[input.type]].join(" · ");
}

/** Counts only, never names; hidden under 2 unless the only tap is yours. */
export function interestLine(interest: { count: number; mine: boolean }, communityName: string): string | null {
  const { count, mine } = interest;
  if (mine && count <= 1) return "vos irías";
  if (count < 2) return null;
  if (mine) return `vos y ${count - 1 === 1 ? "1 persona más" : `${count - 1} personas más`} irían`;
  return `${personas(count)} de ${communityName} irían`;
}
