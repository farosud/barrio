/** What the join page says to someone who cannot join because the community suspended or removed them. */
export type BlockedKind = "suspended" | "removed";

export function blockedMessage(kind: BlockedKind, communityName: string, untilLabel?: string): string {
  if (kind === "suspended") {
    return (
      "tu acceso a " + communityName + " está suspendido" + (untilLabel ? " hasta el " + untilLabel : " por un tiempo") +
      ". mientras tanto no podés ver los planes ni sumarte de nuevo."
    );
  }
  return "ya no formás parte de " + communityName + ". si creés que fue un error, hablá con los organizadores: un admin puede volver a habilitarte.";
}
