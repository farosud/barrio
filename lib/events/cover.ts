// P0 gap (spec 3.6): event cover images. The rules live here once; the SQL
// side (supabase/migrations/20261214200001_p0gap_event_cover.sql) enforces
// the same path shape and the bucket enforces the size and type limits.

export const COVER_BUCKET = "event-covers";
export const COVER_MAX_BYTES = 5 * 1024 * 1024;

const EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

export const COVER_ACCEPT = Object.keys(EXTENSIONS).join(",");

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";

/** <community_id>/<event_id>/<uuid>.<jpg|png|webp> - what events.cover_url holds for an uploaded cover. */
const COVER_PATH = new RegExp(`^(${UUID})/(${UUID})/${UUID}\\.(jpg|png|webp)$`);

export function isCoverPath(value: string | null | undefined): value is string {
  return typeof value === "string" && COVER_PATH.test(value);
}

/** True when the path is a cover for exactly this event of exactly this community. */
export function isCoverPathFor(path: string, communityId: string, eventId: string): boolean {
  const match = COVER_PATH.exec(path);
  return match !== null && match[1] === communityId && match[2] === eventId;
}

/** Message in es-AR, or null when the file is acceptable. */
export function validateCoverFile(file: { type: string; size: number }): string | null {
  if (!(file.type in EXTENSIONS)) return "la portada tiene que ser una imagen JPG, PNG o WebP.";
  if (file.size <= 0) return "ese archivo está vacío.";
  if (file.size > COVER_MAX_BYTES) return "la imagen pesa más de 5 MB. probá con una más liviana.";
  return null;
}

export function buildCoverPath(communityId: string, eventId: string, mimeType: string, fileId: string = crypto.randomUUID()): string {
  const extension = EXTENSIONS[mimeType];
  if (!extension) throw new Error("unsupported cover type");
  return `${communityId}/${eventId}/${fileId}.${extension}`;
}

/** es-AR copy for the errors set_event_cover raises. */
export function coverErrorMessage(raw: string): string {
  if (raw.includes("event_cover_forbidden")) return "solo quien organiza el plan puede cambiar la portada.";
  if (raw.includes("event_cover_closed")) return "este plan ya no se puede editar.";
  if (raw.includes("event_cover_missing_file")) return "no encontramos la imagen que subiste. probá de nuevo.";
  return "no pudimos guardar la portada. probá de nuevo.";
}
