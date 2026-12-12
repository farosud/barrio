import type { ReactNode } from "react";
import { Card } from "@/components/ui/card";

type AuthShellProps = {
  title: string;
  subtitle?: string;
  children: ReactNode;
};

export function AuthShell({ title, subtitle, children }: AuthShellProps) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center px-5 py-10">
      <div className="w-full max-w-sm space-y-6">
        <header className="space-y-1 text-center">
          <p className="font-mono text-xs tracking-widest text-text-muted uppercase">barrio</p>
          <h1 className="text-2xl font-semibold tracking-tight lowercase">{title}</h1>
          {subtitle ? <p className="text-text-muted">{subtitle}</p> : null}
        </header>
        <Card className="space-y-4">{children}</Card>
      </div>
    </div>
  );
}

export function AuthError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p role="alert" className="rounded-xl bg-warning-surface px-3 py-2 text-sm text-warning">
      {message}
    </p>
  );
}

export function AuthNotice({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p role="status" className="rounded-xl bg-success-surface px-3 py-2 text-sm text-success">
      {message}
    </p>
  );
}
