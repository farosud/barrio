// Email is optional, off by default, and - if ever turned on
// (EMAIL_TO_LOCAL_MAILPIT=true) - may only ever reach the local Mailpit
// catcher that ships with the Supabase CLI stack. This module is the one
// hard guard: no outgoing send anywhere else in the codebase may construct
// an SMTP transport without going through assertLoopbackSmtpHost first.
// See AGENTS.md ("never contact or invite anyone... never send email to
// real people from development") and docs/reminders.md.
import nodemailer, { type Transporter } from "nodemailer";

const LOOPBACK_HOST_PATTERN = /^(127\.\d{1,3}\.\d{1,3}\.\d{1,3}|localhost|::1)$/i;

/** Throws for anything that isn't 127.x.x.x, localhost or ::1 - the only hosts the local Mailpit catcher can ever be. */
export function assertLoopbackSmtpHost(host: string): void {
  if (!LOOPBACK_HOST_PATTERN.test(host)) {
    throw new Error(
      `refusing to send email to non-loopback SMTP host "${host}" - local development only, see AGENTS.md ("no email provider account, no outgoing send")`,
    );
  }
}

export type SmtpTarget = { host: string; port: number };

/** The host/port read from env, defaulting to the port Mailpit's SMTP intake is exposed on locally - see supabase/config.jsonc's local_smtp.smtp_port and docs/reminders.md. */
export function getMailpitSmtpTarget(env: Partial<NodeJS.ProcessEnv> = process.env): SmtpTarget {
  return {
    host: env.MAILPIT_SMTP_HOST || "127.0.0.1",
    port: Number(env.MAILPIT_SMTP_PORT || 54325),
  };
}

/** True only when EMAIL_TO_LOCAL_MAILPIT is exactly "true" - every other value (unset, "false", typos) keeps email off, matching the ticket's "OFF by default" requirement. */
export function isEmailToMailpitEnabled(env: Partial<NodeJS.ProcessEnv> = process.env): boolean {
  return env.EMAIL_TO_LOCAL_MAILPIT === "true";
}

/** Asserts the loopback guard, then builds a nodemailer transport to the local Mailpit catcher. Mailpit accepts any auth (or none); no credentials are configured or needed. */
export function createLocalMailTransport(target: SmtpTarget = getMailpitSmtpTarget()): Transporter {
  assertLoopbackSmtpHost(target.host);
  return nodemailer.createTransport({ host: target.host, port: target.port, secure: false, ignoreTLS: true });
}

export type SendLocalEmailInput = {
  to: string;
  from?: string;
  subject: string;
  text: string;
  html?: string;
};

/** Sends through the loopback-guarded transport. The caller (lib/notifications/job.ts) is responsible for checking isEmailToMailpitEnabled() and the per-type preference first - this function always sends when called. */
export async function sendLocalEmail(transport: Transporter, input: SendLocalEmailInput): Promise<void> {
  await transport.sendMail({
    from: input.from ?? "barrio <no-reply@barrio.local>",
    to: input.to,
    subject: input.subject,
    text: input.text,
    html: input.html,
  });
}
