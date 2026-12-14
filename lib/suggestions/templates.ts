// Plan ideas the deck deals, one card per (idea, matching venue). Built on
// ticket 012's curated IDEA_TEMPLATES (same copy, same "no model" rule) plus
// the venue categories each idea fits and its topic chips.
import { IDEA_TEMPLATES } from "@/lib/scout/idea-templates";
import type { SuggestionTemplate, VenueCategory } from "./types";

const VENUE_FIT: Record<string, { venueCategories: VenueCategory[]; topics: string[] }> = {
  "trote-sabado": { venueCategories: ["parque"], topics: ["correr", "desayuno", "todos los ritmos"] },
  "mesa-desconocidos": { venueCategories: ["restaurante"], topics: ["gente nueva", "cena"] },
  "cena-fundadores": { venueCategories: ["restaurante"], topics: ["emprender", "proyectos"] },
  "caminata-atardecer": { venueCategories: ["parque"], topics: ["caminar", "mate", "atardecer"] },
  "tarde-juegos": { venueCategories: ["bar", "cafe"], topics: ["juegos de mesa"] },
  "salida-fotos": { venueCategories: ["parque", "centro_cultural"], topics: ["fotografía", "luz de tarde"] },
  "charla-finanzas": { venueCategories: ["cowork"], topics: ["finanzas", "freelance"] },
  "noche-proyectos": { venueCategories: ["cowork"], topics: ["construir cosas", "proyectos"] },
  "hora-lectura": { venueCategories: ["cafe", "libreria"], topics: ["libros", "lectura"] },
  "recital-chico": { venueCategories: ["bar", "centro_cultural"], topics: ["música en vivo"] },
  "llamada-grupal": { venueCategories: [], topics: ["online", "grupo chico"] },
  "podcast-en-vivo": { venueCategories: [], topics: ["online", "podcast"] },
};

const FROM_IDEAS: SuggestionTemplate[] = IDEA_TEMPLATES.map((idea) => {
  const fit = VENUE_FIT[idea.id] ?? { venueCategories: [], topics: [idea.tag] };
  return {
    id: idea.id,
    tag: idea.tag,
    title: idea.title,
    line: idea.line,
    type: idea.type,
    locationType: idea.locationType,
    weekday: idea.weekday,
    time: idea.time,
    capacity: idea.capacity,
    venueCategories: fit.venueCategories,
    placeHint: idea.placeHint,
    topics: fit.topics,
  };
});

/** Venue-first ideas the old accordion didn't have. Tags outside INTERESTS never claim an interest match. */
const VENUE_IDEAS: SuggestionTemplate[] = [
  {
    id: "cata-chica-malbec",
    tag: "vino",
    title: "cata chica de malbec entre gente que no se conoce",
    line: "tres vinos, una picada y una ronda para contar de dónde viene cada uno.",
    type: "dinner",
    locationType: "in_person",
    weekday: 5,
    time: "19:30",
    capacity: 8,
    venueCategories: ["vinoteca"],
    placeHint: "vinoteca, a definir",
    topics: ["vino", "gente nueva"],
  },
  {
    id: "cafe-de-a-dos-mesas",
    tag: "emprender",
    title: "café de mañana para contar qué estás armando",
    line: "una hora, un café y cada uno cuenta en qué anda. sin pitch.",
    type: "casual_meetup",
    locationType: "in_person",
    weekday: 2,
    time: "09:00",
    capacity: 8,
    venueCategories: ["cafe"],
    placeHint: "café, a definir",
    topics: ["emprender", "café"],
  },
  {
    id: "salida-bodega",
    tag: "salidas",
    title: "salida de día a una bodega con almuerzo largo",
    line: "vamos juntos, recorremos y almorzamos sin apuro.",
    type: "trip",
    locationType: "in_person",
    weekday: 6,
    time: "11:00",
    capacity: 12,
    venueCategories: [],
    placeHint: "bodega, a coordinar",
    topics: ["vino", "salida de día"],
  },
  {
    id: "cena-en-casa",
    tag: "cenas con gente nueva",
    title: "cena en casa, cada uno trae algo",
    line: "una mesa larga en una casa y cada persona suma un plato.",
    type: "home",
    locationType: "in_person",
    weekday: 5,
    time: "21:00",
    capacity: 8,
    venueCategories: [],
    placeHint: "una casa, a definir",
    topics: ["cena", "gente nueva"],
  },
];

export const SUGGESTION_TEMPLATES: readonly SuggestionTemplate[] = [...FROM_IDEAS, ...VENUE_IDEAS];
