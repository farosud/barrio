// Copy for the one-line "why this plan" reasons (feed cards, picks, digest, plan detail
// and the "por qué te lo mostramos" page). Interests are free chips like "cenas con gente
// nueva", so "porque te gusta {interest}" was wrong for every plural or non-verb interest.
// Each known interest carries its own verb phrase and noun phrase; an unknown interest
// (anything an agent paste adds) falls back to a phrase that is right for any noun.
import type { EventType } from "@/lib/policy";

type InterestCopy = {
  /** After "porque": "te gusta correr", "te gustan las cenas con gente nueva". */
  like: string;
  /** After "por": "correr", "las cenas con gente nueva". */
  topic: string;
  /** Lower-case, accent-free fragments that show up in a plan title about this interest. */
  keywords: readonly string[];
};

const INTEREST_COPY: Record<string, InterestCopy> = {
  correr: { like: "te gusta correr", topic: "correr", keywords: ["correr", "running", "run club", "corrida", "trote", "maraton"] },
  "cenas con gente nueva": { like: "te gustan las cenas con gente nueva", topic: "las cenas con gente nueva", keywords: ["cena", "cenas", "dinner"] },
  emprender: { like: "te gusta emprender", topic: "emprender", keywords: ["emprend", "startup", "founder", "fundador", "negocio"] },
  caminar: { like: "te gusta caminar", topic: "caminar", keywords: ["camina", "trekking", "senderis", "hike"] },
  "juegos de mesa": { like: "te gustan los juegos de mesa", topic: "los juegos de mesa", keywords: ["juegos de mesa", "board game", "boardgame"] },
  fotografía: { like: "te interesa la fotografía", topic: "la fotografía", keywords: ["fotograf", "photo", "fotos"] },
  "música en vivo": { like: "te gusta la música en vivo", topic: "la música en vivo", keywords: ["musica en vivo", "recital", "concierto", "live music", "jam"] },
  finanzas: { like: "te interesan las finanzas", topic: "las finanzas", keywords: ["finanza", "inversi", "cripto", "bitcoin"] },
  "construir cosas": { like: "te gusta construir cosas", topic: "construir cosas", keywords: ["hackathon", "construir", "build night", "buildathon"] },
  libros: { like: "te gustan los libros", topic: "los libros", keywords: ["libro", "lectura", "book"] },
};

const TYPE_PHRASE: Record<EventType, string> = {
  casual_meetup: "es una juntada",
  dinner: "es una cena",
  workshop: "es un taller",
  home: "es un plan en una casa",
  trip: "es una salida",
  paid: "es un plan con pago",
  group_call: "es una llamada grupal",
  podcast_live: "es un podcast en vivo",
};

/** How the plan matched the interest: named in its title or tags, or only inferred from its type. */
export type InterestMatchVia = "title" | "tag" | "type";

function copyFor(interest: string): InterestCopy {
  return INTEREST_COPY[interest] ?? { like: `te interesa ${interest}`, topic: interest, keywords: [] };
}

/** "te gustan las cenas con gente nueva" - the verb phrase that goes after "porque". */
export function interestLike(interest: string): string {
  return copyFor(interest).like;
}

function normalize(text: string): string {
  return text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

/** Whether a plan title talks about this interest ("run club del sábado" -> correr). */
export function titleMentionsInterest(title: string, interest: string): boolean {
  const haystack = normalize(title);
  return copyFor(interest).keywords.some((keyword) => haystack.includes(keyword));
}

/** A small stable number from a string, so the same plan always gets the same wording. */
export function stableVariant(seed: string, variants: number): number {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) % variants;
}

/** The reason line for a matched interest. Wording varies per plan but is stable for that plan. */
export function interestReason(interest: string, via: InterestMatchVia, eventType: EventType, eventId: string): string {
  const { like, topic } = copyFor(interest);
  if (via === "type") return `${TYPE_PHRASE[eventType]}, y ${like}`;
  switch (stableVariant(eventId, 3)) {
    case 0:
      return `porque ${like}`;
    case 1:
      return `lo pusiste entre tus intereses: ${topic}`;
    default:
      return `va con tu gusto por ${topic}`;
  }
}

/** "ya confirmó 1 persona" / "ya confirmaron 3 personas". */
export function goingReason(goingCount: number): string {
  return goingCount === 1 ? "ya confirmó 1 persona en la comunidad" : `ya confirmaron ${goingCount} personas en la comunidad`;
}

export const NEW_PLAN_REASON = "es un plan nuevo en la comunidad esta semana";
