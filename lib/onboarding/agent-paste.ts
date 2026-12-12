// Ticket 004: the optional agent-paste step. ARCHETYPES and AGENT_PROMPT
// are the exact text from the ticket (es-AR); parseAgentPaste() reads the
// fixed-format JSON answer into a preview, and stripPersonalData() removes
// emails, phones, URLs, DNI/CUIT numbers and street addresses before
// anything is saved. The raw paste itself is never stored - only the
// parsed preview and the stripped summary are.

export type ArchetypeId =
  | "conector"
  | "anfitrion"
  | "explorador"
  | "constructor"
  | "pensador"
  | "aventurero"
  | "tranqui";

export const ARCHETYPES: readonly { id: ArchetypeId; label: string; desc: string }[] = [
  { id: "conector", label: "Conector", desc: "presenta gente, arma puentes y se acuerda de quién con quién." },
  { id: "anfitrion", label: "Anfitrión", desc: "le gusta recibir, cuidar el clima y que nadie quede afuera." },
  { id: "explorador", label: "Explorador", desc: "prueba planes, lugares y personas nuevas sin pensarlo mucho." },
  { id: "constructor", label: "Constructor", desc: "le mueve hacer cosas: productos, proyectos, aprender haciendo." },
  { id: "pensador", label: "Pensador", desc: "busca conversaciones profundas y temas que dan para horas." },
  { id: "aventurero", label: "Aventurero", desc: "quiere movimiento, aire libre y planes con un poco de adrenalina." },
  { id: "tranqui", label: "Tranqui", desc: "prefiere planes calmos, grupos chicos y sin apuro." },
];

/** Exact text from docs/tickets/004-onboarding-profile.md, with a copy button in the app. */
export const AGENT_PROMPT = [
  "Quiero armar mi perfil social en Barrio, una app de planes con comunidades. Con lo que sabés de mí por nuestras charlas, armame un perfil de personalidad y vida social.",
  "",
  "PRIVACIDAD (obligatorio): NO compartas datos privados. Nada de dirección, teléfono, email, ubicación exacta ni barrio puntual, detalles de mi trabajo o empleador, salud, finanzas, nombres de familiares o parejas, ni cualquier cosa sensible. Hablá en general (por ejemplo \"vivo en Mendoza\", nunca una dirección). Si algo que sabés es privado, dejalo afuera.",
  "",
  "Respondé estas preguntas:",
  "1. ¿Soy más introvertido o extrovertido? Escala del 1 (muy introvertido) al 5 (muy extrovertido).",
  "2. ¿Prefiero grupos grandes, grupos chicos o encuentros 1:1?",
  "3. ¿Cómo me gusta conocer gente nueva?",
  "4. ¿Cuándo tengo más energía para socializar? (mañana, tarde, noche, fin de semana)",
  "5. ¿Qué formatos prefiero? (cenas, caminatas, deportes, charlas, coworking, fiestas, talleres)",
  "6. ¿De qué temas podría hablar horas?",
  "7. ¿Qué estoy construyendo o aprendiendo? (en general, sin nombrar empresas)",
  "8. ¿Qué tipo de personas quiero conocer?",
  "9. ¿Qué cosas no quiero ni ahí? (mis 'no' rotundos)",
  "10. ¿Soy más espontáneo o más de planificar?",
  "11. ¿Cada cuánto me gusta salir? (varias veces por semana, una vez por semana, cada tanto)",
  "12. Online: ¿me gustan las llamadas grupales, los podcasts o los Spaces? ¿Prefiero escuchar o hablar? ¿Prefiero planes online, presenciales o híbridos?",
  "",
  "Elegí un arquetipo principal y uno secundario de esta lista:",
  ...ARCHETYPES.map((a) => `- ${a.label}: ${a.desc}`),
  "",
  "Formato de respuesta (respetalo tal cual, sin texto extra):",
  "{",
  '  "arquetipo": "",',
  '  "arquetipo_secundario": "",',
  '  "intro_extro": 1,',
  '  "tamano_grupo": "grande | chico | 1:1",',
  '  "conoce_gente": "",',
  '  "energia": "",',
  '  "formatos": [],',
  '  "temas": [],',
  '  "construyendo_o_aprendiendo": "",',
  '  "quiere_conocer": "",',
  '  "no_rotundos": [],',
  '  "espontaneo_planificado": "espontáneo | planificado | mixto",',
  '  "frecuencia": "",',
  '  "online": { "llamadas_grupales": true, "podcasts_o_spaces": true, "escuchar_o_hablar": "escuchar | hablar | ambos", "modalidad": "online | presencial | híbrido" }',
  "}",
  "Y abajo, un resumen de 2 o 3 líneas sobre cómo soy socialmente.",
].join("\n");

export const MAX_AGENT_PASTE_LENGTH = 4000;

export type GroupSize = "grande" | "chico" | "1:1";
export type Modality = "online" | "presencial" | "híbrido";

export type AgentPastePreview = {
  archetype: ArchetypeId | null;
  secondaryArchetype: ArchetypeId | null;
  groupSize: GroupSize | null;
  formats: string[];
  modality: Modality | null;
};

