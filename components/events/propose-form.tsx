"use client";

// Ticket 006's propose screen is the app's first form with real dynamic
// behaviour (the format selector swaps fields, "traer" fetches a link
// server-side and prefills the form, repeat weekly and the safety
// checklist gate submission) - unlike tickets 001-004's plain Server
// Action forms, this needs client state to drive, so it's a client
// component that calls the Server Actions directly as functions instead
// of binding one to a <form action>.
import { useEffect, useMemo, useRef, useState } from "react";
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
import { CoverDropzone } from "@/components/ui/cover-dropzone";
import { FormSection } from "@/components/ui/form-section";
import { RadioCardGroup, type RadioCardOption } from "@/components/ui/radio-card-group";
import { SegmentedChoice } from "@/components/ui/segmented-choice";
import { StickyCta } from "@/components/ui/sticky-cta";
import { SwitchCard } from "@/components/ui/switch-card";
import { ERROR_MESSAGE_CLASS, FormError, FormNotice } from "@/components/ui/form-message";
import { WhenFields } from "@/components/events/when-fields";
import { TextareaField } from "@/components/ui/textarea";
import { TextField } from "@/components/ui/text-field";
import { getScoutPreviewAction, importEventLinkAction, proposeEventAction, type ProposeEventActionResult } from "@/lib/events/actions";
import { EVENT_TYPE_LABELS, EVENT_TYPES, LOCATION_TYPE_LABELS, LOCATION_TYPES } from "@/lib/events/labels";
import { SAFETY_CHECKLIST_ITEMS } from "@/lib/events/safety-checklist";
import { SOURCE_SITE_LABELS, type SourceSite } from "@/lib/events/link-import";
import { formatLocalEs } from "@/lib/events/datetime-fields";
import { withoutFieldError } from "@/lib/events/form-errors";
import { MAX_PEOPLE_QUICK_PICKS, validateProposeEventForm, type ProposeEventFormErrors } from "@/lib/events/validation";
import { nextOccurrenceLocal, type ScoredIdea } from "@/lib/scout/ideas";
import { toZonedLocal } from "@/lib/time/zone";
import { roleLabel } from "@/lib/communities/role-labels";
import { defaultStartAt } from "@/lib/events/default-start";
import { createClient } from "@/lib/supabase/client";
import { buildCoverPath, COVER_BUCKET, validateCoverFile } from "@/lib/events/cover";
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
    { value: "everyone", label: "mandar a todos en " + communityName.toLowerCase(), hint: "le llega a toda la comunidad" },
    { value: "scout", label: "scoutear gente a la que le copa esto", hint: "pocas personas con gustos parecidos" },
  ];
}

const WEEKDAY_LABELS = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];

