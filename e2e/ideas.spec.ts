import { expect, test, type Page } from "@playwright/test";
import { joinFaroAndVerify } from "./helpers";

// Proponer "ideas para vos" scroll (spec sections 5-7): an inner snap
// scroller, never the body; no sideways drift; no layout shift when the
// skeleton turns into a card or when more cards load.

async function openIdeas(page: Page, width = 390) {
  await page.setViewportSize({ width, height: 844 });
  await page.goto("/c/faro/propose");
  await expect(page.getByRole("heading", { name: "ideas para vos" })).toBeVisible();
  await expect(page.getByTestId("idea-card").first()).toBeVisible();
}

test("the ideas scroll is an inner full-height snap container that doesn't drift sideways", async ({ page }) => {
  await joinFaroAndVerify(page, "ideas-snap");
  for (const width of [390, 360]) {
    await openIdeas(page, width);
    const m = await page.evaluate(() => {
      const scroller = document.querySelector<HTMLElement>('[data-testid="ideas-scroller"]')!;
      const root = document.scrollingElement ?? document.documentElement;
      const first = scroller.firstElementChild as HTMLElement;
      const style = getComputedStyle(scroller);
      return {
        snapType: style.scrollSnapType,
        overflowY: style.overflowY,
        scrollerH: scroller.clientHeight,
        cardH: first.getBoundingClientRect().height,
        snapAlign: getComputedStyle(first).scrollSnapAlign,
        rootScrollW: root.scrollWidth,
        rootClientW: root.clientWidth,
        rootScrollH: root.scrollHeight,
        rootClientH: root.clientHeight,
        scrollerScrollW: scroller.scrollWidth,
        scrollerClientW: scroller.clientWidth,
      };
    });
    expect(m.snapType).toContain("y");
    expect(m.snapType).toContain("mandatory");
    expect(m.overflowY).toBe("auto");
    expect(m.snapAlign).toContain("start");
    expect(Math.abs(m.cardH - m.scrollerH)).toBeLessThanOrEqual(1);
    expect(m.rootScrollW, "page must not be wider than the screen").toBeLessThanOrEqual(m.rootClientW);
    expect(m.scrollerScrollW, "cards must not be wider than the scroller").toBeLessThanOrEqual(m.scrollerClientW);
    expect(m.rootScrollH, "the body itself must not scroll").toBeLessThanOrEqual(m.rootClientH + 1);
  }
});

test("scrolling through the deck mounts a small window, prefetches more cards and shifts no layout", async ({ page }) => {
  await joinFaroAndVerify(page, "ideas-cls");
  await page.addInitScript(() => {
    (window as unknown as { __cls: number }).__cls = 0;
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries() as unknown as { value: number; hadRecentInput: boolean }[]) {
        if (!entry.hadRecentInput) (window as unknown as { __cls: number }).__cls += entry.value;
      }
    }).observe({ type: "layout-shift", buffered: true });
  });
  await openIdeas(page);

  const shells = page.locator('[data-testid="ideas-scroller"] > div');
  const initial = await shells.count();
  expect(initial).toBeGreaterThanOrEqual(10);

  const scroller = page.getByTestId("ideas-scroller");
  for (let i = 1; i <= 9; i++) {
    await scroller.evaluate((el, index) => el.querySelector<HTMLElement>(`[data-index="${index}"]`)?.scrollIntoView({ block: "start" }), i);
    await page.waitForTimeout(150);
  }
  await expect.poll(async () => shells.count(), { timeout: 10_000 }).toBeGreaterThan(initial);

  const mounted = await page.locator('[data-testid="ideas-scroller"] article, [data-testid="ideas-scroller"] [data-testid="idea-divider"]').count();
  expect(mounted).toBeLessThanOrEqual(5);

  const cls = await page.evaluate(() => (window as unknown as { __cls: number }).__cls);
  expect(cls).toBeLessThan(0.01);
});

