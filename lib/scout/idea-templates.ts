// Ticket 012: "planes recomendados para vos" - a curated list of plan
// ideas written by us, in es-AR (brief.md/ticket 012: "v0 has no model").
// One idea per taxonomy interest (lib/onboarding/taxonomy.ts's INTERESTS)
// plus two online ideas, so a member with a handful of interests from
// onboarding almost always has 4-6 true matches (ticket 012 acceptance).
import type { EventType, LocationType } from "@/lib/policy";

export type IdeaTemplate = {
  id: string;
  /** An onboarding interest (lib/onboarding/taxonomy.ts) this idea matches, or "online" for the two online ideas. */
  tag: string;
  title: string;
  /** One-line description shown under the title. */
  line: string;
  type: EventType;
  locationType: LocationType;
  /** 0 (Sunday) - 6 (Saturday), JS Date convention - used to prefill the next occurrence. */
  weekday: number;
  /** "HH:MM", 24h. */
  time: string;
  capacity: number;
  placeHint: string;
  /** "scout: ..." flavor line shown on the card (ticket 012 scope). */
  scoutNote: string;
  /** Small warm editorial illustration, served locally (public/ideas/*.svg). */
  img: string;
};

export const IDEA_TEMPLATES: readonly IdeaTemplate[] = [
  {
    id: "trote-sabado",
    tag: "correr",
    title: "trote suave de sábado con desayuno después",
    line: "un trote corto sin apuro y después facturas entre todos. entran todos los ritmos.",
    type: "casual_meetup",
    locationType: "in_person",
    weekday: 6,
    time: "08:30",
    capacity: 15,
    placeHint: "parque, a coordinar",
    scoutNote: "gente que corrió o salió a caminar en faro últimamente",
    img: "/ideas/correr.svg",
  },
  {
    id: "mesa-desconocidos",
    tag: "cenas con gente nueva",
    title: "mesa de 6 para gente que no se conoce",
    line: "seis personas, una pregunta para romper el hielo al principio y ya está.",
    type: "dinner",
    locationType: "in_person",
    weekday: 3,
    time: "21:00",
    capacity: 6,
    placeHint: "restaurante chico, a definir",
    scoutNote: "gente de faro que suele ir a cenas con gente nueva",
    img: "/ideas/cena.svg",
  },
  {
    id: "cena-fundadores",
    tag: "emprender",
    title: "cena chica para contar en qué andás armando",
    line: "sin pitch ni slides, solo contar cómo viene lo que estás armando.",
    type: "dinner",
    locationType: "in_person",
    weekday: 4,
    time: "21:00",
    capacity: 8,
    placeHint: "restaurante o casa, a definir",
    scoutNote: "gente que contó que está emprendiendo algo",
    img: "/ideas/emprender.svg",
  },
  {
    id: "caminata-atardecer",
    tag: "caminar",
    title: "caminata al atardecer con una parada para el mate",
    line: "una hora caminando, una parada para mirar la ciudad y volver.",
    type: "casual_meetup",
    locationType: "in_person",
    weekday: 6,
    time: "18:30",
    capacity: 20,
    placeHint: "cerro o parque, a coordinar",
    scoutNote: "gente que se anota a salidas al aire libre",
    img: "/ideas/caminar.svg",
  },
  {
    id: "tarde-juegos",
    tag: "juegos de mesa",
    title: "tarde de juegos nuevos, cada uno trae uno",
    line: "cada persona trae un juego que todavía no jugó nadie más del grupo.",
    type: "casual_meetup",
    locationType: "in_person",
    weekday: 6,
    time: "16:00",
    capacity: 10,
    placeHint: "bar o casa con mesa grande",
    scoutNote: "gente de las noches de juegos de faro",
    img: "/ideas/juegos.svg",
  },
  {
    id: "salida-fotos",
    tag: "fotografía",
    title: "salida corta para sacar fotos con luz de tarde",
    line: "una vuelta de una hora y después miramos juntos lo que salió.",
    type: "casual_meetup",
    locationType: "in_person",
    weekday: 0,
    time: "17:30",
    capacity: 12,
    placeHint: "punto a definir según el grupo",
    scoutNote: "gente que pidió planes de fotografía",
    img: "/ideas/fotografia.svg",
  },
  {
    id: "charla-finanzas",
    tag: "finanzas",
    title: "charla chica de finanzas para freelancers",
    line: "números reales: cómo cobra y cómo ahorra cada uno.",
    type: "workshop",
    locationType: "in_person",
    weekday: 2,
    time: "19:00",
    capacity: 12,
    placeHint: "cowork o casa",
    scoutNote: "gente que fue a talleres de finanzas en faro",
    img: "/ideas/finanzas.svg",
  },
  {
    id: "noche-proyectos",
    tag: "construir cosas",
    title: "noche de proyectos a medio terminar",
    line: "cada uno trae algo sin terminar y pide una mano para seguir.",
    type: "workshop",
    locationType: "in_person",
    weekday: 5,
    time: "19:30",
    capacity: 20,
    placeHint: "espacio con mesas, a definir",
    scoutNote: "makers y founders con proyectos activos",
    img: "/ideas/construir.svg",
  },
  {
    id: "hora-lectura",
    tag: "libros",
    title: "una hora de lectura en silencio y después charla",
    line: "leemos en silencio un rato y cerramos con diez minutos de charla.",
    type: "casual_meetup",
    locationType: "in_person",
    weekday: 5,
    time: "19:00",
    capacity: 14,
    placeHint: "café o biblioteca",
    scoutNote: "lectores que fueron a planes tranquilos",
    img: "/ideas/libros.svg",
  },
  {
    id: "recital-chico",
    tag: "música en vivo",
    title: "ida grupal a un recital chico",
    line: "entradas juntas, una previa corta y volvemos todos en grupo.",
    type: "casual_meetup",
    locationType: "in_person",
    weekday: 6,
    time: "21:30",
    capacity: 10,
    placeHint: "bar con shows, a definir",
    scoutNote: "gente que va a música en vivo",
    img: "/ideas/musica.svg",
  },
  {
    id: "llamada-grupal",
    tag: "online",
    title: "llamada grupal corta para destrabar lo que estás armando",
    line: "45 minutos, cada uno cuenta en qué está trabado y se lleva una idea.",
    type: "group_call",
    locationType: "online",
    weekday: 3,
    time: "20:00",
    capacity: 6,
    placeHint: "online",
    scoutNote: "gente que prefiere grupos chicos y online",
    img: "/ideas/llamada.svg",
  },
  {
    id: "podcast-en-vivo",
    tag: "online",
    title: "podcast en vivo con lo que aprendimos este mes",
    line: "dos personas conversan y el resto escucha o pide la palabra.",
    type: "podcast_live",
    locationType: "online",
    weekday: 5,
    time: "19:00",
    capacity: 100,
    placeHint: "online",
    scoutNote: "gente que escucha podcasts y espacios en vivo",
    img: "/ideas/podcast.svg",
  },
] as const;