export type AgentPasteResult = {
  /** null when nothing in the fixed format was recognised. */
  preview: AgentPastePreview | null;
  /** The free-text summary (if any), with personal data already stripped. */
  summary: string;
  removedCount: number;
};

function findArchetype(label: string): ArchetypeId | null {
  const needle = label.trim().toLowerCase();
  if (!needle) return null;
  return ARCHETYPES.find((a) => a.label.toLowerCase() === needle || a.id === needle)?.id ?? null;
}

function getStringField(json: string, key: string): string {
  const match = json.match(new RegExp(`"${key}"\\s*:\\s*"([^"]*)"`, "i"));
  return match ? match[1].trim() : "";
}

function getArrayField(json: string, key: string): string[] {
  const match = json.match(new RegExp(`"${key}"\\s*:\\s*\\[([^\\]]*)\\]`, "i"));
  if (!match) return [];
  return match[1]
    .split(",")
    .map((s) => s.replace(/["']/g, "").trim())
    .filter(Boolean);
}

function normalizeGroupSize(raw: string): GroupSize | null {
  const v = raw.toLowerCase();
  if (v.includes("1:1") || v.includes("1 a 1")) return "1:1";
  if (v.includes("grande")) return "grande";
  if (v.includes("chico")) return "chico";
  return null;
}

function normalizeModality(raw: string): Modality | null {
  const v = raw.toLowerCase();
  if (v.includes("hibrid") || v.includes("híbrid")) return "híbrido";
  if (v.includes("presencial")) return "presencial";
  if (v.includes("online")) return "online";
  return null;
}

/** Splits off the first top-level `{...}` block (brace-matched) from the rest of the text. */
function extractJsonBlock(text: string): { json: string | null; rest: string } {
  const start = text.indexOf("{");
  if (start === -1) return { json: null, rest: text };

  let depth = 0;
  let end = -1;
  for (let i = start; i < text.length; i++) {
    if (text[i] === "{") depth++;
    else if (text[i] === "}") {
      depth--;
      if (depth === 0) {
        end = i;
        break;
      }
    }
  }
  if (end === -1) return { json: null, rest: text };
  return { json: text.slice(start, end + 1), rest: text.slice(end + 1) };
}

const PII_PATTERNS: readonly RegExp[] = [
  // Email.
  /[\w.+-]+@[\w-]+\.[a-z]{2,}(?:\.[a-z]{2,})?/gi,
  // URL.
  /\b(?:https?:\/\/|www\.)\S+/gi,
  // CUIT: XX-XXXXXXXX-X.
  /\b\d{2}-\d{8}-\d\b/g,
  // DNI grouped with dots: 30.123.456 or 1.234.567.
  /\b\d{1,3}(?:\.\d{3}){1,2}\b/g,
  // Street address: a street-type keyword, a name, and a street number.
  /\b(?:calle|avenida|av\.?|ruta|pasaje|boulevard|bv\.?)\s+[A-Za-zÁÉÍÓÚÑáéíóúñ'.-]+(?:\s+[A-Za-zÁÉÍÓÚÑáéíóúñ'.-]+){0,3}\s+\d{1,5}\b/gi,
  // Phone: a run of digits (8+ total) with optional country code and separators.
  /\b(?:\+?54\s?)?(?:9\s?)?(?:\(?0?\d{2,4}\)?[\s.-]?)?\d{3,4}[\s.-]?\d{4}\b/g,
];

export function stripPersonalData(text: string): { value: string; removedCount: number } {
  let value = text;
  let removedCount = 0;
  for (const pattern of PII_PATTERNS) {
    value = value.replace(pattern, () => {
      removedCount++;
      return "";
    });
  }
  return { value: value.replace(/[ \t]{2,}/g, " ").replace(/\s+([,.])/g, "$1").trim(), removedCount };
}

/**
 * Parses a member's paste of their agent's answer. Truncates at
 * MAX_AGENT_PASTE_LENGTH first. Anything outside the fixed JSON fields we
 * recognise (private info the agent slipped in anyway, or fields the
 * fixed format doesn't define) is ignored or stripped - never stored.
 */
export function parseAgentPaste(rawInput: string): AgentPasteResult {
  const raw = rawInput.slice(0, MAX_AGENT_PASTE_LENGTH);
  const { json, rest } = extractJsonBlock(raw);

  let preview: AgentPastePreview | null = null;
  if (json) {
    const archetype = findArchetype(getStringField(json, "arquetipo"));
    const secondaryArchetype = findArchetype(getStringField(json, "arquetipo_secundario"));
    const groupSize = normalizeGroupSize(getStringField(json, "tamano_grupo"));
    const formats = getArrayField(json, "formatos");
    const modality = normalizeModality(getStringField(json, "modalidad"));

    if (archetype || secondaryArchetype || groupSize || formats.length > 0 || modality) {
      preview = { archetype, secondaryArchetype, groupSize, formats, modality };
    }
  }

  const summaryCandidate = (json ? rest : raw).trim();
  const stripped = stripPersonalData(summaryCandidate);

  return { preview, summary: stripped.value, removedCount: stripped.removedCount };
}
