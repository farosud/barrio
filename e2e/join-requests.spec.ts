import { expect, test, type Page } from "@playwright/test";
import { createCommunityDirect, joinFaroAndVerify } from "./helpers";

// Scopes to the one request card holding some text - the queue can hold
// more than one pending request.
function requestCard(page: Page, text: string) {
  return page.locator(".rounded-2xl.bg-bg-card").filter({ hasText: text });
}

function uniqueSlug(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}${Math.floor(Math.random() * 1000)}`;
}

// Ticket 019: a request community shows its rules to a non-member, takes a
// request with an answer, the admin approves it, and the person lands in the
// community. Unique slugs keep reruns independent.
test("a person requests to join, the admin approves, and the person lands in the community", async ({ browser }) => {
  const slug = uniqueSlug("jr-req");
  const name = `comunidad pedir ${slug}`;

  const adminContext = await browser.newContext();
  const adminPage = await adminContext.newPage();
  const adminEmail = await joinFaroAndVerify(adminPage, "jr-admin");
  await createCommunityDirect(adminEmail, slug, name, "request", "respeto siempre y nada de spam");

  // The admin sets the question people answer when they ask to join.
  await adminPage.goto(`/c/${slug}/solicitudes`);
  await expect(adminPage.getByRole("heading", { name: "solicitudes" })).toBeVisible();
  await adminPage.getByLabel("pregunta para quien pide entrar (opcional)").fill("¿cómo nos conociste?");
  await adminPage.getByRole("button", { name: "guardar pregunta" }).click();
  await expect(adminPage.getByText("guardamos la pregunta.")).toBeVisible();

  const personContext = await browser.newContext();
  const personPage = await personContext.newPage();
  await joinFaroAndVerify(personPage, "jr-person");

  // A non-member opening the community lands on the join page with the rules.
  await personPage.goto(`/c/${slug}`);
  await expect(personPage).toHaveURL(new RegExp(`/c/${slug}/unirme`));
  await expect(personPage.getByText("respeto siempre y nada de spam")).toBeVisible();
  await expect(personPage.getByText("¿cómo nos conociste?")).toBeVisible();

  const answer = `por una amiga ${slug}`;
  await personPage.getByLabel("tu respuesta").fill(answer);
  await personPage.getByRole("button", { name: "pedir entrar" }).click();
  await expect(personPage.getByText("tu solicitud está en revisión.")).toBeVisible();

  // Asking again is not possible: the form is gone while the request is pending.
  await personPage.goto(`/c/${slug}/unirme`);
  await expect(personPage.getByText("tu solicitud está en revisión.")).toBeVisible();
  await expect(personPage.getByRole("button", { name: "pedir entrar" })).toHaveCount(0);

  // The admin sees it and approves.
  await adminPage.goto(`/c/${slug}/solicitudes`);
  const card = requestCard(adminPage, answer);
  await expect(card).toBeVisible();
  await card.getByRole("button", { name: "aprobar" }).click();
  await expect(adminPage.getByText("listo, entró a la comunidad.")).toBeVisible();
  await expect(requestCard(adminPage, answer)).toHaveCount(0);

  // The person is now a member and sees the community, with its rules.
  await personPage.goto(`/c/${slug}`);
  await expect(personPage.getByRole("heading", { name: `esta semana en ${name.toLowerCase()}` })).toBeVisible();
  await expect(personPage.getByText("reglas de la comunidad")).toBeVisible();

  // The approval shows up in the person's inbox (ticket 021) with a link to the community.
  await personPage.goto("/avisos");
  await expect(personPage.getByText(`te aprobaron en "${name}"`)).toBeVisible();
  await expect(personPage.locator(`a[href="/c/${slug}"]:visible`).first()).toBeVisible();

  await adminContext.close();
  await personContext.close();
});

test("a declined request does not add the person", async ({ browser }) => {
  const slug = uniqueSlug("jr-no");
  const name = `comunidad rechazo ${slug}`;

  const adminContext = await browser.newContext();
  const adminPage = await adminContext.newPage();
  const adminEmail = await joinFaroAndVerify(adminPage, "jr-no-admin");
  await createCommunityDirect(adminEmail, slug, name, "request", "reglas simples");

  const personContext = await browser.newContext();
  const personPage = await personContext.newPage();
  await joinFaroAndVerify(personPage, "jr-no-person");
  await personPage.goto(`/c/${slug}/unirme`);
  const note = `nota ${slug}`;
  await personPage.getByLabel("nota para los organizadores").fill(note);
  await personPage.getByRole("button", { name: "pedir entrar" }).click();
  await expect(personPage.getByText("tu solicitud está en revisión.")).toBeVisible();

  await adminPage.goto(`/c/${slug}/solicitudes`);
  await requestCard(adminPage, note).getByRole("button", { name: "rechazar" }).click();
  await expect(adminPage.getByText("listo, no se aprobó.")).toBeVisible();

  // Still not a member: the community keeps sending them to the join page.
  await personPage.goto(`/c/${slug}`);
  await expect(personPage).toHaveURL(new RegExp(`/c/${slug}/unirme`));
  await expect(personPage.getByText("tu solicitud anterior no se aprobó.")).toBeVisible();

  await adminContext.close();
  await personContext.close();
});

test("a public community is joined directly, and an invite-only one is not found", async ({ browser }) => {
  const publicSlug = uniqueSlug("jr-pub");
  const inviteSlug = uniqueSlug("jr-inv");
  const publicName = `comunidad publica ${publicSlug}`;

  const adminContext = await browser.newContext();
  const adminPage = await adminContext.newPage();
  const adminEmail = await joinFaroAndVerify(adminPage, "jr-pub-admin");
  await createCommunityDirect(adminEmail, publicSlug, publicName, "public", "reglas publicas");
  await createCommunityDirect(adminEmail, inviteSlug, `comunidad cerrada ${inviteSlug}`, "invite_only", "reglas cerradas");

  const personContext = await browser.newContext();
  const personPage = await personContext.newPage();
  await joinFaroAndVerify(personPage, "jr-pub-person");

  await personPage.goto(`/c/${publicSlug}/unirme`);
  await expect(personPage.getByText("reglas publicas")).toBeVisible();
  await personPage.getByRole("button", { name: "sumarme" }).click();
  await expect(personPage.getByRole("heading", { name: `esta semana en ${publicName.toLowerCase()}` })).toBeVisible();

  // An invite-only community shows nothing to a non-member: the old behaviour, back to onboarding.
  await personPage.goto(`/c/${inviteSlug}/unirme`);
  await expect(personPage).toHaveURL(/\/onboarding/);
  await expect(personPage.getByText("reglas cerradas")).toHaveCount(0);

  await adminContext.close();
  await personContext.close();
});
