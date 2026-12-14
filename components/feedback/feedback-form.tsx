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
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { FormError } from "@/components/ui/form-message";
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
  value,
  onChange,
  lowLabel,
  highLabel,
}: {
  value: number;
  onChange: (n: number) => void;
  lowLabel: string;
  highLabel: string;
}) {
  return (
    <div className="space-y-1">
    <div className="flex gap-2">
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          onClick={() => onChange(n)}
          className={`flex h-14 flex-1 items-center justify-center rounded-2xl border text-lg font-semibold transition-colors ${
            value === n ? "border-white bg-white text-bg-base" : "border-white/10 bg-bg-card text-text-muted"
          }`}
        >
          {n}
        </button>
      ))}
    </div>
    <div className="flex justify-between text-xs text-text-muted">
      <span>{lowLabel}</span>
      <span>{highLabel}</span>
    </div>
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
      <main className="flex flex-1 flex-col justify-center space-y-4 px-5 pb-10">
        <div className="text-3xl text-success">✓</div>
        <h1 className="text-3xl font-semibold tracking-tight lowercase">gracias, ya lo anotamos</h1>
        <p className="text-text-muted">le llega al host como comentario, sin tu nombre.</p>
        <Button variant="primary" className="w-full" onClick={() => router.push(`/c/${communitySlug}`)}>
          volver al feed
        </Button>
      </main>
    );
  }

  return (
    <main className="flex-1 space-y-5 px-5 pt-6 pb-10">
      <header className="space-y-1">
        <h1 className="text-3xl font-semibold tracking-tight lowercase">¿cómo estuvo?</h1>
        <p className="text-text-muted">{eventTitle}</p>
      </header>

      <div className="space-y-2">
        <p className="text-sm text-text-muted">el plan en general</p>
        <RatingRow value={rating} onChange={setRating} lowLabel="flojo" highLabel="volvería mañana" />
        <p className="h-4 text-xs text-highlight">{RATING_LABELS[rating]}</p>
      </div>

      <div className="space-y-2">
        <p className="text-sm text-text-muted">¿cómo estuvo el host?</p>
        <RatingRow value={hostRating} onChange={setHostRating} lowLabel="flojo" highLabel="excelente" />
        <p className="h-4 text-xs text-highlight">{RATING_LABELS[hostRating]}</p>
      </div>

      <div className="space-y-2">
        <p className="text-sm text-text-muted">¿qué destacarías?</p>
        <div className="flex flex-wrap gap-2">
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

      {attendees.length > 0 ? (
        <div className="space-y-2">
          <p className="text-sm text-text-muted">¿con quién te gustaría cruzarte de nuevo? (privado - solo se lo decimos si es mutuo)</p>
          <div className="flex flex-col gap-2">
            {attendees.map((attendee) => {
              const on = seeAgain.includes(attendee.userId);
              return (
                <Card
                  key={attendee.userId}
                  className={`flex items-center justify-between gap-3 p-3 ${on ? "border border-white" : ""}`}
                >
                  <button
                    type="button"
                    className="flex-1 cursor-pointer text-left text-sm font-semibold"
                    onClick={() => toggleSeeAgain(attendee.userId)}
                  >
                    {memberLabel(attendee.firstName)}
                  </button>
                  {/* ticket 014/016: report or block this attendee from the member profile page, not inline in this client component. */}
                  <Link
                    href={`/c/${communitySlug}/members/${attendee.userId}`}
                    className="shrink-0 text-xs text-text-muted underline"
                  >
                    reportar/bloquear
                  </Link>
                  <span
                    aria-hidden
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border-2 text-sm font-bold ${
                      on ? "border-success bg-success text-bg-base" : "border-white/20 text-transparent"
                    }`}
                  >
                    ✓
                  </span>
                </Card>
              );
            })}
          </div>
        </div>
      ) : null}

      <FormError message={error} />

      <Button type="button" variant="primary" className="w-full" onClick={handleSubmit} disabled={submitting || rating === 0 || hostRating === 0}>
        {submitting ? "enviando..." : "enviar"}
      </Button>
    </main>
  );
}
