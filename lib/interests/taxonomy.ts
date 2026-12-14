// The fixed list of interests we can detect from a bio and recent posts, in
// Spanish (es-AR) and English. Rule-based on purpose: no paid model, no call
// out, same answer every time. Free-text from a post is never stored; a label
// can only be one of the entries below.
//
// Left out on purpose: politics, religion, health, sexuality, union
// membership, ethnicity. Inferring those from someone's posts is sensitive
// data (Ley 25.326) and has no use for suggesting plans. A test enforces it.
//
// `tag` links an entry to an onboarding interest (lib/onboarding/taxonomy.ts
// INTERESTS) so it feeds the same ranking signal as a chosen chip.
// `categories` link it to proponer venue categories.
import type { VenueCategory } from "@/lib/suggestions/types";

export type InterestKind = "activity" | "topic" | "place" | "plan";

export type InterestEntry = {
  /** What the member sees, lowercase es-AR. Also the stored label. */
  label: string;
  kind: InterestKind;
  /**
   * Words and phrases, es + en, lowercase and without accents. A trailing *
   * matches any ending ("emprend*" -> emprender, emprendedor). Matching is on
   * whole words, so "correr" never matches "correo".
   */
  keywords: readonly string[];
  /** An onboarding interest chip this entry counts as. */
  tag?: string;
  categories?: readonly VenueCategory[];
};

