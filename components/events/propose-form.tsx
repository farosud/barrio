"use client";

// Ticket 006's propose screen is the app's first form with real dynamic
// behaviour (the format selector swaps fields, "traer" fetches a link
// server-side and prefills the form, repeat weekly and the safety
// checklist gate submission) - unlike tickets 001-004's plain Server
// Action forms, this needs client state to drive, so it's a client
// component that calls the Server Actions directly as functions instead
// of binding one to a <form action>.
import { useMemo, useState } from "react";
import Link from "next/link";
import {
  canProposeEventType,
  getEventPermission,
  requiresSafetyChecklist,
  type EventAudience,
  type EventType,
  type LocationType,
  type MemberRole,
} from "@/lib/policy";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { FormError, FormNotice } from "@/components/ui/form-message";
import { TextareaField } from "@/components/ui/textarea";
import { TextField } from "@/components/ui/text-field";
import { importEventLinkAction, proposeEventAction, type ProposeEventActionResult } from "@/lib/events/actions";
import { EVENT_TYPE_LABELS, EVENT_TYPES, LOCATION_TYPE_LABELS, LOCATION_TYPES } from "@/lib/events/labels";
import { SAFETY_CHECKLIST_ITEMS } from "@/lib/events/safety-checklist";
import type { SourceSite } from "@/lib/events/link-import";
import { MAX_PEOPLE_QUICK_PICKS, validateProposeEventForm, type ProposeEventFormErrors } from "@/lib/events/validation";

type ProposeFormProps = {
  communitySlug: string;
  communityName: string;
  role: MemberRole;
};

const AUDIENCE_OPTIONS: { value: EventAudience; label: string; hint: string }[] = [
  { value: "everyone", label: "mandar a todos en Faro", hint: "le llega a todos los miembros de la comunidad" },
  { value: "scout", label: "scoutear gente a la que le copa esto", hint: "llega en la próxima etapa - por ahora, elegí \"mandar a todos\"" },
];

function defaultStartAt(): string {
  const d = new Date(Date.now() + 24 * 60 * 60 * 1000);
  d.setMinutes(0, 0, 0);
  return d.toISOString().slice(0, 16);
}

