"use client";

// Ticket 013's edit screen - a simplified sibling of ticket 006's
// ProposeForm (same reasoning: the format selector swaps fields, so this
// needs client state). No link import, no repeat weekly toggle and no
// scout preview here - those only ever apply when first proposing a plan,
// not when editing one occurrence of it afterward.
import { useState } from "react";
import Link from "next/link";
import { canProposeEventType, type EventType, type LocationType, type MemberRole } from "@/lib/policy";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { FormError } from "@/components/ui/form-message";
import { TextareaField } from "@/components/ui/textarea";
import { TextField } from "@/components/ui/text-field";
import { updatePlanAction, type UpdatePlanActionResult } from "@/lib/events/actions";
import { EVENT_TYPE_LABELS, EVENT_TYPES, LOCATION_TYPE_LABELS, LOCATION_TYPES } from "@/lib/events/labels";
import {
  hasEditEventFormErrors,
  MAX_MAX_PEOPLE,
  MIN_MAX_PEOPLE,
  validateEditEventForm,
  type EditEventFormErrors,
  type EditEventFormInput,
} from "@/lib/events/edit-validation";
import { MAX_PEOPLE_QUICK_PICKS } from "@/lib/events/validation";
import type { EventDetail } from "@/lib/events/service";
import { toZonedLocal } from "@/lib/time/zone";

type EditEventFormProps = {
  communitySlug: string;
  eventId: string;
  event: EventDetail;
  hostRole: MemberRole;
  goingCount: number;
  timeZone: string;
};

function toDateTimeLocal(iso: string | null, timeZone: string): string {
  return iso ? toZonedLocal(iso, timeZone) : "";
}

