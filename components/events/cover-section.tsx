"use client";

// P0 gap (spec 3.6): "portada" on the edit screen. Own section, own buttons -
// it does not ride on the plan form's submit, so changing a cover never
// re-sends a half-edited plan. The browser uploads straight to the private
// event-covers bucket under the member's session; the storage policies and
// set_event_cover() decide whether it is allowed.
import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { FormError } from "@/components/ui/form-message";
import { createClient } from "@/lib/supabase/client";
import { buildCoverPath, COVER_ACCEPT, COVER_BUCKET, validateCoverFile } from "@/lib/events/cover";
import { setEventCoverAction } from "@/lib/events/cover-actions";

type CoverSectionProps = {
  slug: string;
  communityId: string;
  eventId: string;
  currentPath: string | null;
  currentUrl: string | null;
};

export function CoverSection({ slug, communityId, eventId, currentPath, currentUrl }: CoverSectionProps) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  async function removeFile(path: string | null) {
    if (!path) return;
    await createClient().storage.from(COVER_BUCKET).remove([path]);
  }

  function onPick(file: File | undefined) {
    setError(null);
    setNotice(null);
    if (!file) return;
    const problem = validateCoverFile(file);
    if (problem) {
      setError(problem);
      if (input.current) input.current.value = "";
      return;
    }

    startTransition(async () => {
      const path = buildCoverPath(communityId, eventId, file.type);
      const { error: uploadError } = await createClient()
        .storage.from(COVER_BUCKET)
        .upload(path, file, { contentType: file.type, upsert: false, cacheControl: "3600" });
      if (uploadError) {
        setError("no pudimos subir la imagen. probá de nuevo.");
        return;
      }

      const result = await setEventCoverAction({ slug, eventId, path });
      if (!result.ok) {
        await removeFile(path);
        setError(result.message);
        return;
      }

      await removeFile(currentPath);
      setNotice("listo, la portada quedó.");
      if (input.current) input.current.value = "";
      router.refresh();
    });
  }

  function onRemove() {
    setError(null);
    setNotice(null);
    startTransition(async () => {
      const result = await setEventCoverAction({ slug, eventId, path: null });
      if (!result.ok) {
        setError(result.message);
        return;
      }
      await removeFile(currentPath);
      setNotice("listo, sacaste la portada.");
      router.refresh();
    });
  }

  return (
    <Card id="portada" className="mx-5 mb-10 space-y-3">
      <h2 className="text-lg font-semibold lowercase">portada</h2>
      {currentUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- a short-lived signed URL from a private bucket, nothing for next/image to optimize
        <img src={currentUrl} alt="portada actual del plan" className="aspect-[16/9] w-full rounded-2xl object-cover" />
      ) : (
        <p className="text-text-muted">este plan todavía no tiene portada.</p>
      )}
      <p className="text-sm text-text-muted">JPG, PNG o WebP, hasta 5 MB. la ven las personas de la comunidad.</p>
      <input
        ref={input}
        id="cover-file"
        type="file"
        accept={COVER_ACCEPT}
        disabled={pending}
        aria-label="elegir imagen de portada"
        onChange={(event) => onPick(event.target.files?.[0])}
        className="block w-full text-sm text-text-muted file:mr-3 file:rounded-full file:border-0 file:bg-bg-card file:px-4 file:py-2 file:text-text-primary"
      />
      {currentUrl ? (
        <Button variant="secondary" disabled={pending} onClick={onRemove} className="h-11 text-sm">
          sacar portada
        </Button>
      ) : null}
      {pending ? <p className="text-sm text-text-muted">un momento…</p> : null}
      {notice ? <p className="text-sm text-text-primary">{notice}</p> : null}
      <FormError message={error} />
    </Card>
  );
}
