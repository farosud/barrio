"use client";

// Ticket 025: "avisar a los invitados". A client component for the live
// character counter and the "how many are left" line; the write itself is
// the Server Action, which re-checks who is asking (lib/policy) before
// post_event_announcement() checks it all again. Only rendered for the
// host, a co-host or an organizer/admin - see the event page.
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { FormError, FormNotice } from "@/components/ui/form-message";
import { postAnnouncementAction } from "@/lib/announcements/actions";
import {
  ANNOUNCEMENT_MAX_LENGTH,
  announcementLength,
  announcementsRemainingLabel,
  validateAnnouncementBody,
} from "@/lib/announcements/validation";

type AnnouncementFormProps = {
  communitySlug: string;
  eventId: string;
  initialRemaining: number;
};

export function AnnouncementForm({ communitySlug, eventId, initialRemaining }: AnnouncementFormProps) {
  const router = useRouter();
  const [body, setBody] = useState("");
  const [remaining, setRemaining] = useState(initialRemaining);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const length = announcementLength(body);
  const tooLong = length > ANNOUNCEMENT_MAX_LENGTH;
  const outOfAnnouncements = remaining <= 0;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setNotice(null);

    const validated = validateAnnouncementBody(body);
    if (!validated.ok) {
      setError(validated.message);
      return;
    }

    setSubmitting(true);
    const result = await postAnnouncementAction(communitySlug, eventId, validated.body);
    setSubmitting(false);

    if (!result.ok) {
      setError(result.message);
      return;
    }

    setBody("");
    setRemaining(result.remaining);
    setNotice(result.message);
    // The list of announcements on this same page is server-rendered.
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3" data-testid="announcement-form">
      <label htmlFor="announcement-body" className="block space-y-1.5">
        <span className="text-secondary text-text-secondary">aviso para quienes van o quizás van</span>
        <textarea
          id="announcement-body"
          name="body"
          rows={3}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          disabled={submitting || outOfAnnouncements}
          placeholder="ej: cambiamos de parrilla, nos vemos en la entrada norte."
          aria-describedby="announcement-counter announcement-remaining"
          className="w-full rounded-xl border border-white/10 bg-bg-sheet px-4 py-3 text-text-primary placeholder:text-text-tertiary focus-visible:ring-2 focus-visible:ring-accent-warm focus-visible:outline-none"
        />
      </label>
      <p
        id="announcement-counter"
        data-testid="announcement-counter"
        aria-live="polite"
        className={`text-caption ${tooLong ? "text-warning" : "text-text-tertiary"}`}
      >
        {length} / {ANNOUNCEMENT_MAX_LENGTH}
        {tooLong ? ` · te pasaste por ${length - ANNOUNCEMENT_MAX_LENGTH}` : ""}
      </p>
      <Button type="submit" className="w-full" disabled={submitting || outOfAnnouncements || tooLong || length === 0}>
        {submitting ? "mandando…" : "mandar aviso"}
      </Button>
      <p id="announcement-remaining" data-testid="announcement-remaining" className="text-caption text-text-tertiary">
        {announcementsRemainingLabel(remaining)}
      </p>
      <FormError message={error} />
      <FormNotice message={notice} />
    </form>
  );
}
