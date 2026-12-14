import { Toast } from "./toast";

// Same styling as components/auth/auth-shell.tsx's AuthError/AuthNotice,
// kept as its own small component so onboarding and profile pages don't
// have to import from the auth feature to show an inline message.

export const ERROR_MESSAGE_CLASS = "rounded-2xl border border-warning-line bg-warning-surface px-4 py-3 text-secondary text-warning";
export const NOTICE_MESSAGE_CLASS = "rounded-2xl bg-success-surface px-4 py-3 text-secondary text-success";

export function FormError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p role="alert" className={ERROR_MESSAGE_CLASS}>
      {message}
    </p>
  );
}

/** A success message from the URL (?saved=, ?ok=): shown as a toast that fades after a few seconds. */
export function FormNotice({ message }: { message: string | null }) {
  if (!message) return null;
  return <Toast message={message} tone="success" />;
}

/** The same for a page-level failure that is not about one field (field errors stay inline in FormError). */
export function FormToastError({ message }: { message: string | null }) {
  if (!message) return null;
  return <Toast message={message} tone="error" />;
}
