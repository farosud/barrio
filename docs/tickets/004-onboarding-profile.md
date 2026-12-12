# Ticket 004 — Onboarding and profile

**Status:** open  
**Branch:** `ticket/004-onboarding-profile`  
**Depends on:** ticket 003  
**Rule:** Open a PR from the ticket branch. Do not merge. Do not push to `main`. Emi approves every merge. Local only: no deploys, no hosted services, no secrets in the repo.

## Goal

Collect what Barrio needs to recommend plans, one question per screen, with an optional paste from the member's own agent, and let members edit every answer later.

## Scope

- The 9 onboarding questions from spec section 3.2, one per screen, with chips or short input, visible back and skip, progress bar. Answers save on every screen and resume.
- **Social links step in onboarding** ("¿dónde te encontramos?"): one screen, one question, placed after the availability step and before the optional agent paste step. Three optional fields with icons: LinkedIn, X (Twitter), and GitHub (marked optional).
  - Each field accepts a handle, an @handle or a full profile URL (\`linkedin.com/in/...\`, \`x.com/...\`, \`twitter.com/...\`, \`github.com/...\`). The input is normalised on save: URL prefix, \`www.\`, country subdomain, \`/in/\`, "@", query string and trailing slash are removed, and the screen shows "lo guardamos como ...".
  - Light validation: a URL from a different network ("ese link no parece de X"), spaces or invalid characters, and X handles longer than 15 characters are rejected with a short message; the member can fix it or skip.
  - Buttons: "seguir" saves and continues, "saltar por ahora" continues without saving anything from this step.
  - Saved handles prefill the profile socials and count toward the profile completion meter. The profile nudge then only asks for the networks that are still missing.
- Screen 8: optional agent prompt step (mockup 03). Copy the prompt, paste the answer, review the summary before saving. Truncate at 4,000 characters.
  - The prompt asks the member's own agent for a social and personality profile, and explicitly tells it **not** to share private info.
  - Pasted answers in the fixed format are parsed into a preview ("esto entendimos"): main archetype chip, secondary archetype, group-size preference, top formats and modality (online/presencial/híbrido). The preview also appears on the profile. Formats and modality feed the recommended ideas (ticket 012).
  - Archetypes (main and secondary), each with its one-line description as used in the prompt:
    - **Conector**: presenta gente, arma puentes y se acuerda de quién con quién.
    - **Anfitrión**: le gusta recibir, cuidar el clima y que nadie quede afuera.
    - **Explorador**: prueba planes, lugares y personas nuevas sin pensarlo mucho.
    - **Constructor**: le mueve hacer cosas: productos, proyectos, aprender haciendo.
    - **Pensador**: busca conversaciones profundas y temas que dan para horas.
    - **Aventurero**: quiere movimiento, aire libre y planes con un poco de adrenalina.
    - **Tranqui**: prefiere planes calmos, grupos chicos y sin apuro.
  - Full prompt text (es-AR, copy button in the app):

```text
Quiero armar mi perfil social en Barrio, una app de planes con comunidades. Con lo que sabés de mí por nuestras charlas, armame un perfil de personalidad y vida social.

PRIVACIDAD (obligatorio): NO compartas datos privados. Nada de dirección, teléfono, email, ubicación exacta ni barrio puntual, detalles de mi trabajo o empleador, salud, finanzas, nombres de familiares o parejas, ni cualquier cosa sensible. Hablá en general (por ejemplo "vivo en Mendoza", nunca una dirección). Si algo que sabés es privado, dejalo afuera.

Respondé estas preguntas:
1. ¿Soy más introvertido o extrovertido? Escala del 1 (muy introvertido) al 5 (muy extrovertido).
2. ¿Prefiero grupos grandes, grupos chicos o encuentros 1:1?
3. ¿Cómo me gusta conocer gente nueva?
4. ¿Cuándo tengo más energía para socializar? (mañana, tarde, noche, fin de semana)
5. ¿Qué formatos prefiero? (cenas, caminatas, deportes, charlas, coworking, fiestas, talleres)
6. ¿De qué temas podría hablar horas?
7. ¿Qué estoy construyendo o aprendiendo? (en general, sin nombrar empresas)
8. ¿Qué tipo de personas quiero conocer?
9. ¿Qué cosas no quiero ni ahí? (mis 'no' rotundos)
10. ¿Soy más espontáneo o más de planificar?
11. ¿Cada cuánto me gusta salir? (varias veces por semana, una vez por semana, cada tanto)
12. Online: ¿me gustan las llamadas grupales, los podcasts o los Spaces? ¿Prefiero escuchar o hablar? ¿Prefiero planes online, presenciales o híbridos?

Elegí un arquetipo principal y uno secundario de esta lista:
- Conector: presenta gente, arma puentes y se acuerda de quién con quién.
- Anfitrión: le gusta recibir, cuidar el clima y que nadie quede afuera.
- Explorador: prueba planes, lugares y personas nuevas sin pensarlo mucho.
- Constructor: le mueve hacer cosas: productos, proyectos, aprender haciendo.
- Pensador: busca conversaciones profundas y temas que dan para horas.
- Aventurero: quiere movimiento, aire libre y planes con un poco de adrenalina.
- Tranqui: prefiere planes calmos, grupos chicos y sin apuro.

Formato de respuesta (respetalo tal cual, sin texto extra):
{
  "arquetipo": "",
  "arquetipo_secundario": "",
  "intro_extro": 1,
  "tamano_grupo": "grande | chico | 1:1",
  "conoce_gente": "",
  "energia": "",
  "formatos": [],
  "temas": [],
  "construyendo_o_aprendiendo": "",
  "quiere_conocer": "",
  "no_rotundos": [],
  "espontaneo_planificado": "espontáneo | planificado | mixto",
  "frecuencia": "",
  "online": { "llamadas_grupales": true, "podcasts_o_spaces": true, "escuchar_o_hablar": "escuchar | hablar | ambos", "modalidad": "online | presencial | híbrido" }
}
Y abajo, un resumen de 2 o 3 líneas sobre cómo soy socialmente.
```
- P0a personal-data stripping: regex pass for emails, phones, URLs, DNI/CUIT patterns and street addresses, and show what was removed ("sacamos 2 datos personales"). The raw paste is never stored, only the stripped summary.
- Review card ("esto entendimos de vos") with editable chips.
- Profile in vos > perfil: display name, bio, interests (starter taxonomy), goals, availability grid, zones, privacy toggles (mockup 14).
- **Social links nudge** ("sumá tus redes para que te conozcamos mejor"): optional X/Twitter, GitHub and LinkedIn handles on the profile.
  - Fields accept a bare handle, an @handle or a profile URL, and are normalised on save (strip URL prefix and "@").
  - A profile completion indicator ("perfil completo al 67%") counts interests, city, availability and the three handles (6 items).
  - Saved handles show as chips with a small mark (X, GH, in) on the profile.
  - A dismissible light nudge card shows in the weekly feed until all three handles are added (dismissal lasts the session in the prototype; persist it per member in the app).
  - Handles are optional and private by default. They are not shown to other members unless the member turns on a privacy toggle for them.
  - In P0a we only store the handles. We do not fetch or scrape the linked accounts; any enrichment from them is a P1 decision that needs explicit consent and is out of scope here.

## Out of scope

- Voice input (follow-up).
- Named-entity and small-model stripping passes (after P0a).
- Embeddings and learned ranking (P1).
- Agent connections screen (P1 for writes; the read-only MCP is ticket 011).
- Reading or enriching anything from the linked X, GitHub or LinkedIn accounts (P1, with consent).

## Acceptance criteria

- A member can complete or skip onboarding and reach the weekly feed.
- The onboarding social links step accepts handles and full URLs for LinkedIn, X and GitHub and stores the normalised handle (tests with handles, @handles, URLs with query strings and country subdomains).
- A URL from another network, or an invalid handle, shows an error and does not advance; "saltar por ahora" always advances and saves nothing from the step.
- Handles entered in onboarding appear on the profile as chips, update the completion meter, and the profile nudge only shows fields for the missing networks.
- The agent prompt never asks for private info: it explicitly forbids sharing address, phone, email, exact location, employer details, health, finances, family names or anything sensitive (checked by a text test on the prompt).
- A pasted answer in the fixed format shows the parsed preview with archetype, group-size preference and top formats.
- Leaving mid-onboarding and coming back resumes at the saved screen.
- Emails, phones, URLs, DNI/CUIT and street addresses in a pasted answer are removed before saving, covered by tests with sample pastes.
- Every onboarding answer is editable from the profile.
- **Scout suggestions switch:** "que Barrio me sugiera para planes · activado" on the profile. It is **on by default** (members are invited to scouted plans unless they opt out) and can be turned off at any time. The switch is stored per member and read by ticket 012.
- Private fields (agent summary, zones, availability) are not visible to other members.
- A member can add, edit and remove X, GitHub and LinkedIn handles from the profile; the completion indicator updates on save; handles show as chips.
- The feed nudge appears while fewer than three handles are saved and can be dismissed.
- Social handles are never visible to other members unless the member allows it.
- A new member's scout switch is on; turning it off is saved and survives reload, and that member is then excluded from scout previews and invites (with ticket 012).

## Spec references

- Section 3.2 (onboarding, questions, agent prompt), section 3.3 (profiles and interests), mockups 02, 03, 14. Social links nudge: clickable prototype (Emi review, 12 Dec 2026), not part of the spec mockups.
