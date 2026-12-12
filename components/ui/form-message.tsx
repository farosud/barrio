// Same styling as components/auth/auth-shell.tsx's AuthError/AuthNotice,
// kept as its own small component so onboarding and profile pages don't
// have to import from the auth feature to show an inline message.

export function FormError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p role="alert" className="rounded-xl bg-warning-surface px-3 py-2 text-sm text-warning">
      {message}
    </p>
  );
}

export function FormNotice({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p role="status" className="rounded-xl bg-success-surface px-3 py-2 text-sm text-success">
      {message}
    </p>
  );
}
