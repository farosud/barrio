// Default PlanCopyGenerator: the curated template copy, no model (PLAN_COPY=template).
import type { PlanCopy, PlanCopyGenerator, SuggestionTemplate, VenueInput } from "./types";

export function templateCopy(template: SuggestionTemplate): PlanCopy {
  return { title: template.title, line: template.line, topics: [...template.topics] };
}

export class TemplateCopy implements PlanCopyGenerator {
  readonly id = "template";
  async draft(input: { template: SuggestionTemplate; venue: VenueInput | null; communityName: string }): Promise<PlanCopy> {
    return templateCopy(input.template);
  }
}
