// The safety checklist spec 3.5 requires before a home event or trip goes
// out (lib/policy's requiresSafetyChecklist). Fixed items for P0a; a
// per-community editable checklist is out of scope (AGENTS.md: no
// per-community matrix editing in P0a).
export type SafetyChecklistItem = {
  id: string;
  label: string;
};

export const SAFETY_CHECKLIST_ITEMS: SafetyChecklistItem[] = [
  { id: "address_on_rsvp", label: "la dirección exacta solo se muestra a quien confirma que va" },
  { id: "exit_plan", label: "hay una salida fácil del lugar si alguien se quiere ir" },
  { id: "trusted_contact", label: "le avisaste el plan a alguien de confianza" },
];

/** True when every required checklist item id is present in `checkedIds`. */
export function isSafetyChecklistComplete(checkedIds: string[]): boolean {
  const checked = new Set(checkedIds);
  return SAFETY_CHECKLIST_ITEMS.every((item) => checked.has(item.id));
}
