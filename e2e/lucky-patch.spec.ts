import { test, expect, type Page } from "@playwright/test";

interface Clover {
  isLucky: boolean;
  bbox: { minX: number; minY: number; maxX: number; maxY: number };
}

interface LuckyPatchHook {
  meadow: { width: number; height: number; luckyIndex: number; clovers: Clover[] } | null;
  state: string;
  hitTest: (x: number, y: number) => number;
}

/**
 * Finds a point (in page coordinates) that hits the four-leaf clover, or any
 * other clover, by sampling the bounding boxes through the dev-only test hook.
 */
async function findTapPoint(page: Page, wantLucky: boolean) {
  const point = await page.evaluate((lucky) => {
    const hook = (window as unknown as { __luckyPatch: LuckyPatchHook }).__luckyPatch;
    const m = hook.meadow;
    const canvas = document.querySelector('[data-testid="lucky-patch"] canvas');
    if (!m || !canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const candidates = lucky
      ? [m.luckyIndex]
      : m.clovers.map((_, i) => i).filter((i) => i !== m.luckyIndex).reverse();

    for (const index of candidates) {
      const { minX, minY, maxX, maxY } = m.clovers[index].bbox;
      for (let iy = 1; iy < 20; iy++) {
        for (let ix = 1; ix < 20; ix++) {
          const x = minX + ((maxX - minX) * ix) / 20;
          const y = minY + ((maxY - minY) * iy) / 20;
          if (x < 0 || y < 0 || x > m.width || y > m.height) continue;
          if (hook.hitTest(x, y) === index) {
            return {
              x: rect.left + (x / m.width) * rect.width,
              y: rect.top + (y / m.height) * rect.height,
            };
          }
        }
      }
    }
    return null;
  }, wantLucky);
  expect(point).not.toBeNull();
  return point!;
}

async function startRound(page: Page) {
  await page.goto("/games/lucky-patch");
  await page.getByRole("button", { name: "Start" }).click();
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { __luckyPatch: LuckyPatchHook }).__luckyPatch.state))
    .toBe("playing");
}

test.describe("Lucky Patch", () => {
  test("is listed on the homepage and opens from its tile", async ({ page }) => {
    await page.goto("/");
    await page.getByText("Lucky Patch").first().click();
    await expect(page).toHaveURL(/\/games\/lucky-patch$/);
    await expect(page.getByRole("heading", { name: "Find the lucky clover" })).toBeVisible();
  });

  test("tapping the four-leaf clover wins and records a best time", async ({ page }) => {
    await startRound(page);
    const p = await findTapPoint(page, true);
    await page.mouse.click(p.x, p.y);

    await expect(page.getByRole("heading", { name: "Found it!" })).toBeVisible();
    await expect(page.getByText("New best!")).toBeVisible();
    await expect(page.getByText(/^Best: \d\d:\d\d\.\d\d$/)).toBeVisible();
    await expect(page.getByRole("button", { name: "Play again" })).toBeVisible();
  });

  test("tapping a three-leaf clover ends the round", async ({ page }) => {
    await startRound(page);
    const p = await findTapPoint(page, false);
    await page.mouse.click(p.x, p.y);

    await expect(page.getByRole("heading", { name: "So close!" })).toBeVisible();
    await page.getByRole("button", { name: "Play again" }).click();
    await expect
      .poll(() => page.evaluate(() => (window as unknown as { __luckyPatch: LuckyPatchHook }).__luckyPatch.state))
      .toBe("playing");
  });

  test("the mute button toggles and is remembered", async ({ page }) => {
    await page.goto("/games/lucky-patch");
    await page.getByRole("button", { name: "Mute music" }).click();
    await expect(page.getByRole("button", { name: "Unmute music" })).toHaveAttribute("aria-pressed", "true");
    await page.reload();
    await expect(page.getByRole("button", { name: "Unmute music" })).toBeVisible();
  });
});
