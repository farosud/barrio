import { Chip } from "@/components/ui/chip";
import { removeReviewItemAction } from "@/lib/onboarding/actions";
import type { ReviewChip } from "@/lib/onboarding/review";

/** One removable answer on the review screen - tapping it submits the remove action directly, no separate confirm step. */
export function ReviewChipButton({ chip }: { chip: ReviewChip }) {
  return (
    <form action={removeReviewItemAction} className="inline-block">
      <input type="hidden" name="category" value={chip.category} />
      {chip.value ? <input type="hidden" name="value" value={chip.value} /> : null}
      <Chip type="submit" selected className="h-11 px-5 text-[15px]" aria-label={`quitar ${chip.label}`} title="tocá para sacarla">
        {chip.label} ×
      </Chip>
    </form>
  );
}
