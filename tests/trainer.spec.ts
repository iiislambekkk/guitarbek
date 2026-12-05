import { expect, test } from "@playwright/test";
import { solution } from "../src/shared/music";
test("play, restore, complete, surrender and inspect stored progress", async ({
  page,
}) => {
  await page.goto("/Guitarbek/#/fretboard");
  await page.getByRole("button", { name: "Start round" }).click();
  const source = page.locator(".source");
  const key = Number(await source.getAttribute("data-position"));
  const answers = solution(key, 24, true);
  const spot = (key: number) => page.locator(`[data-position="${key}"]`);
  const wrong = Array.from({ length: 25 }, (_, i) => i).find(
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
  await page.getByRole("dialog", { name: "Round complete!" })
    .getByRole("button", { name: "Play again" }).click();
  await page.getByRole("button", { name: "Give up" }).click();
  await page.getByRole("button", { name: "Reveal", exact: true }).click();
  await expect(page.locator(".missing").first()).toBeVisible();
  await page.getByRole("button", { name: "Progress", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Fretboard trainer progress" })).toBeVisible();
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
  await page.goto("/Guitarbek/#/fretboard");
  const settings = page.getByRole("button", {
    name: "Training settings",
    exact: true,
  });
  const close = page.getByRole("button", { name: "Close training settings" });
  await settings.click();
  const drawer = page.getByRole("dialog", { name: "Fretboard settings" });
  await expect(drawer).toBeVisible();
  expect(await drawer.evaluate((el) => el.getBoundingClientRect().bottom)).toBe(
    844,
  );
  await page.mouse.click(10, 10);
  await expect(drawer).toBeHidden();
  await settings.click();
  const grip = (await drawer.locator(".drawer-grip").boundingBox())!;
  const touch = await page.context().newCDPSession(page);
  const x = grip.x + grip.width / 2;
  const y = grip.y + 2;
  await touch.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [{ x, y }],
  });
  await touch.send("Input.dispatchTouchEvent", {
    type: "touchMove",
    touchPoints: [{ x, y: y + 90 }],
  });
  await touch.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  });
  await touch.detach();
  await expect(drawer).toBeHidden();
  await settings.click();
  const fretCount = page.getByLabel("Fret count");
  await expect(fretCount).toHaveValue("24");
  await fretCount.selectOption("12");
  await expect(fretCount).toHaveValue("12");
  await close.click();
  await page.getByRole("button", { name: "Start round" }).click();
  await expect(page.locator(".spot")).toHaveCount(78);
  const source = await page.locator(".source").getAttribute("data-position");
  const selection = page.locator('.spot[aria-pressed="false"]').first();
  const key = await selection.getAttribute("data-position");
  await selection.click();
  const selected = page.locator(`[data-position="${key}"]`);
  await expect(selected).toHaveAttribute("aria-pressed", "true");
  await settings.click();
  await expect(fretCount).toHaveValue("12");
  await fretCount.selectOption("24");
  await expect(drawer.getByRole("status")).toContainText("next round");
  await page.keyboard.press("Escape");
  await expect(drawer).toBeHidden();
  await expect(settings).toBeFocused();
  await expect(page).toHaveURL(/#\/fretboard$/);
  await expect(page.locator(".source")).toHaveAttribute(
    "data-position",
    source!,
  );
  await expect(selected).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".spot")).toHaveCount(78);
  await page.getByRole("button", { name: "Give up" }).click();
  await page.getByRole("button", { name: "Reveal", exact: true }).click();
  await page.getByRole("button", { name: "Next" }).click();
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
    await page
      .locator(".board-scroll")
      .evaluate((el) => el.scrollWidth === el.clientWidth),
  ).toBe(true);
  expect(
    await page.locator(".shell").evaluate((el) => el.scrollHeight),
  ).toBeLessThanOrEqual(390);
  await page.screenshot({ path: "test-results/landscape.png" });
});

test("web fullscreen follows the browser fullscreen state", async ({
  page,
}) => {
  await page.goto("/Guitarbek/#/fretboard");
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
