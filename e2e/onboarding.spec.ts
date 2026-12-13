import { expect, test } from "@playwright/test";
import { joinFaroAndVerify } from "./helpers";

test("completes onboarding end to end and a finished member skips straight past it", async ({ page }) => {
  // Joins Faro via invite, not a bare sign-up - ticket 008 made landing
  // anywhere meaningful after onboarding depend on community membership
  // (the real app is now the member's community feed, /c/[slug]).
  await joinFaroAndVerify(page, "onboarding-happy");

  await page.waitForURL(/\/onboarding\/interests/);
  await expect(page.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "1");
  await page.getByText("correr", { exact: true }).click();
  await page.getByText("caminar", { exact: true }).click();
  await page.getByRole("button", { name: "seguir" }).click();

  await page.waitForURL(/\/onboarding\/city/);
  await page.getByText("Godoy Cruz", { exact: true }).click();
  await page.getByLabel("barrio (opcional)").fill("quinta sección");
  await page.getByRole("button", { name: "seguir" }).click();

  await page.waitForURL(/\/onboarding\/availability/);
  await page.getByText("sábados de día", { exact: true }).click();
  await page.getByRole("button", { name: "seguir" }).click();

  await page.waitForURL(/\/onboarding\/socials/);
  await page.getByLabel("LinkedIn").fill("https://ar.linkedin.com/in/sofi-ledesma?trk=x");
  await page.getByLabel("X (Twitter)").fill("@sofil");
  await page.getByRole("button", { name: "seguir" }).click();

  await page.waitForURL(/\/onboarding\/agent/);
  await page.getByRole("button", { name: "seguir sin pegar" }).click();

  // Onboarding is done - lands in the app (ticket 008: the real app is the
  // member's community feed, /c/[slug], not back in onboarding).
  await page.waitForURL(/\/c\/faro$/);
  await expect(page.getByRole("link", { name: "tu perfil" })).toBeVisible();

  // The socials nudge still shows (only 2 of 3 handles saved).
  // exact: true - the onboarding socials step's subtitle shares this same
  // opening sentence, so a substring match is ambiguous on a page that
  // still has that route cached nearby.
  await expect(page.getByText("sumá tus redes para que te conozcamos mejor", { exact: true })).toBeVisible();

  // The saved handles prefilled the profile as chips.
  await page.getByRole("link", { name: "tu perfil" }).click();
  await page.waitForURL(/\/profile/);
  await expect(page.getByText("in sofi-ledesma")).toBeVisible();
  await expect(page.getByText("@sofil")).toBeVisible();

  // A finished member visiting /onboarding directly is sent back to the app, not the wizard.
  await page.goto("/onboarding");
  await page.waitForURL(/\/c\/faro$/);
});

test("rejects a wrong-network social URL and resumes mid-onboarding after leaving", async ({ page }) => {
  await joinFaroAndVerify(page, "onboarding-resume");

  await page.waitForURL(/\/onboarding\/interests/);
  await page.getByRole("button", { name: "seguir" }).click();

  await page.waitForURL(/\/onboarding\/city/);
  await page.getByRole("button", { name: "seguir" }).click();

  await page.waitForURL(/\/onboarding\/availability/);
  await page.getByRole("button", { name: "seguir" }).click();

  await page.waitForURL(/\/onboarding\/socials/);
  await page.getByLabel("X (Twitter)").fill("https://linkedin.com/in/sofi-ledesma");
  await page.getByRole("button", { name: "seguir" }).click();

  // Still on socials - the wrong-network URL was rejected, nothing advanced.
  await expect(page).toHaveURL(/\/onboarding\/socials/);
  await expect(page.getByText("ese link no parece de X")).toBeVisible();

  // "saltar por ahora" always advances and saves nothing from this step.
  await page.getByRole("button", { name: "saltar por ahora" }).click();
  await page.waitForURL(/\/onboarding\/agent/);

  // Leaving mid-onboarding (simulated by navigating to the base route) and
  // coming back resumes at the saved screen - the agent step, not the start.
  await page.goto("/onboarding");
  await page.waitForURL(/\/onboarding\/agent/);
});

test("repeated taps on seguir while the first save is in flight still advance once", async ({ page }) => {
  await joinFaroAndVerify(page, "onboarding-double-tap");
  await page.waitForURL(/\/onboarding\/interests/);

  // Count server-action POSTs: extra taps must not queue extra submissions.
  let actionPosts = 0;
  page.on("request", (request) => {
    if (request.method() === "POST" && request.headers()["next-action"]) actionPosts += 1;
  });

  await page.getByText("correr", { exact: true }).click();
  const seguir = page.getByRole("button", { name: /seguir|guardando/ });
  await seguir.click();
  // The button disables itself while the action runs, so these taps are no-ops.
  await seguir.click({ force: true, timeout: 2000 }).catch(() => {});
  await seguir.click({ force: true, timeout: 2000 }).catch(() => {});

  await page.waitForURL(/\/onboarding\/city/);
  await expect(page.getByRole("heading", { name: "¿dónde andás?" })).toBeVisible();
  expect(actionPosts).toBe(1);
});