test("the + opens a menu that leads to the custom form", async ({ page }) => {
  await joinFaroAndVerify(page, "ideas-plus");
  await openIdeas(page);
  await page.getByRole("button", { name: "crear un plan propio" }).click();
  await page.getByRole("link", { name: "armar desde cero" }).click();
  await page.waitForURL(/\/c\/faro\/propose\/form$/);
  await expect(page.getByRole("heading", { name: "proponé un plan" })).toBeVisible();
});

test("offline shows a chip and keeps the loaded cards", async ({ page, context }) => {
  await joinFaroAndVerify(page, "ideas-offline");
  await openIdeas(page);
  await context.setOffline(true);
  await expect(page.getByText("sin conexión · estás viendo las que ya cargaste")).toBeVisible();
  await expect(page.getByTestId("idea-card").first()).toBeVisible();
  await context.setOffline(false);
  await expect(page.getByText("sin conexión · estás viendo las que ya cargaste")).toHaveCount(0);
});

test("✕ hides a card and deshacer brings it back", async ({ page }) => {
  await joinFaroAndVerify(page, "ideas-dismiss");
  await openIdeas(page);
  const first = page.getByTestId("idea-card").first();
  const title = (await first.locator("h2, h3").first().textContent())?.trim() ?? "";
  await page.getByRole("button", { name: `no me interesa: ${title}` }).click();
  await expect(page.getByRole("status").filter({ hasText: "no te la mostramos más" })).toBeVisible();
  await expect(page.getByRole("button", { name: `no me interesa: ${title}` })).toHaveCount(0);
  await page.getByRole("button", { name: "deshacer" }).click();
  await expect(page.getByRole("button", { name: `no me interesa: ${title}` })).toBeVisible();
});

test("iría toggles on and off and saves each change", async ({ page }) => {
  await joinFaroAndVerify(page, "ideas-iria");
  await openIdeas(page);
  const iria = page.getByTestId("idea-card").first().locator("button[aria-pressed]");
  await expect(iria).toHaveAttribute("aria-pressed", "false");
  const posted = (kind: string) =>
    page.waitForResponse((r) => r.url().includes("/suggestions/events") && r.request().method() === "POST" && r.request().postData()?.includes(kind) === true);
  const on = posted("iria_on");
  await iria.click();
  await expect(iria).toHaveAttribute("aria-pressed", "true");
  expect((await on).ok()).toBe(true);
  await expect(iria).toHaveAttribute("aria-pressed", "true");
  const off = posted("iria_off");
  await iria.click();
  expect((await off).ok()).toBe(true);
  await expect(iria).toHaveAttribute("aria-pressed", "false");
});

test("actions live in a right-edge rail, with no top-right + or bottom action row", async ({ page }) => {
  await joinFaroAndVerify(page, "ideas-rail");
  await openIdeas(page);
  await expect(page.locator("header").getByRole("button", { name: "crear un plan propio" })).toHaveCount(0);
  const card = page.getByTestId("idea-card").first();
  const rail = card.getByTestId("idea-rail");
  await expect(rail).toBeVisible();
  const labels = await rail.locator("button, a").evaluateAll((els) => els.map((el) => el.getAttribute("aria-label") ?? ""));
  expect(labels.map((l) => l.split(":")[0])).toEqual(["iría", "remixar", "no me interesa", "crear un plan propio"]);
  const box = (await rail.boundingBox())!;
  expect(box.x).toBeGreaterThan(390 / 2);
  for (const el of await rail.locator("button, a").all()) {
    const b = (await el.boundingBox())!;
    expect(b.width).toBeGreaterThanOrEqual(44);
    expect(b.height).toBeGreaterThanOrEqual(44);
    expect(b.x + b.width).toBeLessThanOrEqual(390);
  }
  const caption = (await card.locator("h2").boundingBox())!;
  expect(caption.x + caption.width).toBeLessThanOrEqual(box.x + 1);
});
