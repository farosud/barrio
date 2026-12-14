"use client";

// Ticket 013's edit screen - a simplified sibling of ticket 006's
// ProposeForm (same reasoning: the format selector swaps fields, so this
// needs client state). No link import, no repeat weekly toggle and no
// scout preview here - those only ever apply when first proposing a plan,
// not when editing one occurrence of it afterward.
import { useState, type ReactNode } from "react";
import Link from "next/link";
import { canProposeEventType, getEventPermission, type EventType, type LocationType, type MemberRole } from "@/lib/policy";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { FormError } from "@/components/ui/form-message";
import { FormSection } from "@/components/ui/form-section";
import { RadioCardGroup, type RadioCardOption } from "@/components/ui/radio-card-group";
import { SegmentedChoice } from "@/components/ui/segmented-choice";
import { StickyCta } from "@/components/ui/sticky-cta";
import { WhenFields } from "@/components/events/when-fields";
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
import { withoutFieldError } from "@/lib/events/form-errors";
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
  /** The cover picker, rendered inside "detalles" so it sits above the save button. */
  coverSlot?: ReactNode;
};

function toDateTimeLocal(iso: string | null, timeZone: string): string {
  return iso ? toZonedLocal(iso, timeZone) : "";
}

export function EditEventForm({ communitySlug, eventId, event, hostRole, goingCount, timeZone, coverSlot }: EditEventFormProps) {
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
  /** A message under a field goes away as soon as that field is edited; the next save re-checks everything. */
  const clearError = (field: keyof EditEventFormErrors) => setErrors((prev) => withoutFieldError(prev, field));
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  /** With a sticky save bar the field a message belongs to may be off screen: bring the first message (in page order) into view. */
  function scrollToFirstError() {
    requestAnimationFrame(() => document.querySelector<HTMLElement>('main [role="alert"]')?.scrollIntoView({ block: "center", behavior: "smooth" }));
  }

  async function handleSubmit() {
    const formInput: EditEventFormInput = { title, type, locationType, address, onlineUrl, startAt, endAt, maxPeople, accessibilityNotes, whatsappUrl };
    const clientErrors = validateEditEventForm(formInput, { currentType: event.type, hostRole, goingCount, timeZone });
    setErrors(clientErrors);
    if (hasEditEventFormErrors(clientErrors)) {
      scrollToFirstError();
      return;
    }

    setSubmitting(true);
    setMessage(null);
    const result: UpdatePlanActionResult = await updatePlanAction({ ...formInput, communitySlug, eventId, description });
    setSubmitting(false);

    if (!result.ok) {
      setErrors(result.errors);
      if (result.message) setMessage(result.message);
      scrollToFirstError();
      return;
    }
    setDone(true);
  }

  if (done) {
    return (
      <main className="flex-1 space-y-4 px-[22px] pt-6 pb-10">
        <div className="text-title text-success">✓</div>
        <h1 className="text-title lowercase">guardamos los cambios</h1>
        <Link href={`/c/${communitySlug}/events/${eventId}`}>
          <Button variant="primary" className="w-full">
            volver al plan
          </Button>
        </Link>
      </main>
    );
  }

  const typeOptions: RadioCardOption<EventType>[] = EVENT_TYPES.map((t) => {
    const allowed = t === event.type || canProposeEventType(hostRole, t);
    return {
      value: t,
      label: EVENT_TYPE_LABELS[t],
      locked: !allowed,
      hint: !allowed ? "no disponible para este plan" : t === event.type ? "el tipo actual" : getEventPermission(hostRole, t) === "publish" ? "se publica al toque" : "lo revisa un organizador",
    };
  });

  return (
    <main className="flex flex-1 flex-col px-[22px] pt-2">
      <header className="space-y-1.5">
        <h1 className="text-title lowercase">editar plan</h1>
        {event.repeatGroupId ? <p className="text-secondary text-text-secondary">es parte de una serie semanal: los cambios valen solo para esta fecha.</p> : null}
      </header>

      <div className="mt-6 space-y-6 pb-8">
        <FormSection title="qué">
          <TextField label="nombre del plan" value={title} onChange={(e) => {
              setTitle(e.target.value);
              clearError("title");
            }} />
          <FormError message={errors.title ?? null} />

          <div className="space-y-2">
            <p className="text-caption text-text-tertiary">tipo de plan</p>
            <RadioCardGroup label="tipo de plan" options={typeOptions} value={type} onChange={(next) => {
                setType(next);
                clearError("type");
              }}
            />
            <FormError message={errors.type ?? null} />
            {type !== event.type ? <p className="text-caption text-text-tertiary">cambiar el tipo puede volver a mandar el plan a revisión.</p> : null}
          </div>
        </FormSection>

        <FormSection title="cuándo">
          <WhenFields
            startAt={startAt}
            endAt={endAt}
            timeZone={timeZone}
            onStartChange={(next) => {
              setStartAt(next);
              clearError("startAt");
            }}
            onEndChange={(next) => {
              setEndAt(next);
              clearError("endAt");
            }}
            startError={errors.startAt ?? null}
            endError={errors.endAt ?? null}
          />
        </FormSection>

        <FormSection title="dónde">
          <div className="space-y-2">
            <p className="text-caption text-text-tertiary">formato</p>
            <SegmentedChoice
              label="formato"
              options={LOCATION_TYPES.map((lt: LocationType) => ({ value: lt, label: LOCATION_TYPE_LABELS[lt] }))}
              value={locationType}
              onChange={setLocationType}
            />
          </div>

          {locationType !== "online" ? (
            <div className="space-y-1.5">
              <TextField label={locationType === "hybrid" ? "lugar (presencial)" : "lugar"} value={address} onChange={(e) => {
                  setAddress(e.target.value);
                  clearError("address");
                }} />
              <FormError message={errors.address ?? null} />
            </div>
          ) : null}

          {locationType !== "in_person" ? (
            <div className="space-y-1.5">
              <TextField
                label="link de la llamada o transmisión"
                aria-label="link online"
                placeholder="Meet, Zoom, X Spaces, YouTube, Discord o cualquier URL"
                value={onlineUrl}
                onChange={(e) => {
                  setOnlineUrl(e.target.value);
                  clearError("onlineUrl");
                }}
                hint="solo lo ven quienes se anotan con &quot;voy&quot;."
              />
              <FormError message={errors.onlineUrl ?? null} />
            </div>
          ) : null}
        </FormSection>

        <FormSection title="quiénes">
          <div className="space-y-2">
            <TextField
              label="cupo máximo"
              inputMode="numeric"
              aria-label="cupo máximo"
              value={maxPeople}
              onChange={(e) => {
                setMaxPeople(e.target.value.replace(/[^0-9]/g, "").slice(0, 4));
                clearError("maxPeople");
              }}
              hint={`personas${goingCount > 0 ? ` · ya van ${goingCount}, no podés bajar de eso` : ""} · entre ${MIN_MAX_PEOPLE} y ${MAX_MAX_PEOPLE}`}
            />
            <div className="flex flex-wrap gap-x-2">
              {MAX_PEOPLE_QUICK_PICKS.map((n) => (
                <Chip key={n} selected={maxPeople === String(n)} onClick={() => {
                    setMaxPeople(String(n));
                    clearError("maxPeople");
                  }}>
                  {n}
                </Chip>
              ))}
            </div>
            <FormError message={errors.maxPeople ?? null} />
          </div>
        </FormSection>

        <FormSection title="detalles" hint="todo esto es opcional">
          {coverSlot}

          <TextareaField label="descripción (opcional)" value={description} onChange={(e) => setDescription(e.target.value)} />

          <TextareaField
            label="accesibilidad (opcional)"
            value={accessibilityNotes}
            onChange={(e) => {
              setAccessibilityNotes(e.target.value);
              clearError("accessibilityNotes");
            }}
            placeholder="ej. entrada sin escalones, baño accesible, lugar tranquilo"
          />
          <FormError message={errors.accessibilityNotes ?? null} />

          <TextField
            label="grupo de WhatsApp (opcional)"
            value={whatsappUrl}
            onChange={(e) => {
              setWhatsappUrl(e.target.value);
              clearError("whatsappUrl");
            }}
            placeholder="https://chat.whatsapp.com/..."
          />
          <FormError message={errors.whatsappUrl ?? null} />
        </FormSection>

        {message ? <FormError message={message} /> : null}
      </div>

      <StickyCta>
        <Button type="button" variant="primary" className="w-full" onClick={handleSubmit} disabled={submitting}>
          {submitting ? "guardando..." : "guardar cambios"}
        </Button>
      </StickyCta>
    </main>
  );
}
