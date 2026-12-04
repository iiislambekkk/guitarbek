import { expect, test } from "@playwright/test";
import { solution } from "../src/shared/music";
test("play, restore, complete, surrender and inspect stored progress", async ({
  page,
}) => {
  await page.goto("/Guitarbek/#/train");
  await page.getByRole("button", { name: "Start round" }).click();
  const source = page.locator(".source");
  const key = Number(await source.getAttribute("data-position"));
  const answers = solution(key, 12, true);
  const spot = (key: number) => page.locator(`[data-position="${key}"]`);
  const wrong = Array.from({ length: 13 }, (_, i) => i).find(
    (i) => i !== key && !answers.includes(i),
  )!;
  await spot(wrong).click();
  await expect(spot(wrong)).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Check", exact: true }).click();
  await expect(page.getByRole("status")).toHaveText(
    `${answers.length + 1} errors`,
  );
  await expect(page.locator(".wrong,.missing,.correct")).toHaveCount(0);
  await page.reload();
  await expect(source).toHaveAttribute("data-position", String(key));
  await expect(spot(wrong)).toHaveAttribute("aria-pressed", "true");
  await spot(wrong).click();
  for (const answer of answers) {
    await spot(answer).click();
    await expect(spot(answer)).toHaveAttribute("aria-pressed", "true");
  }
  await page.getByRole("button", { name: "Check", exact: true }).click();
  await expect(page.getByRole("status")).toHaveText("Round complete");
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByRole("button", { name: "Give up" }).click();
  await page.getByRole("button", { name: "Reveal", exact: true }).click();
  await expect(page.locator(".missing").first()).toBeVisible();
  await page.getByRole("link", { name: "Exit training" }).click();
  await page.getByRole("link", { name: "Progress" }).click();
  await expect(
    page.getByRole("heading", { name: "Training history" }),
  ).toBeVisible();
  await page.getByRole("button", { name: /Completed.*checks/i }).click();
  await expect(
    page.getByRole("heading", { name: "Round details" }),
  ).toBeVisible();
});
test("phone portrait and landscape stay usable at 24 frets", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/Guitarbek/#/settings");
  await page.getByLabel("Fret count").selectOption("24");
  await page.getByRole("link", { name: "Train", exact: true }).click();
  await page.getByRole("button", { name: "Start round" }).click();
  await expect(page.locator(".spot")).toHaveCount(150);
  await expect(page.locator(".board-scroll")).toBeVisible();
  expect(
    await page
      .locator(".board-scroll")
      .evaluate((el) => el.scrollWidth > el.clientWidth),
  ).toBe(true);
  await page.screenshot({ path: "test-results/portrait.png" });
  await page.setViewportSize({ width: 844, height: 390 });
  await expect(
    page.getByRole("link", { name: "Home", exact: true }),
  ).toBeHidden();
  const check = page.getByRole("button", { name: "Check", exact: true });
  await expect(check).toBeInViewport();
  expect(
    await page.locator(".shell").evaluate((el) => el.scrollHeight),
  ).toBeLessThanOrEqual(390);
  await page.screenshot({ path: "test-results/landscape.png" });
});

test("web fullscreen follows the browser fullscreen state", async ({
  page,
}) => {
  await page.goto("/Guitarbek/#/train");
  await page.getByRole("button", { name: "Start round" }).click();
  await page.getByRole("button", { name: "Enter fullscreen" }).click();
  await expect(
    page.getByRole("button", { name: "Exit fullscreen" }),
  ).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => Boolean(document.fullscreenElement)))
    .toBe(true);
  await page.evaluate(() => document.exitFullscreen());
  await expect(
    page.getByRole("button", { name: "Enter fullscreen" }),
  ).toBeVisible();
});