const NEEDED_ROLE_HINT: Record<MemberRole, string> = {
  member: "miembros",
  trusted_host: "hosts de confianza",
  organizer: "organizadores",
  admin: "admins",
};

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
  const [coverPreview, setCoverPreview] = useState<string | null>(null);
  const [importPreview, setImportPreview] = useState<{ title: string; meta: string; site: SourceSite } | null>(null);
  const coverPreviewRef = useRef<string | null>(null);
  useEffect(() => () => {
    if (coverPreviewRef.current) URL.revokeObjectURL(coverPreviewRef.current);
  }, []);
  const [coverError, setCoverError] = useState<string | null>(null);
  const [coverUploadFailed, setCoverUploadFailed] = useState(false);
  const [repeatWeekly, setRepeatWeekly] = useState(false);
  const [checklistCheckedIds, setChecklistCheckedIds] = useState<string[]>([]);

  const [errors, setErrors] = useState<ProposeEventFormErrors>({});
  /** A message under a field goes away as soon as that field is edited; the next submit re-checks everything. */
  const clearError = (field: keyof ProposeEventFormErrors) => setErrors((prev) => withoutFieldError(prev, field));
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

  function lockedReason(t: EventType): string {
    const needed = lowestRoleFor(t);
    return needed
      ? `${EVENT_TYPE_LABELS[t]}: para proponerlo necesitás ser ${roleLabel(needed)} (pedíselo a un organizador).`
      : `${EVENT_TYPE_LABELS[t]}: todavía no se puede proponer.`;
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
    clearError("checklistCheckedIds");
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
    setImportPreview(null);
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
    const importedStart = data.startAt && !Number.isNaN(new Date(data.startAt).getTime()) ? formatLocalEs(toZonedLocal(new Date(data.startAt), timeZone)) : "";
    setImportPreview({ title: data.title, meta: [importedStart, data.location].filter(Boolean).join(" · "), site: data.sourceSite });
    setImportMessage({ kind: "ok", text: "revisá los datos antes de publicar." });
  }

  function resetForMode(mode: "link" | "none") {
    setLinkMode(mode);
    if (mode === "none") {
      setLinkUrl("");
      setSourceSite(null);
      setSourceUrl(null);
      setSourceRaw(null);
      setImportMessage(null);
      setImportPreview(null);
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
    if (!audience || Object.keys(clientErrors).length > 0) {
      // The first message in page order, not always the audience one: a missing name sits higher up.
      scrollToFirstError();
      return;
    }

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
      scrollToFirstError();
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

  function setCover(file: File | null) {
    if (coverPreviewRef.current) URL.revokeObjectURL(coverPreviewRef.current);
    const url = file ? URL.createObjectURL(file) : null;
    coverPreviewRef.current = url;
    setCoverFile(file);
    setCoverPreview(url);
  }

  function onPickCover(file: File | undefined) {
    setCoverError(null);
    if (!file) {
      setCover(null);
      return;
    }
    const problem = validateCoverFile(file);
    if (problem) {
      setCoverError(problem);
      setCover(null);
      return;
    }
    setCover(file);
  }

  /** After a failed submit, bring the first message into view: with a sticky publish bar the field it belongs to may be off screen. */
  function scrollToFirstError() {
    requestAnimationFrame(() => document.querySelector<HTMLElement>('main [role="alert"]')?.scrollIntoView({ block: "center", behavior: "smooth" }));
  }

  if (result && result.ok) {
    const [first] = result.events;
    return (
      <main className="flex-1 space-y-4 px-[22px] pt-6 pb-10">
        <div className="text-title text-success">✓</div>
        <h1 className="text-title lowercase">
          {first?.status === "published" ? "publicado en " + communityLabel : "enviado a revisión"}
        </h1>
        <p className="text-text-tertiary">
          &quot;{title.toLowerCase()}&quot; {first?.status === "published" ? "ya está en el feed." : "quedó en la cola de los organizadores."}
          {repeatWeekly ? ` se crearon ${result.events.length} fechas semanales, una por semana.` : ""}
        </p>
        {coverUploadFailed ? (
          <FormError message="el plan quedó creado, pero no pudimos subir la portada. la podés agregar desde editar plan." />
        ) : null}
        {coverFile && !coverUploadFailed && repeatWeekly && result.events.length > 1 ? (
          <p className="text-secondary text-text-secondary">la portada quedó en la primera fecha; para las otras, usá editar plan.</p>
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

  const typeOptions: RadioCardOption<EventType>[] = EVENT_TYPES.map((t) => {
    const allowed = canProposeEventType(role, t);
    const needed = lowestRoleFor(t);
    return {
      value: t,
      label: EVENT_TYPE_LABELS[t],
      locked: !allowed,
      hint: allowed
        ? getEventPermission(role, t) === "publish"
          ? "se publica al toque"
          : "lo revisa un organizador"
        : needed
          ? `solo ${NEEDED_ROLE_HINT[needed]}`
          : "todavía no se puede proponer",
    };
  });
  const audienceChoices = audienceOptions(communityName);
  const selectedAudience = audienceChoices.find((option) => option.value === audience) ?? null;

  return (
    <main className="flex flex-1 flex-col px-[22px] pt-2">
      <header className="space-y-1.5">
        <h1 className="text-title lowercase">proponé un plan</h1>
        <p className="text-body text-text-secondary">pegá un link de luma, eventbrite o meetup, o armalo de cero.</p>
      </header>

      <div className="mt-6 space-y-6 pb-8">
        {ideas.length > 0 ? (
          <details
            className="group rounded-card border border-line bg-bg-card"
            open={ideasOpen}
            onToggle={(e) => setIdeasOpen(e.currentTarget.open)}
          >
            <summary className="flex min-h-[60px] cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 focus-visible:ring-2 focus-visible:ring-accent-warm focus-visible:outline-none [&::-webkit-details-marker]:hidden">
              <span className="min-w-0">
                <span className="block text-row">planes recomendados para vos</span>
                <span className="block text-caption text-text-tertiary">{ideas.length} ideas con lo que te gusta</span>
              </span>
              <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5 shrink-0 text-text-tertiary transition-transform group-open:rotate-180 motion-reduce:transition-none" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="m6 9 6 6 6-6" />
              </svg>
            </summary>
            <ul className="divide-y divide-line px-4 pb-1">
              {ideas.map((idea) => (
                <li key={idea.id} className="flex items-center gap-3 py-3">
                  <img
                    src={idea.img}
                    alt=""
                    loading="lazy"
                    decoding="async"
                    width={56}
                    height={56}
                    className="h-14 w-14 shrink-0 rounded-2xl bg-bg-sheet object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="line-clamp-2 text-row">{idea.title}</p>
                    <p className="truncate text-caption text-text-tertiary">{ideaMeta(idea)}</p>
                    <p className="truncate text-caption text-accent-reason">{idea.reason}</p>
                  </div>
                  <Button type="button" size="sm" variant="secondary" aria-label={`usar esta idea: ${idea.title}`} onClick={() => applyIdea(idea)}>
                    usar
                  </Button>
                </li>
              ))}
            </ul>
          </details>
        ) : null}

        <div className="space-y-3">
          <SegmentedChoice
            label="cómo armás el plan"
            options={[
              { value: "link", label: "tengo un link" },
              { value: "none", label: "crear sin link" },
            ]}
            value={linkMode}
            onChange={resetForMode}
          />

          {linkMode === "link" ? (
            <div className="space-y-3">
              <div className="flex gap-2">
                <TextField
                  label=""
                  aria-label="link del evento"
                  placeholder="pegá el link (luma, meetup, eventbrite...)"
                  value={linkUrl}
                  onChange={(e) => setLinkUrl(e.target.value)}
                  className="flex-1"
                />
                <Button type="button" size="md" className="h-[52px]" onClick={handleImport} disabled={importing || !linkUrl.trim()}>
                  {importing ? (
                    <>
                      <span aria-hidden="true" className="h-4 w-4 animate-spin rounded-full border-2 border-bg-base/30 border-t-bg-base motion-reduce:animate-none" />
                      trayendo...
                    </>
                  ) : (
                    "traer"
                  )}
                </Button>
              </div>
              {importing ? (
                <div role="status" aria-live="polite" className="flex items-center gap-4 rounded-card border border-line bg-bg-card p-3.5">
                  <span aria-hidden="true" className="h-14 w-14 shrink-0 animate-pulse rounded-2xl bg-bg-raised motion-reduce:animate-none" />
                  <span className="min-w-0 flex-1 space-y-2">
                    <span className="block h-3.5 w-3/4 animate-pulse rounded-full bg-bg-raised motion-reduce:animate-none" />
                    <span className="block h-3 w-1/2 animate-pulse rounded-full bg-bg-raised motion-reduce:animate-none" />
                    <span className="block text-caption text-text-tertiary">trayendo título, fecha y lugar del link...</span>
                  </span>
                </div>
              ) : importPreview && importMessage?.kind === "ok" ? (
                <div className="flex items-center gap-4 rounded-card border border-line bg-bg-card p-3.5">
                  <span aria-hidden="true" className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#2fd18b] to-[#0b8f5a] text-heading text-bg-base">
                    {importPreview.title.slice(0, 1).toLowerCase()}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-row">{importPreview.title.toLowerCase()}</span>
                    {importPreview.meta ? <span className="block truncate text-caption text-text-tertiary">{importPreview.meta}</span> : null}
                    <span className="block text-caption text-success">✓ traído de {SOURCE_SITE_LABELS[importPreview.site].toLowerCase()} · revisalo antes de publicar</span>
                  </span>
                </div>
              ) : importMessage?.kind === "error" ? (
                <FormError message={importMessage.text} />
              ) : (
                <p className="text-caption text-text-tertiary">si no tenés link, tocá &quot;crear sin link&quot; y completá los datos a mano.</p>
              )}
            </div>
          ) : null}
          {linkMode === "none" && importMessage?.kind === "error" ? <FormError message={importMessage.text} /> : null}
        </div>

        <FormNotice message={ideaNotice} />

        <FormSection title="qué">
          <TextField label="nombre del plan" placeholder="ej. cena de founders" value={title} onChange={(e) => {
              setTitle(e.target.value);
              clearError("title");
            }} />
          <FormError message={errors.title ?? null} />

          <div className="space-y-2">
            <p className="text-caption text-text-tertiary">tipo de plan</p>
            <RadioCardGroup
              label="tipo de plan"
              options={typeOptions}
              value={type}
              onChange={(t) => {
                setLockedTypeNote(null);
                setType(t);
                clearError("type");
                if (audience === "scout") void refreshScoutPreview(t, startAt);
              }}
              onLockedPress={(t) => setLockedTypeNote(lockedReason(t))}
            />
            <p className={ERROR_MESSAGE_CLASS}>
              {introText}
              {lockedTypeNote ? <span className="mt-1.5 block font-semibold">{lockedTypeNote}</span> : null}
            </p>
            <FormError message={errors.type ?? null} />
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
              if (audience === "scout") void refreshScoutPreview(type, next);
            }}
            onEndChange={(next) => {
              setEndAt(next);
              clearError("endAt");
            }}
            startError={errors.startAt ?? null}
            endError={errors.endAt ?? null}
          />
          <SwitchCard
            title="repetir semanal"
            hint={repeatWeekly ? "se crean 8 fechas, una por semana; después editás cada una" : "un solo día"}
            checked={repeatWeekly}
            onChange={setRepeatWeekly}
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
              <TextField
                label={locationType === "hybrid" ? "lugar (presencial)" : "lugar"}
                placeholder="ej. cowork centro"
                value={address}
                onChange={(e) => {
                  setAddress(e.target.value);
                  clearError("address");
                }}
              />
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
              hint="personas · al llenarse hay lista de espera"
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

          <div className="space-y-2" id="audiencia">
            <p className="text-caption text-text-tertiary">¿a quién le llega? elegí una opción</p>
            <SegmentedChoice
              label="a quién le llega"
              options={audienceChoices}
              value={audience}
              onChange={(next) => {
                setAudience(next);
                setAudienceError(null);
                if (next === "scout") void refreshScoutPreview(type, startAt);
              }}
            />
            {selectedAudience || audienceError ? null : <p className="text-caption text-text-tertiary">hace falta elegir una antes de publicar.</p>}
            <FormError message={audienceError} />

            {audience === "scout" ? (
              <div className="space-y-2 pt-1">
                {scoutLoading ? (
                  <p className="text-caption text-text-tertiary">buscando a quién le puede copar...</p>
                ) : scoutCandidates.length === 0 ? (
                  <p className="text-caption text-text-tertiary">elegí el tipo de plan y el día para ver a quién scoutear.</p>
                ) : (
                  <>
                    <p className="text-caption text-accent-reason">el scout sugiere a {scoutCandidates.length} personas · tocá para sacar o volver a sumar</p>
                    <ul className="divide-y divide-line">
                      {scoutCandidates.map((candidate) => {
                        const on = !scoutRemovedIds.includes(candidate.userId);
                        return (
                          <li key={candidate.userId}>
                            <button
                              type="button"
                              aria-pressed={on}
                              onClick={() => toggleScoutCandidate(candidate.userId)}
                              className={`flex min-h-[56px] w-full items-center justify-between gap-3 py-2.5 text-left focus-visible:ring-2 focus-visible:ring-accent-warm focus-visible:outline-none ${on ? "" : "opacity-40"}`}
                            >
                              <span>
                                <span className="block text-row">{candidate.firstName}</span>
                                <span className="block text-caption text-text-tertiary">{candidate.reason}</span>
                              </span>
                              <span
                                aria-hidden
                                className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border-2 text-label ${
                                  on ? "border-success bg-success text-bg-base" : "border-white/20 text-transparent"
                                }`}
                              >
                                ✓
                              </span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                    <p className="text-caption text-text-tertiary">invitamos a {scoutInviteCount} personas. solo usamos lo que cada una eligió compartir en su perfil.</p>
                  </>
                )}
              </div>
            ) : null}
          </div>
        </FormSection>

        <FormSection title="detalles" hint="todo esto es opcional">
          <div className="space-y-2">
            <p className="text-caption text-text-tertiary">portada</p>
            <CoverDropzone
              previewUrl={coverPreview}
              fileName={coverFile?.name ?? null}
              onFile={(file) => onPickCover(file)}
              onRemove={() => onPickCover(undefined)}
              removeLabel="sacar imagen"
            />
            <FormError message={coverError} />
          </div>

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
            hint="solo lo ven quienes confirman que van."
          />
          <FormError message={errors.whatsappUrl ?? null} />
        </FormSection>

        {needsChecklist ? (
          <Card className="space-y-3">
            <p className="text-label">antes de enviar, confirmá:</p>
            <div className="space-y-2.5">
              {SAFETY_CHECKLIST_ITEMS.map((item) => (
                <label key={item.id} className="flex items-start gap-3 text-secondary text-text-primary">
                  <input
                    type="checkbox"
                    checked={checklistCheckedIds.includes(item.id)}
                    onChange={() => toggleChecklistItem(item.id)}
                    className="mt-0.5 h-5 w-5 shrink-0 accent-white"
                  />
                  {item.label}
                </label>
              ))}
            </div>
            <FormError message={!checklistComplete ? errors.checklistCheckedIds ?? null : null} />
          </Card>
        ) : null}
      </div>

      <StickyCta>
        <Button type="button" variant="primary" className="w-full" onClick={handleSubmit} disabled={submitting}>
          {submitting ? "enviando..." : submitLabel}
        </Button>
        {outcome === "pending" ? <p className="text-center text-caption text-text-tertiary">lo revisa un organizador antes de salir</p> : null}
      </StickyCta>
    </main>
  );
}
