"use client";

// Ticket 020's host check-in screen: a camera scanner (getUserMedia +
// jsQR, pure JS, no network, no BarcodeDetector dependency) with a
// "pegá el código" fallback, plus the manual guest list - both update
// the same local state so counts and rows stay in sync regardless of
// which path checked someone in. A client component for the same reason
// tickets 006/008/009/012's forms are: real interactive state (camera
// frames, search, optimistic row updates) a plain Server Action form
// can't drive.
import { useEffect, useRef, useState } from "react";
import jsQR from "jsqr";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { manualCheckInAction, scanCheckInAction, undoCheckInAction, type CheckInActionResult } from "@/lib/checkin/actions";
import type { GuestListRow } from "@/lib/checkin/service";
import { memberLabel } from "@/lib/profile/labels";
import { NO_SHOW_COPY } from "@/lib/reliability/copy";
import { clearNoShowAction, markNoShowAction, type NoShowActionResult } from "@/lib/reliability/actions";
import type { AttendancePhase } from "@/lib/reliability/window";

type CheckInScreenProps = {
  communitySlug: string;
  eventId: string;
  eventTitle: string;
  initialGuests: GuestListRow[];
  /** Ticket 022: check-in still open (scanner + check-in), marking no-shows, or frozen. Decided on the server per request. */
  phase: AttendancePhase;
  /** Set while the check-in window has not opened yet (e.g. "mar 15 dic a las 18:30"): scanner and check-in buttons wait for it. */
  opensAtLabel?: string | null;
};

// Scanning the same code again within this window is ignored, so holding
// the camera steady on one QR doesn't fire the same check-in repeatedly.
const SCAN_DEBOUNCE_MS = 4000;

