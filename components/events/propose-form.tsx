"use client";

// Ticket 006's propose screen is the app's first form with real dynamic
// behaviour (the format selector swaps fields, "traer" fetches a link
// server-side and prefills the form, repeat weekly and the safety
// checklist gate submission) - unlike tickets 001-004's plain Server
// Action forms, this needs client state to drive, so it's a client
// component that calls the Server Actions directly as functions instead
// of binding one to a <form action>.
import { useMemo, useRef, useState } from "react";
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
import { SwitchCard } from "@/components/ui/switch-card";
import { FormError, FormNotice } from "@/components/ui/form-message";
import { TextareaField } from "@/components/ui/textarea";
import { TextField } from "@/components/ui/text-field";
import { getScoutPreviewAction, importEventLinkAction, proposeEventAction, type ProposeEventActionResult } from "@/lib/events/actions";
import { EVENT_TYPE_LABELS, EVENT_TYPES, LOCATION_TYPE_LABELS, LOCATION_TYPES } from "@/lib/events/labels";
import { SAFETY_CHECKLIST_ITEMS } from "@/lib/events/safety-checklist";
import type { SourceSite } from "@/lib/events/link-import";
import { MAX_PEOPLE_QUICK_PICKS, validateProposeEventForm, type ProposeEventFormErrors } from "@/lib/events/validation";
import { nextOccurrenceLocal, type ScoredIdea } from "@/lib/scout/ideas";
import { toZonedLocal } from "@/lib/time/zone";
import { roleLabel } from "@/lib/communities/role-labels";
import { defaultStartAt } from "@/lib/events/default-start";
import { createClient } from "@/lib/supabase/client";
import { buildCoverPath, COVER_ACCEPT, COVER_BUCKET, validateCoverFile } from "@/lib/events/cover";
import { setEventCoverAction } from "@/lib/events/cover-actions";
import type { ScoutCandidate } from "@/lib/scout/types";

type ProposeFormProps = {
  communitySlug: string;
  /** Needed to build the storage path of a cover picked while proposing. */
  communityId: string;
  communityName: string;
  role: MemberRole;
  /** The community's IANA zone: the "día y hora" field is wall-clock time there. */
  timeZone: string;
  /** "planes recomendados para vos" (ticket 012), already ranked server-side for this member. */
  ideas: ScoredIdea[];
};

function audienceOptions(communityName: string): { value: EventAudience; label: string; hint: string }[] {
  return [
    { value: "everyone", label: "mandar a todos en " + communityName.toLowerCase(), hint: "le llega a todos los miembros de la comunidad" },
    { value: "scout", label: "scoutear gente a la que le copa esto", hint: "elegimos a pocas personas con gustos parecidos" },
  ];
}

const WEEKDAY_LABELS = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];

const ROLE_ORDER: MemberRole[] = ["member", "trusted_host", "organizer", "admin"];

/** The lowest role that can propose this type of plan (publishing it or sending it to approval). */
function lowestRoleFor(type: EventType): MemberRole | null {
  return ROLE_ORDER.find((candidate) => canProposeEventType(candidate, type)) ?? null;
}

