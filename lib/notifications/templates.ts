// Email copy for every notification type, in Argentine Spanish with
// voseo (AGENTS.md). Pure - takes already-resolved data, never fetches
// anything itself. lib/notifications/job.ts assembles the inputs and
// calls these before handing the result to the mailer.
import type { NotificationType } from "./types";

const TIME_ZONE = "America/Argentina/Mendoza";

function formatEventTime(startAtIso: string): string {
  return new Intl.DateTimeFormat("es-AR", {
    timeZone: TIME_ZONE,
    weekday: "long",
    day: "numeric",
    month: "long",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(new Date(startAtIso));
}

export type EmailContentInput = {
  type: NotificationType;
  eventTitle: string;
  startAt: string;
  unsubscribeUrl: string;
};

export type EmailContent = { subject: string; text: string; html: string };

const BODY_BY_TYPE: Record<NotificationType, (eventTitle: string, when: string) => { subject: string; line: string }> = {
  reminder_24h: (title, when) => ({ subject: `mañana: ${title}`, line: `tu plan "${title}" es ${when} - falta un día.` }),
  reminder_2h: (title, when) => ({ subject: `en 2 horas: ${title}`, line: `tu plan "${title}" empieza en 2 horas, ${when}.` }),
  rsvp_confirmation: (title, when) => ({ subject: `confirmamos tu lugar en ${title}`, line: `confirmamos tu lugar en "${title}", ${when}.` }),
  event_changed: (title, when) => ({ subject: `${title} cambió de horario o lugar`, line: `"${title}" cambió - el nuevo horario es ${when}. revisá los detalles en barrio.` }),
  event_cancelled: (title) => ({ subject: `${title} se canceló`, line: `"${title}" se canceló.` }),
  feedback_request: (title) => ({ subject: `¿cómo estuvo ${title}?`, line: `¿cómo estuvo "${title}"? contanos en barrio.` }),
};

export function buildEmailContent(input: EmailContentInput): EmailContent {
  const when = formatEventTime(input.startAt);
  const { subject, line } = BODY_BY_TYPE[input.type](input.eventTitle, when);
  const text = `${line}\n\ndarse de baja de este tipo de aviso: ${input.unsubscribeUrl}`;
  const html = `<p>${line}</p><p><a href="${input.unsubscribeUrl}">darse de baja de este tipo de aviso</a></p>`;
  return { subject, text, html };
}
