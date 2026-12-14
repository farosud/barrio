import { Card } from "@/components/ui/card";

type CommunityRulesProps = {
  rules: string | null;
  /** Open by default on the join landing, where reading the rules is part of the decision. */
  defaultOpen?: boolean;
};

/** The community's stored rules and code of conduct (written in step 5 of ticket 017's wizard). Renders nothing when there are none. */
export function CommunityRules({ rules, defaultOpen = false }: CommunityRulesProps) {
  if (!rules || rules.trim().length === 0) return null;

  return (
    <Card>
      <details open={defaultOpen} className="space-y-2">
        <summary className="cursor-pointer text-label text-text-primary">reglas de la comunidad</summary>
        <p className="pt-2 text-secondary whitespace-pre-line text-text-tertiary">{rules}</p>
      </details>
    </Card>
  );
}
