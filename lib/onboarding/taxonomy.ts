// es-AR copy for onboarding chips and profile taxonomy, ported from Emi's
// clickable demo (barrio-demo-src/app.tsx) so the real app matches its
// flow and wording exactly (AGENTS.md: UI copy is Argentine Spanish, voseo).

export const INTERESTS: readonly string[] = [
  "correr",
  "cenas con gente nueva",
  "emprender",
  "caminar",
  "juegos de mesa",
  "fotografía",
  "música en vivo",
  "finanzas",
  "construir cosas",
  "libros",
];

export const CITIES: readonly string[] = [
  "Mendoza capital",
  "Godoy Cruz",
  "Guaymallén",
  "Luján de Cuyo",
  "Maipú",
  "Las Heras",
];

export const AVAILABILITY_SLOTS: readonly string[] = [
  "noches entre semana",
  "mediodías",
  "sábados de día",
  "sábados a la noche",
  "domingos a la mañana",
  "domingos a la tarde",
];

// P0G-11 (spec 3.2, screens 2, 4 and 5): "¿en qué andás hoy?", "¿qué querés
// empujar este año?" and "¿cómo te gustan los planes?" - es-AR chip copy,
// invented for this ticket (none of this text exists in Emi's demo).
export const LIFE_STATUS_OPTIONS: readonly string[] = [
  "estudiando",
  "en relación de dependencia",
  "freelance",
  "armando algo propio",
  "buscando laburo",
  "otro",
];

export const GOAL_TAGS: readonly string[] = [
  "mi carrera",
  "mi propio proyecto",
  "mi salud",
  "mis amistades",
  "aprender algo nuevo",
  "disfrutar más",
];

export const PLAN_GROUP_SIZE_OPTIONS: readonly string[] = ["chico", "mediano", "grande"];

export const PLAN_ENERGY_OPTIONS: readonly string[] = ["tranqui", "movido"];
