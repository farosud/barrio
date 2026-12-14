import { expect, test, type Page } from "@playwright/test";
import { completeOnboarding, joinFaroAndVerify, promoteToAdmin } from "./helpers";

// The founder's iPhone recording showed the whole page sliding sideways
// ("it's moving"). A page can only be panned sideways when its root is wider
// than the screen, so every main route must satisfy
// scrollingElement.scrollWidth <= clientWidth at phone widths.

async function expectNoHorizontalOverflow(page: Page, path: string, width: number) {
  await page.setViewportSize({ width, height: 844 });
  await page.goto(path);
  await page.waitForLoadState("networkidle").catch(() => {});
  const size = await page.evaluate(() => {
    const root = document.scrollingElement ?? document.documentElement;
    return { scrollWidth: root.scrollWidth, clientWidth: root.clientWidth, bodyScrollWidth: document.body.scrollWidth };
  });
  expect(size.scrollWidth, `${path} at ${width}px: root scrollWidth ${size.scrollWidth} > clientWidth ${size.clientWidth}`).toBeLessThanOrEqual(
    size.clientWidth,
  );
  expect(size.bodyScrollWidth, `${path} at ${width}px: body overflows`).toBeLessThanOrEqual(size.clientWidth);
  // Nothing may stick out past either edge unless it sits in a horizontal scroller.
  const sticking = await page.evaluate(() => {
    const width = document.documentElement.clientWidth;
    const out: string[] = [];
    for (const el of document.querySelectorAll("body *")) {
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) continue;
      if (rect.right <= width + 1 && rect.left >= -1) continue;
      let parent = el.parentElement;
      let contained = false;
      while (parent && parent !== document.body) {
        if (getComputedStyle(parent).overflowX !== "visible") {
          contained = true;
          break;
        }
        parent = parent.parentElement;
      }
      if (!contained) out.push(`${el.tagName.toLowerCase()} ${Math.round(rect.left)}..${Math.round(rect.right)}`);
    }
    return out;
  });
  expect(sticking, `${path} at ${width}px: elements past the screen edge`).toEqual([]);
}

const WIDTHS = [390, 360];

test("signed-out screens don't scroll sideways at 390px and 360px", async ({ page }) => {
  for (const width of WIDTHS) {
    for (const path of ["/welcome", "/sign-in", "/sign-up", "/forgot-password"]) {
      await expectNoHorizontalOverflow(page, path, width);
    }
  }
});

test("onboarding screens don't scroll sideways at 390px and 360px", async ({ page }) => {
  await joinFaroAndVerify(page, "overflow-onboarding");
  for (const width of WIDTHS) {
    for (const path of [
      "/onboarding",
      "/onboarding/name",
      "/onboarding/interests",
      "/onboarding/goals",
      "/onboarding/city",
      "/onboarding/availability",
      "/onboarding/format",
      "/onboarding/socials",
      "/onboarding/status",
      "/onboarding/organize",
      "/onboarding/agent",
      "/onboarding/review",
      "/onboarding/picks",
    ]) {
      await expectNoHorizontalOverflow(page, path, width);
    }
  }
});

test("signed-in screens don't scroll sideways at 390px and 360px", async ({ page }) => {
  // Visits ~20 screens at two widths, each waiting for network idle (was ~59 s against a 60 s limit).
  test.setTimeout(150_000);
  const email = await joinFaroAndVerify(page, "overflow-member");
  await completeOnboarding(page, "overflow-member");
  await promoteToAdmin(email, "faro");

  await page.goto("/c/faro");
  const planHref = await page.locator('a[href^="/c/faro/events/"]').first().getAttribute("href");

  const paths = [
    "/c/faro",
    "/c/faro/planes/proximos",
    "/c/faro/planes/pasados",
    "/c/faro/propose",
    "/c/faro/propose/form",
    "/avisos",
    "/profile",
    "/profile/editar/datos",
    "/profile/editar/redes",
    "/profile/notifications",
    "/profile/agent-access",
    "/profile/eliminar-cuenta",
    "/c/faro/invites",
    "/c/faro/panel",
    "/c/faro/queue",
    "/c/faro/solicitudes",
    "/c/faro/tandas",
    "/c/faro/panel/miembros",
    "/c/faro/panel/invitaciones",
    "/c/faro/panel/ajustes",
    "/c/faro/panel/reportes",
    "/admin",
    ...(planHref ? [planHref] : []),
  ];
  for (const width of WIDTHS) {
    for (const path of paths) {
      await expectNoHorizontalOverflow(page, path, width);
    }
  }
});

test("text fields are at least 16px on phones, so iOS doesn't zoom in on focus", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/sign-in");
  const sizes = await page.evaluate(() =>
    [...document.querySelectorAll("input, textarea, select")]
      .filter((el) => (el as HTMLInputElement).type !== "hidden")
      .map((el) => parseFloat(getComputedStyle(el).fontSize)),
  );
  expect(sizes.length).toBeGreaterThan(0);
  for (const size of sizes) expect(size).toBeGreaterThanOrEqual(16);
});