function joinList(items: string[]): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} y ${items[items.length - 1]}`;
}

function ideaMeta(idea: ScoredIdea): string {
  return `${idea.capacity} personas · ${WEEKDAY_LABELS[idea.weekday]} ${idea.time} · ${EVENT_TYPE_LABELS[idea.type]}`;
}

export function ProposeForm({ communitySlug, communityId, communityName, role, timeZone, ideas }: ProposeFormProps) {
  const [linkMode, setLinkMode] = useState<"link" | "none">("link");
  const [linkUrl, setLinkUrl] = useState("");
  const [importing, setImporting] = useState(false);
  const [importMessage, setImportMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [sourceSite, setSourceSite] = useState<SourceSite | null>(null);
  const [sourceUrl, setSourceUrl] = useState<string | null>(null);
  const [sourceRaw, setSourceRaw] = useState<Record<string, unknown> | null>(null);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [accessibilityNotes, setAccessibilityNotes] = useState("");
  const [whatsappUrl, setWhatsappUrl] = useState("");
  const firstAllowedType = EVENT_TYPES.find((t) => canProposeEventType(role, t)) ?? null;
  const [type, setType] = useState<EventType | null>(firstAllowedType);
  const [locationType, setLocationType] = useState<LocationType>("in_person");
  const [address, setAddress] = useState("");
  const [onlineUrl, setOnlineUrl] = useState("");
  const [startAt, setStartAt] = useState(() => defaultStartAt(timeZone));
  const [endAt, setEndAt] = useState("");
  const [maxPeople, setMaxPeople] = useState("12");
  // Nothing is preselected: the host picks who the plan reaches (it is checked on submit).
  const [audience, setAudience] = useState<EventAudience | null>(null);
  const [audienceError, setAudienceError] = useState<string | null>(null);
  const [lockedTypeNote, setLockedTypeNote] = useState<string | null>(null);
  const [ideasOpen, setIdeasOpen] = useState(false);
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverError, setCoverError] = useState<string | null>(null);
  const [coverUploadFailed, setCoverUploadFailed] = useState(false);
  const [repeatWeekly, setRepeatWeekly] = useState(false);
  const [checklistCheckedIds, setChecklistCheckedIds] = useState<string[]>([]);

  const [errors, setErrors] = useState<ProposeEventFormErrors>({});
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<ProposeEventActionResult | null>(null);

  // Ticket 012: ~5 suggested members for "scoutear gente a la que le copa
  // esto", refetched whenever the type or day/time changes while scout is
  // selected - removing someone with the toggle just filters this list
  // client-side, nothing is sent until the whole form is submitted.
  const [scoutCandidates, setScoutCandidates] = useState<ScoutCandidate[]>([]);
  const [scoutRemovedIds, setScoutRemovedIds] = useState<string[]>([]);
  const [scoutLoading, setScoutLoading] = useState(false);
  // Only the newest preview request may update the list: a slower earlier
  // response (idea loaded, then type or day changed) must not overwrite it.
  const scoutRequestId = useRef(0);
  const [ideaNotice, setIdeaNotice] = useState<string | null>(null);

  const needsApproval = EVENT_TYPES.filter((t) => getEventPermission(role, t) === "pending").map((t) => EVENT_TYPE_LABELS[t]);
  const introText =
    needsApproval.length > 0
      ? `en ${communityName}, ${joinList(needsApproval)} necesitan que un organizador los apruebe antes de salir. el resto se publica directo.`
      : `en ${communityName}, tus planes se publican directo.`;
  const lockedTypes = EVENT_TYPES.filter((t) => !canProposeEventType(role, t));

  function lockedReason(t: EventType): string {
    const needed = lowestRoleFor(t);
    return needed
      ? `${EVENT_TYPE_LABELS[t]}: para proponerlo necesitás ser ${roleLabel(needed)} (pedíselo a un organizador).`
      : `${EVENT_TYPE_LABELS[t]}: todavía no se puede proponer.`;
  }

  function lockedSummary(types: EventType[]): string {
    const needed = [...new Set(types.map((t) => lowestRoleFor(t)).filter((r): r is MemberRole => r !== null))];
    return needed.length === 0
      ? "todavía no se pueden proponer."
      : `para proponerlos necesitás ser ${joinList(needed.map((r) => roleLabel(r)))} (pedíselo a un organizador).`;
  }
  const outcome = type ? getEventPermission(role, type) : null;
  const needsChecklist = type ? requiresSafetyChecklist(role, type) : false;
  const communityLabel = communityName.toLowerCase();
  const submitLabel = outcome === "publish" ? "publicar en " + communityLabel : "enviar a revisión";

  const checklistComplete = useMemo(
    () => SAFETY_CHECKLIST_ITEMS.every((item) => checklistCheckedIds.includes(item.id)),
    [checklistCheckedIds],
  );

  function toggleChecklistItem(id: string) {
    setChecklistCheckedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  function toggleScoutCandidate(userId: string) {
    setScoutRemovedIds((prev) => (prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]));
  }

  const scoutInviteCount = scoutCandidates.filter((c) => !scoutRemovedIds.includes(c.userId)).length;

  /**
   * Refetches the scout preview for the given type/day-time - called
   * explicitly after whatever change could affect it (picking "scout",
   * changing the type, changing the day/time, or loading an idea) instead
   * of a useEffect, so there is no implicit re-render loop to reason about.
   */
  async function refreshScoutPreview(nextType: EventType | null, nextStartAt: string) {
    if (!nextType || !nextStartAt) {
      scoutRequestId.current++;
      setScoutLoading(false);
      setScoutCandidates([]);
      setScoutRemovedIds([]);
      return;
    }
    const requestId = ++scoutRequestId.current;
    setScoutLoading(true);
    const res = await getScoutPreviewAction(communitySlug, { type: nextType, startAt: nextStartAt });
    if (requestId !== scoutRequestId.current) return;
    setScoutLoading(false);
    if (res.ok) {
      setScoutCandidates(res.candidates);
      setScoutRemovedIds([]);
    }
  }

  function applyIdea(idea: ScoredIdea) {
    setTitle(idea.title);
    setDescription(idea.line);
    setType(idea.type);
    setLocationType(idea.locationType);
    const ideaStartAt = nextOccurrenceLocal(idea.weekday, idea.time, timeZone);
    setStartAt(ideaStartAt);
    setMaxPeople(String(idea.capacity));
    if (idea.locationType !== "online") {
      setAddress(idea.placeHint);
    }
    setOnlineUrl("");
    setLinkMode("none");
    setSourceSite(null);
    setSourceUrl(null);
    setSourceRaw(null);
    setAudience("scout");
    setAudienceError(null);
    setIdeasOpen(false);
    setIdeaNotice("idea cargada · editá lo que quieras");
    void refreshScoutPreview(idea.type, ideaStartAt);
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
        setStartAt(toZonedLocal(parsed, timeZone));
      }
    }
    if (data.endAt) {
      const parsedEnd = new Date(data.endAt);
      if (!Number.isNaN(parsedEnd.getTime())) setEndAt(toZonedLocal(parsedEnd, timeZone));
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
      endAt,
      maxPeople,
      audience: audience ?? "everyone",
      repeatWeekly,
      checklistCheckedIds,
    };

    const clientErrors = validateProposeEventForm(formInput, role, timeZone);
    setAudienceError(audience ? null : "elegí a quién le llega el plan.");
    if (type && !canProposeEventType(role, type)) {
      clientErrors.type = "no podés proponer este tipo de plan con tu rol actual.";
    }
    setErrors(clientErrors);
    if (!audience) {
      document.getElementById("audiencia")?.scrollIntoView({ block: "center" });
      return;
    }
    if (Object.keys(clientErrors).length > 0) return;

    const scoutUserIds = scoutCandidates.filter((c) => !scoutRemovedIds.includes(c.userId)).map((c) => c.userId);

    setSubmitting(true);
    const actionResult = await proposeEventAction({
      ...formInput,
      communitySlug,
      description,
      accessibilityNotes,
      whatsappUrl,
      sourceSite,
      sourceUrl,
      sourceRaw,
      scoutUserIds,
    });
    setSubmitting(false);

    if (!actionResult.ok) {
      setErrors(actionResult.errors);
      if (actionResult.message) setImportMessage({ kind: "error", text: actionResult.message });
      return;
    }
    setCoverUploadFailed(false);
    if (coverFile) {
      // The plan exists now; a cover that fails to upload must not lose it (it can be added from "editar plan").
      const uploaded = await uploadCoverFor(actionResult.events[0]?.id ?? null, coverFile);
      setCoverUploadFailed(!uploaded);
    }
    setResult(actionResult);
  }

  /** Same browser-side upload as the edit screen's cover section (lib/events/cover-actions.ts re-checks it all). */
  async function uploadCoverFor(eventId: string | null, file: File): Promise<boolean> {
    if (!eventId) return false;
    const path = buildCoverPath(communityId, eventId, file.type);
    const { error: uploadError } = await createClient()
      .storage.from(COVER_BUCKET)
      .upload(path, file, { contentType: file.type, upsert: false, cacheControl: "3600" });
    if (uploadError) return false;
    const saved = await setEventCoverAction({ slug: communitySlug, eventId, path });
    if (!saved.ok) {
      await createClient().storage.from(COVER_BUCKET).remove([path]);
      return false;
    }
    return true;
  }

  function onPickCover(file: File | undefined) {
    setCoverError(null);
    if (!file) {
      setCoverFile(null);
      return;
    }
    const problem = validateCoverFile(file);
    if (problem) {
      setCoverError(problem);
      setCoverFile(null);
      return;
    }
    setCoverFile(file);
  }

  if (result && result.ok) {
    const [first] = result.events;
    return (
      <main className="flex-1 space-y-4 px-[22px] pt-6 pb-10">
        <div className="text-3xl text-success">✓</div>
        <h1 className="text-title-1 lowercase">
          {first?.status === "published" ? "publicado en " + communityLabel : "enviado a revisión"}
        </h1>
        <p className="text-text-muted">
          &quot;{title.toLowerCase()}&quot; {first?.status === "published" ? "ya está en el feed." : "quedó en la cola de los organizadores."}
          {repeatWeekly ? ` se crearon ${result.events.length} fechas semanales, una por semana.` : ""}
        </p>
        {coverUploadFailed ? (
          <FormError message="el plan quedó creado, pero no pudimos subir la portada. la podés agregar desde editar plan." />
        ) : null}
        {coverFile && !coverUploadFailed && repeatWeekly && result.events.length > 1 ? (
          <p className="text-sm text-text-muted">la portada quedó en la primera fecha; para las otras, usá editar plan.</p>
        ) : null}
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
    <main className="flex-1 space-y-5 px-[22px] pt-6 pb-10">
      <header className="space-y-1">
        <h1 className="text-title-1 lowercase">proponé un plan</h1>
        <p className="text-sm text-text-muted">{introText}</p>
      </header>

      {ideas.length > 0 ? (
        <details className="rounded-2xl border border-white/10 p-4" open={ideasOpen} onToggle={(e) => setIdeasOpen(e.currentTarget.open)}>
          <summary className="cursor-pointer text-sm font-semibold">planes recomendados para vos</summary>
          <div className="mt-4 space-y-4">
            <p className="text-sm text-text-muted">ideas armadas con lo que te gusta y los planes que ya hiciste en {communityLabel}.</p>
          <div className="flex flex-col gap-3">
                {ideas.map((idea) => (
                  <Card key={idea.id} className="overflow-hidden p-0">
                    <img
                      src={idea.img}
                      alt=""
                      loading="lazy"
                      decoding="async"
                      width={400}
                      height={225}
                      className="block h-auto w-full bg-bg-sheet"
                      style={{ aspectRatio: "16 / 9", objectFit: "cover" }}
                    />
                    <div className="space-y-1 p-4">
                      <p className="text-[11px] tracking-wider text-highlight uppercase">idea · {EVENT_TYPE_LABELS[idea.type]}</p>
                      <p className="text-lg font-semibold tracking-tight">{idea.title}</p>
                      <p className="text-sm text-text-primary/80">{idea.line}</p>
                      <p className="text-xs text-text-muted">{ideaMeta(idea)}</p>
                      <p className="text-sm text-highlight">{idea.reason}</p>
                      <p className="text-xs text-text-muted">scout: {idea.scoutNote}</p>
                      <Button type="button" variant="secondary" className="mt-2 w-full" onClick={() => applyIdea(idea)}>
                        usar esta idea
                      </Button>
                    </div>
                  </Card>
                ))}
              </div>
          </div>
        </details>
      ) : null}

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

      <FormNotice message={ideaNotice} />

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
                aria-disabled={!allowed}
                className={!allowed ? "opacity-60" : undefined}
                onClick={() => {
                  if (!allowed) {
                    setLockedTypeNote(lockedReason(t));
                    return;
                  }
                  setLockedTypeNote(null);
                  setType(t);
                  if (audience === "scout") void refreshScoutPreview(t, startAt);
                }}
              >
                {allowed ? "" : "🔒 "}
                {EVENT_TYPE_LABELS[t]}
              </Chip>
            );
          })}
        </div>
        {lockedTypeNote ? <p className="text-xs text-warning">{lockedTypeNote}</p> : null}
        {lockedTypes.length > 0 ? (
          <p className="text-xs text-text-muted">
            🔒 {joinList(lockedTypes.map((t) => EVENT_TYPE_LABELS[t]))}: {lockedSummary(lockedTypes)}
          </p>
        ) : null}
        <FormError message={errors.type ?? null} />
      </div>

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
      <p className="text-xs text-text-muted">solo lo ven quienes confirman que van.</p>
      <FormError message={errors.whatsappUrl ?? null} />

      <TextField
        label="día y hora"
        type="datetime-local"
        value={startAt}
        onChange={(e) => {
          setStartAt(e.target.value);
          if (audience === "scout") void refreshScoutPreview(type, e.target.value);
        }}
      />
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

      <SwitchCard
        title="repetir semanal"
        hint={repeatWeekly ? "se crean 8 fechas, una por semana; después editás cada una" : "un solo día"}
        checked={repeatWeekly}
        onChange={setRepeatWeekly}
      />

      <div className="space-y-2">
        <p className="text-sm text-text-muted">portada (opcional)</p>
        <label className="inline-flex h-11 cursor-pointer items-center rounded-full border border-white/10 bg-bg-card px-4 text-sm font-medium text-text-primary">
          {coverFile ? "cambiar imagen" : "elegir imagen"}
          <input type="file" accept={COVER_ACCEPT} className="sr-only" onChange={(e) => onPickCover(e.target.files?.[0])} />
        </label>
        {coverFile ? <p className="text-xs text-text-muted">{coverFile.name}</p> : <p className="text-xs text-text-muted">JPG, PNG o WebP, hasta 5 MB.</p>}
        <FormError message={coverError} />
      </div>

      <div className="space-y-2" id="audiencia">
        <p className="text-sm text-text-muted">¿a quién le llega? elegí una opción</p>
        <div className="flex flex-col gap-2">
          {audienceOptions(communityName).map((option) => (
            <Card
              key={option.value}
              className={`cursor-pointer p-3 ${audience === option.value ? "border border-white" : ""}`}
              onClick={() => {
                setAudience(option.value);
                setAudienceError(null);
                if (option.value === "scout") void refreshScoutPreview(type, startAt);
              }}
            >
              <p className="text-sm font-semibold">{option.label}</p>
              <p className="text-xs text-text-muted">{option.hint}</p>
            </Card>
          ))}
        </div>
        <FormError message={audienceError} />

        {audience === "scout" ? (
          <div className="space-y-2 pt-1">
            {scoutLoading ? (
              <p className="text-xs text-text-muted">buscando a quién le puede copar...</p>
            ) : scoutCandidates.length === 0 ? (
              <p className="text-xs text-text-muted">elegí el tipo de plan y el día para ver a quién scoutear.</p>
            ) : (
              <>
                <p className="text-xs text-highlight">el scout sugiere a {scoutCandidates.length} personas · tocá para sacar o volver a sumar</p>
                <div className="space-y-2">
                  {scoutCandidates.map((candidate) => {
                    const on = !scoutRemovedIds.includes(candidate.userId);
                    return (
                      <Card
                        key={candidate.userId}
                        className={`flex cursor-pointer items-center justify-between gap-3 p-3 ${on ? "" : "opacity-40"}`}
                        onClick={() => toggleScoutCandidate(candidate.userId)}
                      >
                        <div>
                          <p className="text-sm font-semibold">{candidate.firstName}</p>
                          <p className="text-xs text-text-muted">{candidate.reason}</p>
                        </div>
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
                <p className="text-xs text-text-muted">invitamos a {scoutInviteCount} personas. solo usamos lo que cada una eligió compartir en su perfil.</p>
              </>
            )}
          </div>
        ) : null}
      </div>

      <Button type="button" variant="primary" className="w-full" onClick={handleSubmit} disabled={submitting}>
        {submitting ? "enviando..." : submitLabel}
      </Button>
    </main>
  );
}