export const INTEREST_TAXONOMY: readonly InterestEntry[] = [
  // activities
  { label: "correr", kind: "activity", tag: "correr", keywords: ["correr", "corro", "corremos", "corriendo", "corrida*", "running", "runner*", "run club", "trail", "maraton*", "media maraton", "trote", "10k", "5k", "21k", "42k"] },
  { label: "caminar", kind: "activity", tag: "caminar", keywords: ["caminar", "caminata*", "caminamos", "trekking", "trek", "senderismo", "hiking", "hike"] },
  { label: "ciclismo", kind: "activity", keywords: ["ciclismo", "bici", "bicis", "bicicleta*", "cycling", "mtb", "pedalear", "pedaleada*"] },
  { label: "gimnasio", kind: "activity", keywords: ["gimnasio", "gym", "crossfit", "entrenamiento*", "entrenar", "entreno", "workout", "pesas"] },
  { label: "yoga y meditación", kind: "activity", keywords: ["yoga", "meditacion", "meditar", "mindfulness", "pilates"] },
  { label: "escalada", kind: "activity", keywords: ["escalada", "escalar", "climbing", "boulder", "bouldering", "rocodromo"] },
  { label: "deportes", kind: "activity", keywords: ["futbol", "padel", "tenis", "rugby", "basquet", "basket", "voley", "hockey", "soccer", "football"] },
  { label: "fotografía", kind: "activity", tag: "fotografía", keywords: ["fotografia", "fotografo", "fotografa", "fotos", "foto", "camara", "photography", "photo", "photos", "analogica"] },
  { label: "música en vivo", kind: "activity", tag: "música en vivo", keywords: ["musica en vivo", "recital*", "concierto*", "live music", "jazz", "jam session", "festival*", "dj set", "toque", "banda", "gig"] },
  { label: "cocinar", kind: "activity", keywords: ["cocinar", "cocino", "cocina", "receta*", "asado*", "cooking", "recipe*", "chef"] },
  { label: "juegos de mesa", kind: "activity", tag: "juegos de mesa", keywords: ["juegos de mesa", "juego de mesa", "board game*", "boardgame*", "catan", "ajedrez", "chess", "tabletop"] },
  { label: "videojuegos", kind: "activity", keywords: ["videojuego*", "gaming", "gamer*", "playstation", "xbox", "nintendo", "steam"] },
  { label: "libros", kind: "activity", tag: "libros", categories: ["libreria"], keywords: ["libro*", "lectura", "leer", "leyendo", "club de lectura", "novela*", "poesia", "book", "books", "reading", "bookclub"] },
  { label: "arte", kind: "activity", keywords: ["arte", "galeria*", "museo*", "exposicion*", "pintura", "pintar", "dibujo", "art", "gallery", "museum", "illustration", "ilustracion"] },
  { label: "cine", kind: "activity", keywords: ["cine", "pelicula*", "film", "films", "movie", "movies", "serie", "series"] },
  { label: "teatro y stand up", kind: "activity", categories: ["centro_cultural"], keywords: ["teatro", "obra de teatro", "stand up", "standup", "impro", "theater", "theatre"] },
  { label: "viajar", kind: "activity", keywords: ["viaje*", "viajar", "viajando", "mochilero*", "travel", "traveling", "travelling", "roadtrip"] },
  // topics
  { label: "emprender", kind: "topic", tag: "emprender", keywords: ["emprend*", "startup*", "founder*", "fundador*", "negocio*", "entrepreneur*", "build in public", "pyme*", "scaleup*"] },
  { label: "finanzas", kind: "topic", tag: "finanzas", keywords: ["finanza*", "inversion*", "invertir", "investing", "investment*", "cripto*", "crypto*", "bitcoin", "ethereum", "trading", "defi", "ahorro*"] },
  { label: "construir cosas", kind: "topic", tag: "construir cosas", keywords: ["hackathon*", "construir", "construyendo", "build night", "buildathon", "shipping", "shipped", "side project*", "maker*", "building", "open source", "prototipo*"] },
  { label: "inteligencia artificial", kind: "topic", keywords: ["ia", "ai", "inteligencia artificial", "llm", "llms", "agentes", "agents", "machine learning", "chatgpt", "claude code", "gpt", "modelos de lenguaje"] },
  { label: "programación", kind: "topic", keywords: ["programacion", "programar", "programador*", "coding", "code", "developer*", "software", "javascript", "typescript", "python", "backend", "frontend", "github"] },
  { label: "diseño", kind: "topic", keywords: ["diseno", "disenar", "disenador*", "design", "designer*", "ux", "ui", "figma", "branding"] },
  { label: "marketing", kind: "topic", keywords: ["marketing", "growth", "ventas", "sales", "copywriting", "seo"] },
  { label: "ciencia", kind: "topic", keywords: ["ciencia", "cientifico*", "science", "fisica", "quimica", "biologia", "astronomia", "nasa"] },
  { label: "filosofía y escritura", kind: "topic", keywords: ["filosofia", "filosofo*", "philosophy", "ensayo*", "essay*", "escribir", "escribo", "escritura", "writing", "newsletter"] },
  { label: "idiomas", kind: "topic", keywords: ["idiomas", "ingles", "english", "aprender idiomas", "language learning", "portugues"] },
  { label: "educación", kind: "topic", keywords: ["educacion", "docente*", "profesor*", "ensenar", "aprender", "aprendiendo", "teacher*", "learning", "universidad", "estudiando"] },
  { label: "comunidad", kind: "topic", keywords: ["comunidad*", "community", "communities", "voluntariado", "voluntario*", "voluntaria*", "impacto social"] },
  // places
  { label: "cafés", kind: "place", categories: ["cafe"], keywords: ["cafe", "cafes", "cafecito*", "cafeteria*", "coffee", "flat white", "espresso", "latte", "cortado"] },
  { label: "vinos y bodegas", kind: "place", categories: ["bodega", "vinoteca"], keywords: ["vino*", "bodega*", "malbec", "wine", "wines", "winery", "cata", "catas", "degustacion*", "enoturismo", "vinoteca*"] },
  { label: "bares y cervezas", kind: "place", categories: ["bar"], keywords: ["bar", "bares", "cerveza*", "cervecer*", "birra*", "craft beer", "beer", "tragos", "cocktail*", "coctel*"] },
  { label: "parques y aire libre", kind: "place", categories: ["parque", "plaza"], keywords: ["parque*", "plaza*", "aire libre", "outdoors", "picnic", "naturaleza", "montana*", "cerro*", "atardecer*", "sunset"] },
  { label: "restaurantes", kind: "place", categories: ["restaurante"], keywords: ["restaurante*", "restaurant", "restaurants", "parrilla*", "foodie*", "gastronomia", "gastronomico*", "comer", "brunch"] },
  { label: "coworking", kind: "place", categories: ["cowork"], keywords: ["cowork*", "co working", "oficina compartida"] },
  { label: "librerías", kind: "place", categories: ["libreria"], keywords: ["libreria*", "bookstore*", "bookshop*"] },
  // kinds of plans
  { label: "cenas con gente nueva", kind: "plan", tag: "cenas con gente nueva", keywords: ["cena*", "cenar", "dinner*", "conocer gente", "gente nueva", "nuevos amigos", "new people", "make friends"] },
  { label: "charlas y talleres", kind: "plan", keywords: ["charla*", "taller*", "workshop*", "conferencia*", "meetup*", "talk", "talks", "panel", "keynote"] },
  { label: "juntadas con amigos", kind: "plan", keywords: ["juntada*", "juntarnos", "juntarse", "nos juntamos", "reunion*", "birra con amigos", "amigos", "hang out", "hangout", "friends"] },
  { label: "escapadas de finde", kind: "plan", keywords: ["escapada*", "finde largo", "fin de semana largo", "road trip", "weekend trip", "getaway"] },
  { label: "podcasts", kind: "plan", keywords: ["podcast*", "episodio*", "episode*"] },
];

export const INTEREST_LABELS: readonly string[] = INTEREST_TAXONOMY.map((entry) => entry.label);

const BY_LABEL = new Map(INTEREST_TAXONOMY.map((entry) => [entry.label, entry]));

/** The taxonomy entry for a stored label, or null for a label we no longer know. */
export function interestEntry(label: string): InterestEntry | null {
  return BY_LABEL.get(label) ?? null;
}

export function isInterestKind(value: string): value is InterestKind {
  return value === "activity" || value === "topic" || value === "place" || value === "plan";
}
