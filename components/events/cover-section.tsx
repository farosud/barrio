"use client";

// P0 gap (spec 3.6): "portada" on the edit screen. Own section, own buttons -
// it does not ride on the plan form's submit, so changing a cover never
// re-sends a half-edited plan. The browser uploads straight to the private
// event-covers bucket under the member's session; the storage policies and
// set_event_cover() decide whether it is allowed. It sits inside the edit
// form's "detalles" group, above the save button.
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CoverDropzone } from "@/components/ui/cover-dropzone";
import { FormError } from "@/components/ui/form-message";
import { createClient } from "@/lib/supabase/client";
import { buildCoverPath, COVER_BUCKET, validateCoverFile } from "@/lib/events/cover";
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
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  async function removeFile(path: string | null) {
    if (!path) return;
    await createClient().storage.from(COVER_BUCKET).remove([path]);
  }

  function onPick(file: File) {
    setError(null);
    setNotice(null);
    const problem = validateCoverFile(file);
    if (problem) {
      setError(problem);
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
    <div id="portada" className="space-y-2">
      <p className="text-caption text-text-tertiary">portada</p>
      <CoverDropzone previewUrl={currentUrl} previewAlt="portada actual del plan" busy={pending} onFile={onPick} onRemove={onRemove}>
        {!currentUrl ? <p className="text-caption text-text-tertiary">este plan todavía no tiene portada. la ven las personas de la comunidad.</p> : null}
      </CoverDropzone>
      {notice ? <p className="text-secondary text-success">{notice}</p> : null}
      <FormError message={error} />
    </div>
  );
}
