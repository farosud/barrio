"use client";

// Ticket 009's feedback screen (mockup 07): a plan rating, a separate
// host rating, tags, an optional comment and private "see again" picks -
// the submit button must disable until the two required ratings are set
// and toggling tags/picks needs real client state, same reason tickets
// 006/008/012's forms are client components instead of plain Server
// Action forms.
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Avatar } from "@/components/ui/avatar";
import { Chip } from "@/components/ui/chip";
import { FormError } from "@/components/ui/form-message";
import { StickyCta } from "@/components/ui/sticky-cta";
import { TextareaField } from "@/components/ui/textarea";
import { submitFeedbackAction } from "@/lib/feedback/actions";
import { FEEDBACK_TAGS, RATING_LABELS } from "@/lib/feedback/labels";
import { memberLabel } from "@/lib/profile/labels";

type Attendee = { userId: string; firstName: string };

type FeedbackFormProps = {
  communitySlug: string;
  eventId: string;
  eventTitle: string;
  eventStartAt: string;
  eventEndAt: string | null;
  attendees: Attendee[];
};

function RatingRow({
  label,
  value,
  onChange,
  lowLabel,
  highLabel,
}: {
  label: string;
  value: number;
  onChange: (n: number) => void;
  lowLabel: string;
  highLabel: string;
}) {
  return (
    <div className="space-y-2">
      <p className="text-heading">{label}</p>
      <div role="group" aria-label={label} className="flex justify-between gap-2">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            aria-pressed={value === n}
            onClick={() => onChange(n)}
            className={`flex h-[52px] w-[52px] items-center justify-center rounded-full text-heading transition-colors focus-visible:ring-2 focus-visible:ring-accent-warm focus-visible:ring-offset-2 focus-visible:ring-offset-bg-base focus-visible:outline-none motion-reduce:transition-none ${
              value === n ? "bg-white text-bg-base" : "bg-bg-card text-text-primary hover:bg-bg-raised"
            }`}
          >
            {n}
          </button>
        ))}
      </div>
      <div className="flex justify-between text-caption text-text-tertiary">
        <span>{lowLabel}</span>
        <span>{highLabel}</span>
      </div>
      <p className="h-4 text-caption text-accent-reason">{RATING_LABELS[value]}</p>
    </div>
  );
}

export function FeedbackForm({ communitySlug, eventId, eventTitle, eventStartAt, eventEndAt, attendees }: FeedbackFormProps) {
  const router = useRouter();
  const [rating, setRating] = useState(0);
  const [hostRating, setHostRating] = useState(0);
  const [tags, setTags] = useState<string[]>([]);
  const [comment, setComment] = useState("");
  const [seeAgain, setSeeAgain] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  function toggleTag(tag: string) {
    setTags((prev) => (prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]));
  }

  function toggleSeeAgain(userId: string) {
    setSeeAgain((prev) => (prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]));
  }

  async function handleSubmit() {
    if (rating === 0 || hostRating === 0) {
      setError("elegí un puntaje para el plan y para el host.");
      return;
    }
    setError(null);
    setSubmitting(true);
    const result = await submitFeedbackAction({
      communitySlug,
      eventId,
      eventStartAt,
      eventEndAt,
      rating,
      hostRating,
      tags,
      comment,
      seeAgainUserIds: seeAgain,
    });
    setSubmitting(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    setDone(true);
  }

  if (done) {
    return (
      <main className="flex flex-1 flex-col justify-center space-y-4 px-[22px] pb-10">
        <div className="text-title text-success">✓</div>
        <h1 className="text-title lowercase">gracias, ya lo anotamos</h1>
        <p className="text-text-tertiary">le llega al host como comentario, sin tu nombre.</p>
        <Button variant="primary" className="w-full" onClick={() => router.push(`/c/${communitySlug}`)}>
          volver al feed
        </Button>
      </main>
    );
  }

  return (
    <main className="flex flex-1 flex-col px-[22px] pt-2">
      <header className="space-y-1.5">
        <p className="text-caption text-text-tertiary">{eventTitle}</p>
        <h1 className="text-title lowercase">¿cómo estuvo?</h1>
      </header>

      <div className="mt-6 space-y-7 pb-8">
        <RatingRow label="el plan en general" value={rating} onChange={setRating} lowLabel="flojo" highLabel="volvería mañana" />
        <RatingRow label="¿cómo estuvo el host?" value={hostRating} onChange={setHostRating} lowLabel="flojo" highLabel="excelente" />

        <div className="space-y-2">
          <p className="text-heading">¿qué destacarías?</p>
          <div className="flex flex-wrap gap-x-2">
            {FEEDBACK_TAGS.map((tag) => (
              <Chip key={tag} selected={tags.includes(tag)} onClick={() => toggleTag(tag)}>
                {tag}
              </Chip>
            ))}
          </div>
        </div>

        <TextareaField
          label="comentario (opcional)"
          placeholder="algo que el host tendría que saber"
          value={comment}
          onChange={(e) => setComment(e.target.value)}
        />
        <p className="-mt-4 text-caption text-text-tertiary">el host lo recibe sin tu nombre.</p>

        {attendees.length > 0 ? (
          <div className="space-y-1">
            <p className="text-heading">¿a quién te gustaría volver a ver?</p>
            <p className="text-caption text-text-tertiary">privado: solo se lo decimos si es mutuo.</p>
            <ul className="divide-y divide-line pt-1">
              {attendees.map((attendee) => {
                const on = seeAgain.includes(attendee.userId);
                const name = memberLabel(attendee.firstName);
                return (
                  <li key={attendee.userId} className="flex min-h-[64px] items-center gap-3 py-2">
                    <button
                      type="button"
                      aria-pressed={on}
                      onClick={() => toggleSeeAgain(attendee.userId)}
                      className="flex min-h-[48px] flex-1 items-center gap-3 rounded-2xl text-left focus-visible:ring-2 focus-visible:ring-accent-warm focus-visible:outline-none"
                    >
                      <Avatar name={attendee.firstName} seed={attendee.userId} className={on ? "ring-2 ring-white ring-offset-2 ring-offset-bg-base" : ""} />
                      <span className="min-w-0 flex-1 text-row">{name}</span>
                      <span
                        aria-hidden
                        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 text-label ${
                          on ? "border-success bg-success text-bg-base" : "border-white/20 text-transparent"
                        }`}
                      >
                        ✓
                      </span>
                    </button>
                    {/* ticket 014/016: report or block this attendee from the member profile page, not inline in this client component. */}
                    <Link
                      href={`/c/${communitySlug}/members/${attendee.userId}`}
                      className="inline-flex min-h-[44px] shrink-0 items-center px-1 text-caption text-text-tertiary underline"
                    >
                      reportar/bloquear
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ) : null}
      </div>

      <StickyCta>
        <FormError message={error} />
        <Button type="button" variant="primary" className="w-full" onClick={handleSubmit} disabled={submitting || rating === 0 || hostRating === 0}>
          {submitting ? "enviando..." : "enviar"}
        </Button>
      </StickyCta>
    </main>
  );
}
