import Link from "next/link";
import type { ReactNode } from "react";
import { BackButton } from "@/components/ui/back-button";
import { ERROR_MESSAGE_CLASS, NOTICE_MESSAGE_CLASS } from "@/components/ui/form-message";

type AuthShellProps = {
  title: string;
  subtitle?: string;
  /** Where the back arrow goes. Omit on screens that are a dead-end by design. */
  backHref?: string;
  children: ReactNode;
};

/**
 * Sign-in, sign-up, password reset, verify and the small "something is
 * missing" screens: a left-aligned display title straight on the page (no
 * card), with a faint warm glow from the welcome scene so it feels like the
 * same product.
 */
export function AuthShell({ title, subtitle, backHref, children }: AuthShellProps) {
  return (
    <div className="relative flex flex-1 flex-col overflow-hidden px-[22px] pt-[max(12px,env(safe-area-inset-top))] pb-[max(24px,env(safe-area-inset-bottom))]">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-72 bg-[radial-gradient(120%_90%_at_20%_0%,rgba(122,46,140,0.42)_0%,rgba(255,138,61,0.10)_45%,transparent_75%)]"
      />
      <div className="relative flex flex-1 flex-col">
        {backHref ? (
          <div className="pb-4">
            <BackButton href={backHref} />
          </div>
        ) : (
          <div className="h-11" />
        )}
        <header className="space-y-3 pb-8 pt-2">
          <h1 className="text-display lowercase">{title}</h1>
          {subtitle ? <p className="text-body text-text-secondary">{subtitle}</p> : null}
        </header>
        <div className="space-y-5">{children}</div>
      </div>
    </div>
  );
}

/** A quiet text link row with a 44px tap target ("¿ya tenés cuenta? iniciá sesión"). */
export function AuthLinkRow({ children }: { children: ReactNode }) {
  return <p className="flex min-h-11 flex-wrap items-center justify-center gap-x-1.5 text-center text-secondary text-text-secondary">{children}</p>;
}

export function AuthLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="inline-flex min-h-11 items-center font-semibold text-text-primary underline-offset-4 hover:underline">
      {children}
    </Link>
  );
}

export function AuthError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p role="alert" className={ERROR_MESSAGE_CLASS}>
      {message}
    </p>
  );
}

export function AuthNotice({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p role="status" className={NOTICE_MESSAGE_CLASS}>
      {message}
    </p>
  );
}