export function CheckInScreen({ communitySlug, eventId, eventTitle, initialGuests, phase, opensAtLabel = null }: CheckInScreenProps) {
  const notOpenYet = phase === "check_in" && opensAtLabel !== null;
  const [guests, setGuests] = useState(initialGuests);
  const [search, setSearch] = useState("");
  const [toast, setToast] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const [busyRsvpId, setBusyRsvpId] = useState<string | null>(null);

  const checkedInCount = guests.filter((g) => g.checkedInAt).length;
  const filteredGuests = guests.filter((g) => memberLabel(g.displayName).toLowerCase().includes(search.trim().toLowerCase()));

  function applyResult(result: CheckInActionResult) {
    if (!result.ok) {
      setToast({ kind: "error", text: result.message });
      return;
    }
    setGuests((prev) =>
      prev.map((g) => (g.rsvpId === result.rsvpId ? { ...g, checkedInAt: result.checkedInAt, checkInMethod: g.checkInMethod ?? "manual" } : g)),
    );
    setToast({ kind: "success", text: result.alreadyCheckedIn ? `ya estaba adentro · ${memberLabel(result.displayName)}` : `listo, ${memberLabel(result.displayName)}` });
  }

  async function handleManualCheckIn(rsvpId: string) {
    setBusyRsvpId(rsvpId);
    const result = await manualCheckInAction(communitySlug, eventId, rsvpId);
    setBusyRsvpId(null);
    if (result.ok) {
      setGuests((prev) => prev.map((g) => (g.rsvpId === rsvpId ? { ...g, checkedInAt: result.checkedInAt, checkInMethod: "manual" } : g)));
      setToast({ kind: "success", text: result.alreadyCheckedIn ? `ya estaba adentro · ${memberLabel(result.displayName)}` : `listo, ${memberLabel(result.displayName)}` });
    } else {
      setToast({ kind: "error", text: result.message });
    }
  }

  async function handleUndo(rsvpId: string) {
    setBusyRsvpId(rsvpId);
    const result = await undoCheckInAction(communitySlug, eventId, rsvpId);
    setBusyRsvpId(null);
    if (result.ok) {
      setGuests((prev) => prev.map((g) => (g.rsvpId === rsvpId ? { ...g, checkedInAt: null, checkInMethod: null } : g)));
      setToast({ kind: "success", text: `deshecho · ${memberLabel(result.displayName)}` });
    } else {
      setToast({ kind: "error", text: result.message });
    }
  }

  async function handleNoShow(rsvpId: string, kind: "mark" | "clear") {
    setBusyRsvpId(rsvpId);
    const result: NoShowActionResult =
      kind === "mark" ? await markNoShowAction(communitySlug, eventId, rsvpId) : await clearNoShowAction(communitySlug, eventId, rsvpId);
    setBusyRsvpId(null);
    if (!result.ok) {
      setToast({ kind: "error", text: result.message });
      return;
    }
    setGuests((prev) =>
      prev.map((g) => (g.rsvpId === rsvpId ? { ...g, noShow: result.noShow, noShowSource: result.noShow ? "host" : null } : g)),
    );
    setToast({ kind: "success", text: result.noShow ? `marcado como ausente · ${memberLabel(result.displayName)}` : `listo, ${memberLabel(result.displayName)} sí vino` });
  }

  async function handleScannedCode(code: string) {
    const result = await scanCheckInAction(communitySlug, eventId, code);
    applyResult(result);
  }

  return (
    <main className="flex-1 space-y-5 px-[22px] pt-2 pb-10">
      <header className="space-y-1">
        <h1 className="text-title-detail lowercase">{eventTitle}</h1>
        <p className="text-text-tertiary">
          {checkedInCount} de {guests.length} adentro
        </p>
      </header>

      {toast ? (
        <p role="status" className={`rounded-xl px-3 py-2 text-secondary ${toast.kind === "success" ? "bg-success-surface text-success" : "bg-warning-surface text-warning"}`}>
          {toast.text}
        </p>
      ) : null}

      {notOpenYet ? (
        <p role="status" className="rounded-xl bg-warning-surface px-3 py-2 text-secondary text-warning">
          el check-in abre 2 h antes del plan: {opensAtLabel}.
        </p>
      ) : null}
      {phase === "check_in" && !notOpenYet ? <Scanner onScanned={handleScannedCode} /> : null}
      {phase === "marking" ? <p className="text-secondary text-text-secondary">{NO_SHOW_COPY.markingHint}</p> : null}
      {phase === "frozen" ? <p className="text-secondary text-text-secondary">{NO_SHOW_COPY.frozenHint}</p> : null}

      <div className="space-y-3">
        <p className="text-label">lista de invitados</p>
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="buscar por nombre"
          aria-label="buscar por nombre"
          className="w-full rounded-xl border border-white/10 bg-bg-sheet px-4 py-3 text-text-primary placeholder:text-text-tertiary"
        />

        {filteredGuests.length === 0 ? (
          <p className="text-text-tertiary">nadie coincide con esa búsqueda.</p>
        ) : (
          <div className="space-y-2">
            {filteredGuests.map((guest) => (
              <Card key={guest.rsvpId} className="flex items-center justify-between gap-3">
                <div>
                  <p className="font-medium">{memberLabel(guest.displayName)}</p>
                  <p className="text-caption text-text-tertiary">
                    {guest.checkedInAt
                      ? `adentro · ${new Date(guest.checkedInAt).toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" })}`
                      : guest.noShow
                        ? guest.noShowSource === "host"
                          ? NO_SHOW_COPY.hostLabel
                          : NO_SHOW_COPY.autoLabel
                        : NO_SHOW_COPY.notRecorded}
                  </p>
                </div>
                {guest.checkedInAt ? (
                  phase === "frozen" ? null : (
                    <Button variant="secondary" disabled={busyRsvpId === guest.rsvpId} onClick={() => handleUndo(guest.rsvpId)}>
                      deshacer
                    </Button>
                  )
                ) : phase === "check_in" ? (
                  <Button variant="primary" disabled={notOpenYet || busyRsvpId === guest.rsvpId} onClick={() => handleManualCheckIn(guest.rsvpId)}>
                    check-in
                  </Button>
                ) : phase === "marking" ? (
                  guest.noShow ? (
                    <Button variant="secondary" disabled={busyRsvpId === guest.rsvpId} onClick={() => handleNoShow(guest.rsvpId, "clear")}>
                      {NO_SHOW_COPY.clearButton}
                    </Button>
                  ) : (
                    <Button variant="secondary" disabled={busyRsvpId === guest.rsvpId} onClick={() => handleNoShow(guest.rsvpId, "mark")}>
                      {NO_SHOW_COPY.markButton}
                    </Button>
                  )
                ) : null}
              </Card>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}

function Scanner({ onScanned }: { onScanned: (code: string) => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const frameRef = useRef<number | null>(null);
  const lastCodeRef = useRef<{ code: string; at: number } | null>(null);

  const [active, setActive] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pasted, setPasted] = useState("");

  function stopCamera() {
    if (frameRef.current !== null) {
      cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
    }
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    setActive(false);
  }

  useEffect(() => stopCamera, []);

  async function startCamera() {
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setActive(true);
      tick();
    } catch {
      setError("no pudimos acceder a la cámara. revisá los permisos o usá el código manual.");
    }
  }

  function tick() {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || video.readyState !== video.HAVE_ENOUGH_DATA) {
      frameRef.current = requestAnimationFrame(tick);
      return;
    }

    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const context = canvas.getContext("2d");
    if (!context) {
      frameRef.current = requestAnimationFrame(tick);
      return;
    }

    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    const imageData = context.getImageData(0, 0, canvas.width, canvas.height);
    const result = jsQR(imageData.data, imageData.width, imageData.height);

    if (result?.data) {
      submitScan(result.data);
    }

    frameRef.current = requestAnimationFrame(tick);
  }

  function submitScan(code: string) {
    const now = Date.now();
    const last = lastCodeRef.current;
    if (last && last.code === code && now - last.at < SCAN_DEBOUNCE_MS) {
      return;
    }
    lastCodeRef.current = { code, at: now };
    onScanned(code);
  }

  function handlePasteSubmit() {
    const code = pasted.trim();
    if (!code) return;
    submitScan(code);
    setPasted("");
  }

  return (
    <Card className="space-y-3">
      <div className="flex items-center justify-between">
        <p className="text-label">escanear entrada</p>
        {active ? (
          <Button variant="secondary" onClick={stopCamera}>
            apagar cámara
          </Button>
        ) : (
          <Button variant="secondary" onClick={startCamera}>
            activar cámara
          </Button>
        )}
      </div>

      {active ? (
        <div className="overflow-hidden rounded-xl bg-black">
          <video ref={videoRef} className="w-full" muted playsInline />
        </div>
      ) : null}
      <canvas ref={canvasRef} className="hidden" />

      {error ? <p className="text-secondary text-warning">{error}</p> : null}

      <div className="space-y-2">
        <p className="text-caption text-text-tertiary">o pegá el código de la entrada</p>
        <div className="flex gap-2">
          <input
            type="text"
            value={pasted}
            onChange={(e) => setPasted(e.target.value)}
            placeholder="barrio:ci:v1:..."
            aria-label="pegá el código"
            className="min-w-0 flex-1 rounded-xl border border-white/10 bg-bg-sheet px-4 py-3 text-text-primary placeholder:text-text-tertiary"
          />
          <Button variant="primary" className="shrink-0 whitespace-nowrap" onClick={handlePasteSubmit}>
            check-in
          </Button>
        </div>
      </div>
    </Card>
  );
}