export function EditEventForm({ communitySlug, eventId, event, hostRole, goingCount, timeZone }: EditEventFormProps) {
  const [title, setTitle] = useState(event.title);
  const [description, setDescription] = useState(event.description ?? "");
  const [accessibilityNotes, setAccessibilityNotes] = useState(event.accessibilityNotes ?? "");
  const [whatsappUrl, setWhatsappUrl] = useState(event.whatsappUrl ?? "");
  const [type, setType] = useState<EventType>(event.type);
  const [locationType, setLocationType] = useState<LocationType>(event.locationType);
  const [address, setAddress] = useState(event.address ?? "");
  const [onlineUrl, setOnlineUrl] = useState(event.onlineUrl ?? "");
  const [startAt, setStartAt] = useState(toDateTimeLocal(event.startAt, timeZone));
  const [endAt, setEndAt] = useState(toDateTimeLocal(event.endAt, timeZone));
  const [maxPeople, setMaxPeople] = useState(String(event.maxPeople));

  const [errors, setErrors] = useState<EditEventFormErrors>({});
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  async function handleSubmit() {
    const formInput: EditEventFormInput = { title, type, locationType, address, onlineUrl, startAt, endAt, maxPeople, accessibilityNotes, whatsappUrl };
    const clientErrors = validateEditEventForm(formInput, { currentType: event.type, hostRole, goingCount, timeZone });
    setErrors(clientErrors);
    if (hasEditEventFormErrors(clientErrors)) return;

    setSubmitting(true);
    setMessage(null);
    const result: UpdatePlanActionResult = await updatePlanAction({ ...formInput, communitySlug, eventId, description });
    setSubmitting(false);

    if (!result.ok) {
      setErrors(result.errors);
      if (result.message) setMessage(result.message);
      return;
    }
    setDone(true);
  }

  if (done) {
    return (
      <main className="flex-1 space-y-4 px-5 pt-6 pb-10">
        <div className="text-3xl text-success">✓</div>
        <h1 className="text-3xl font-semibold tracking-tight lowercase">guardamos los cambios</h1>
        <Link href={`/c/${communitySlug}/events/${eventId}`}>
          <Button variant="primary" className="w-full">
            volver al plan
          </Button>
        </Link>
      </main>
    );
  }

  return (
    <main className="flex-1 space-y-5 px-5 pt-6 pb-10">
      <header className="space-y-1">
        <h1 className="text-3xl font-semibold tracking-tight lowercase">editar plan</h1>
      </header>

      <TextField label="nombre del plan" value={title} onChange={(e) => setTitle(e.target.value)} />
      <FormError message={errors.title ?? null} />

      <TextareaField label="descripción (opcional)" value={description} onChange={(e) => setDescription(e.target.value)} />

      <TextareaField
        label="accesibilidad (opcional)"
        value={accessibilityNotes}
        onChange={(e) => setAccessibilityNotes(e.target.value)}
        placeholder="ej. entrada sin escalones, baño accesible, lugar tranquilo"
      />
      <FormError message={errors.accessibilityNotes ?? null} />

      <TextField
        label="grupo de WhatsApp (opcional)"
        value={whatsappUrl}
        onChange={(e) => setWhatsappUrl(e.target.value)}
        placeholder="https://chat.whatsapp.com/..."
      />
      <FormError message={errors.whatsappUrl ?? null} />

      <div className="space-y-2">
        <p className="text-sm text-text-muted">tipo de plan</p>
        <div className="flex flex-wrap gap-2">
          {EVENT_TYPES.map((t) => {
            const allowed = t === event.type || canProposeEventType(hostRole, t);
            return (
              <Chip
                key={t}
                selected={type === t}
                disabled={!allowed}
                className={!allowed ? "cursor-not-allowed opacity-40" : undefined}
                onClick={() => allowed && setType(t)}
              >
                {EVENT_TYPE_LABELS[t]}
              </Chip>
            );
          })}
        </div>
        <FormError message={errors.type ?? null} />
        {type !== event.type ? (
          <p className="text-xs text-text-muted">cambiar el tipo puede volver a mandar el plan a revisión.</p>
        ) : null}
      </div>

      <div className="space-y-2">
        <p className="text-sm text-text-muted">formato</p>
        <div className="flex flex-wrap gap-2">
          {LOCATION_TYPES.map((lt: LocationType) => (
            <Chip key={lt} selected={locationType === lt} onClick={() => setLocationType(lt)}>
              {LOCATION_TYPE_LABELS[lt]}
            </Chip>
          ))}
        </div>
      </div>

      <TextField label="día y hora" type="datetime-local" value={startAt} onChange={(e) => setStartAt(e.target.value)} />
      <FormError message={errors.startAt ?? null} />

      <TextField label="hora de fin (opcional)" type="datetime-local" value={endAt} onChange={(e) => setEndAt(e.target.value)} />
      <FormError message={errors.endAt ?? null} />

      <div className="space-y-2">
        <TextField
          label="cupo máximo"
          inputMode="numeric"
          aria-label="cupo máximo"
          value={maxPeople}
          onChange={(e) => setMaxPeople(e.target.value.replace(/[^0-9]/g, "").slice(0, 4))}
        />
        <div className="flex flex-wrap items-center gap-2">
          {MAX_PEOPLE_QUICK_PICKS.map((n) => (
            <Chip key={n} selected={maxPeople === String(n)} onClick={() => setMaxPeople(String(n))}>
              {n}
            </Chip>
          ))}
          <span className="text-xs text-text-muted">
            personas{goingCount > 0 ? ` · ya van ${goingCount}, no podés bajar de eso` : ""} · entre {MIN_MAX_PEOPLE} y {MAX_MAX_PEOPLE}
          </span>
        </div>
        <FormError message={errors.maxPeople ?? null} />
      </div>

      {locationType !== "online" ? (
        <div>
          <TextField
            label={locationType === "hybrid" ? "lugar (presencial)" : "lugar"}
            value={address}
            onChange={(e) => setAddress(e.target.value)}
          />
          <FormError message={errors.address ?? null} />
        </div>
      ) : null}

      {locationType !== "in_person" ? (
        <div>
          <TextField
            label="link de la llamada o transmisión"
            aria-label="link online"
            placeholder="Meet, Zoom, X Spaces, YouTube, Discord o cualquier URL"
            value={onlineUrl}
            onChange={(e) => setOnlineUrl(e.target.value)}
          />
          <p className="mt-1 text-xs text-text-muted">solo lo ven quienes se anotan con &quot;voy&quot;.</p>
          <FormError message={errors.onlineUrl ?? null} />
        </div>
      ) : null}

      {message ? <FormError message={message} /> : null}

      <Button type="button" variant="primary" className="w-full" onClick={handleSubmit} disabled={submitting}>
        {submitting ? "guardando..." : "guardar cambios"}
      </Button>

      <Link href={`/c/${communitySlug}/events/${eventId}`}>
        <Button type="button" variant="secondary" className="w-full">
          volver sin guardar
        </Button>
      </Link>
    </main>
  );
}