export function ProposeForm({ communitySlug, communityName, role }: ProposeFormProps) {
  const [linkMode, setLinkMode] = useState<"link" | "none">("link");
  const [linkUrl, setLinkUrl] = useState("");
  const [importing, setImporting] = useState(false);
  const [importMessage, setImportMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [sourceSite, setSourceSite] = useState<SourceSite | null>(null);
  const [sourceUrl, setSourceUrl] = useState<string | null>(null);
  const [sourceRaw, setSourceRaw] = useState<Record<string, unknown> | null>(null);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const firstAllowedType = EVENT_TYPES.find((t) => canProposeEventType(role, t)) ?? null;
  const [type, setType] = useState<EventType | null>(firstAllowedType);
  const [locationType, setLocationType] = useState<LocationType>("in_person");
  const [address, setAddress] = useState("");
  const [onlineUrl, setOnlineUrl] = useState("");
  const [startAt, setStartAt] = useState(defaultStartAt());
  const [maxPeople, setMaxPeople] = useState("12");
  const [audience, setAudience] = useState<EventAudience>("everyone");
  const [repeatWeekly, setRepeatWeekly] = useState(false);
  const [checklistCheckedIds, setChecklistCheckedIds] = useState<string[]>([]);

  const [errors, setErrors] = useState<ProposeEventFormErrors>({});
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<ProposeEventActionResult | null>(null);

  const outcome = type ? getEventPermission(role, type) : null;
  const needsChecklist = type ? requiresSafetyChecklist(role, type) : false;
  const submitLabel = outcome === "publish" ? "publicar en faro" : "enviar a revisión";

  const checklistComplete = useMemo(
    () => SAFETY_CHECKLIST_ITEMS.every((item) => checklistCheckedIds.includes(item.id)),
    [checklistCheckedIds],
  );

  function toggleChecklistItem(id: string) {
    setChecklistCheckedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  async function handleImport() {
    if (!linkUrl.trim()) return;
    setImporting(true);
    setImportMessage(null);
    const importResult = await importEventLinkAction(communitySlug, linkUrl.trim());
    setImporting(false);

    if (!importResult.ok) {
      setImportMessage({ kind: "error", text: importResult.reason });
      return;
    }

    const { data } = importResult;
    setTitle(data.title);
    if (data.startAt) {
      const parsed = new Date(data.startAt);
      if (!Number.isNaN(parsed.getTime())) {
        setStartAt(parsed.toISOString().slice(0, 16));
      }
    }
    if (data.location) setAddress(data.location);
    setSourceSite(data.sourceSite);
    setSourceUrl(data.sourceUrl);
    setSourceRaw(data.raw);
    setImportMessage({
      kind: "ok",
      text: `datos importados de ${data.sourceSite === "other" ? "otra web" : data.sourceSite}. revisalos antes de enviar.`,
    });
  }

  function resetForMode(mode: "link" | "none") {
    setLinkMode(mode);
    if (mode === "none") {
      setLinkUrl("");
      setSourceSite(null);
      setSourceUrl(null);
      setSourceRaw(null);
      setImportMessage(null);
    }
  }

  async function handleSubmit() {
    const formInput = {
      title,
      type,
      locationType,
      address,
      onlineUrl,
      startAt,
      maxPeople,
      audience,
      repeatWeekly,
      checklistCheckedIds,
    };

    const clientErrors = validateProposeEventForm(formInput, role);
    if (type && !canProposeEventType(role, type)) {
      clientErrors.type = "no podés proponer este tipo de plan con tu rol actual.";
    }
    setErrors(clientErrors);
    if (Object.keys(clientErrors).length > 0) return;

    setSubmitting(true);
    const actionResult = await proposeEventAction({
      ...formInput,
      communitySlug,
      description,
      sourceSite,
      sourceUrl,
      sourceRaw,
    });
    setSubmitting(false);

    if (!actionResult.ok) {
      setErrors(actionResult.errors);
      if (actionResult.message) setImportMessage({ kind: "error", text: actionResult.message });
      return;
    }
    setResult(actionResult);
  }

  if (result && result.ok) {
    const [first] = result.events;
    return (
      <main className="flex-1 space-y-4 px-5 pt-6 pb-10">
        <div className="text-3xl text-success">✓</div>
        <h1 className="text-3xl font-semibold tracking-tight lowercase">
          {first?.status === "published" ? "publicado en faro" : "enviado a revisión"}
        </h1>
        <p className="text-text-muted">
          &quot;{title.toLowerCase()}&quot; {first?.status === "published" ? "ya está en el feed." : "quedó en la cola de los organizadores."}
          {repeatWeekly ? ` se crearon ${result.events.length} fechas semanales, una por semana.` : ""}
        </p>
        <div className="flex flex-col gap-3">
          {first ? (
            <Link href={`/c/${communitySlug}/events/${first.id}`}>
              <Button variant="secondary" className="w-full">
                ver mi propuesta
              </Button>
            </Link>
          ) : null}
          <Link href={`/c/${communitySlug}`}>
            <Button variant="primary" className="w-full">
              volver al feed
            </Button>
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="flex-1 space-y-5 px-5 pt-6 pb-10">
      <header className="space-y-1">
        <h1 className="text-3xl font-semibold tracking-tight lowercase">proponé un plan</h1>
        <p className="text-sm text-text-muted">
          en {communityName}, los talleres y los planes con pago los aprueba un organizador.
        </p>
      </header>

      <div className="flex gap-2">
        <Chip selected={linkMode === "link"} onClick={() => resetForMode("link")}>
          tengo un link
        </Chip>
        <Chip selected={linkMode === "none"} onClick={() => resetForMode("none")}>
          crear sin link
        </Chip>
      </div>

      {linkMode === "link" ? (
        <div className="space-y-2">
          <p className="text-sm text-text-muted">pegar link (Luma, Meetup, Eventbrite, Partiful, cualquier web)</p>
          <div className="flex gap-2">
            <TextField
              label=""
              aria-label="link del evento"
              placeholder="https://..."
              value={linkUrl}
              onChange={(e) => setLinkUrl(e.target.value)}
              className="flex-1"
            />
            <Button type="button" onClick={handleImport} disabled={importing || !linkUrl.trim()}>
              {importing ? "trayendo..." : "traer"}
            </Button>
          </div>
          {importMessage ? (
            importMessage.kind === "ok" ? <FormNotice message={importMessage.text} /> : <FormError message={importMessage.text} />
          ) : (
            <p className="text-xs text-text-muted">si no tenés link, tocá &quot;crear sin link&quot; y completá los datos a mano.</p>
          )}
        </div>
      ) : (
        <p className="text-xs text-text-muted">plan sin link: lo armás vos con los datos de abajo. no hace falta nada más.</p>
      )}

      <TextField label="nombre del plan" placeholder="ej. cena de founders" value={title} onChange={(e) => setTitle(e.target.value)} />
      <FormError message={errors.title ?? null} />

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

      <div className="space-y-2">
        <p className="text-sm text-text-muted">tipo de plan</p>
        <div className="flex flex-wrap gap-2">
          {EVENT_TYPES.map((t) => {
            const allowed = canProposeEventType(role, t);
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
      </div>

      <TextareaField label="descripción (opcional)" value={description} onChange={(e) => setDescription(e.target.value)} />

      <TextField
        label="día y hora"
        type="datetime-local"
        value={startAt}
        onChange={(e) => setStartAt(e.target.value)}
      />
      <FormError message={errors.startAt ?? null} />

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
          <span className="text-xs text-text-muted">personas · al llenarse hay lista de espera</span>
        </div>
        <FormError message={errors.maxPeople ?? null} />
      </div>

      {locationType !== "online" ? (
        <div>
          <TextField
            label={locationType === "hybrid" ? "lugar (presencial)" : "lugar"}
            placeholder="ej. cowork centro"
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

      {needsChecklist ? (
        <Card className="space-y-3">
          <p className="text-sm font-semibold">antes de enviar, confirmá:</p>
          <div className="space-y-2">
            {SAFETY_CHECKLIST_ITEMS.map((item) => (
              <label key={item.id} className="flex items-start gap-2 text-sm text-text-primary">
                <input
                  type="checkbox"
                  checked={checklistCheckedIds.includes(item.id)}
                  onChange={() => toggleChecklistItem(item.id)}
                  className="mt-1"
                />
                {item.label}
              </label>
            ))}
          </div>
          <FormError message={!checklistComplete ? errors.checklistCheckedIds ?? null : null} />
        </Card>
      ) : null}

      <Card
        className="flex cursor-pointer items-center justify-between gap-3 p-4"
        onClick={() => setRepeatWeekly((v) => !v)}
      >
        <div>
          <p className="text-sm font-semibold">repetir semanal</p>
          <p className="text-xs text-text-muted">
            {repeatWeekly ? "se crean 8 fechas, una por semana; después editás cada una" : "un solo día"}
          </p>
        </div>
        <Chip selected={repeatWeekly} onClick={() => setRepeatWeekly((v) => !v)}>
          {repeatWeekly ? "activado" : "desactivado"}
        </Chip>
      </Card>

      <div className="space-y-2">
        <p className="text-sm text-text-muted">¿a quién le llega?</p>
        <div className="flex flex-col gap-2">
          {AUDIENCE_OPTIONS.map((option) => (
            <Card
              key={option.value}
              className={`cursor-pointer p-3 ${option.value === "scout" ? "opacity-50" : ""} ${audience === option.value ? "border border-white" : ""}`}
              onClick={() => option.value !== "scout" && setAudience(option.value)}
            >
              <p className="text-sm font-semibold">{option.label}</p>
              <p className="text-xs text-text-muted">{option.hint}</p>
            </Card>
          ))}
        </div>
      </div>

      <Button type="button" variant="primary" className="w-full" onClick={handleSubmit} disabled={submitting}>
        {submitting ? "enviando..." : submitLabel}
      </Button>
    </main>
  );
}
