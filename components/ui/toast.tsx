import type { ReactNode } from "react";

type ToastTone = "success" | "error";

const TONES: Record<ToastTone, string> = {
  success: "border-success/30 bg-[#12261b] text-success",
  error: "border-warning-line bg-[#2a1d12] text-warning",
};

type ToastProps = {
  message: ReactNode;
  tone?: ToastTone;
};

/**
 * A light message that floats over the top of the screen for about five
 * seconds and fades away (replaces the green box that pushed the page down).
 * It is a server component: pages already know their message from the URL
 * (?saved=, ?ok=, ?error=), so there is no state to keep. It ignores taps
 * (pointer-events-none) so it never covers the back button, and it is still
 * in the DOM with role status / alert so screen readers announce it.
 */
export function Toast({ message, tone = "success" }: ToastProps) {
  return (
    <div className="pointer-events-none fixed inset-x-0 top-[max(12px,env(safe-area-inset-top))] z-50 mx-auto w-[calc(100%-32px)] max-w-[448px]">
      <p
        role={tone === "error" ? "alert" : "status"}
        data-slot="toast"
        className={`toast-life flex items-start gap-2.5 rounded-2xl border px-4 py-3 text-[15px] leading-snug font-medium shadow-lg backdrop-blur ${TONES[tone]}`}
      >
        <svg aria-hidden="true" viewBox="0 0 24 24" className="mt-0.5 h-[18px] w-[18px] shrink-0" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          {tone === "error" ? <path d="M12 8v5M12 17h.01M10.3 3.9 2.4 17.5A2 2 0 0 0 4.1 20.5h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z" /> : <path d="m5 12.5 4.5 4.5L19 7.5" />}
        </svg>
        <span className="min-w-0 break-words">{message}</span>
      </p>
    </div>
  );
}
