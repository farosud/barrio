// Invented profiles for dev, tests and demos. Nobody here is a real person:
// handles start with faro_test_, and every bio and post was written for this
// file. An unknown handle is "not_found", so a real handle never returns data.
import type { SocialNetwork } from "@/lib/onboarding/social-handles";
import type { SocialPost, SocialProfile, SocialProfileResult, SocialProfileSource } from "./source";

type Seed = { bio: string | null; posts: readonly (string | { text: string; repost: true })[] };

const SEEDS: Record<string, Seed> = {
  faro_test_run: {
    bio: "corro por los cerros de Mendoza. fotos de atardeceres y café de especialidad ☕",
    posts: [
      "Hoy salimos a correr 12k por el parque, qué día!",
      "Domingo de trekking en Potrerillos. Necesito más gente para caminar los fines de semana",
      "Armando un run club para los jueves a la tarde #running",
      "Nuevo flat white en el café de la esquina, re recomendable",
      "Otra foto del atardecer con la cámara nueva #fotografía",
      { text: "RT @faro_test_other: la maratón de Mendoza abre inscripciones", repost: true },
      "Entrenando para la media maratón, sumen kilómetros",
      "Alguien para una salida de trail el sábado?",
      "Cena con amigos nuevos anoche, vale la pena animarse a conocer gente",
      "Semana tranquila, mucho mate y mucho correr",
    ],
  },
  faro_test_dev: {
    bio: "founder building AI agents. ex-fintech. board games + bitcoin on weekends.",
    posts: [
      "Shipping a new startup feature every week. Build in public.",
      "Hackathon this weekend at the coworking, who's in?",
      "Thinking about how agents will change how founders run their company",
      "Board game night was great. Catan again.",
      "Bitcoin and crypto are back in the conversation, investing in the long term",
      "Reading a great book on pricing, highly recommend.",
      "We're hiring our first engineer. Remote friendly, startup pace.",
      "Why most founders should talk to more customers",
      "Anyone in Mendoza want to grab coffee and talk startups?",
      "Weekend project: a small tool to build habits with an LLM",
    ],
  },
  faro_test_cafe: {
    bio: "libros, café y vinos. a veces escribo.",
    posts: [
      "Terminé de leer una novela increíble, lectura de domingo en la plaza",
      "Nuevo bodega que descubrí en Luján, el malbec está de otro mundo #vino",
      "Charla de libros en la librería del centro, me anoto",
      "Cafecito con vista al parque",
      "Recital de música en vivo anoche, jazz hermoso",
      "Club de lectura mensual, ya somos 12",
      "Domingo de cata de vinos con amigos",
      "Un libro de poesía para el finde",
      "Tarde de juegos de mesa en el café",
      "Hoy toca asado en casa con todos",
    ],
  },
  faro_test_quiet: {
    bio: null,
    posts: ["buen día", "jaja sí", "gracias!", { text: "RT @faro_test_other: buen día", repost: true }],
  },
  faro_test_empty: { bio: null, posts: [] },
};

function toPosts(seed: Seed, handle: string): SocialPost[] {
  return seed.posts.map((entry, index) => {
    const post = typeof entry === "string" ? { text: entry, repost: false } : entry;
    return { id: `${handle}-${index + 1}`, text: post.text, createdAt: null, isRepost: post.repost };
  });
}

/** The handles a fixture knows, for tests and the dev notes. */
export const FIXTURE_HANDLES: readonly string[] = Object.keys(SEEDS);

export const fixtureSocialSource: SocialProfileSource = {
  id: "fixture",
  supports: (network: SocialNetwork) => network === "x",
  async fetchProfile(network, handle): Promise<SocialProfileResult> {
    if (network !== "x") return { status: "unavailable", reason: "not_configured" };
    const key = handle.replace(/^@/, "").toLowerCase();
    const seed = SEEDS[key];
    if (!seed) return { status: "not_found" };
    if (seed.bio === null && seed.posts.length === 0) return { status: "not_found" };
    const profile: SocialProfile = { network, handle: key, bio: seed.bio, posts: toPosts(seed, key) };
    return { status: "ok", profile };
  },
};
