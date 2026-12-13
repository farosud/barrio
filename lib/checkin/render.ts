// Ticket 020: renders "mi entrada"'s QR server-side to an inline SVG
// string - pure JS ('qrcode' package), no canvas, no network call, no
// third-party QR image service.
import QRCode from "qrcode";

export async function renderCheckinQrSvg(payload: string): Promise<string> {
  return QRCode.toString(payload, { type: "svg", margin: 1, color: { dark: "#000000", light: "#ffffff" } });
}
