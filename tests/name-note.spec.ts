import { expect, test } from "@playwright/test";

test("names a position on the fretboard and in text", async ({ page }) => {
  await page.addInitScript(() => {
    Math.random = () => 0;
  });
  await page.goto("/Guitarbek/#/home");
  await page
    .getByRole("navigation", { name: "Practise" })
    .getByRole("link", { name: "Name the Note" })
    .click();

  await expect(page.locator(".spot.source")).toHaveAttribute(
    "data-position",
    "0",
  );
  const wheel = page.getByRole("listbox", { name: "Choose a note" });
  await expect(wheel.getByRole("option")).toHaveCount(7);
  const bounds = await page.locator(".name-note-stage").boundingBox();
  const wheelBounds = await wheel.boundingBox();
  expect(wheelBounds!.x).toBeGreaterThan(bounds!.x + bounds!.width);
  await page.setViewportSize({ width: 375, height: 667 });
  const check = page.getByRole("button", { name: "Check", exact: true });
  await expect(check).toBeInViewport({ ratio: 1 });
  expect(
    await page.evaluate(() => document.documentElement.scrollHeight),
  ).toBeLessThanOrEqual(667);
  await page.getByRole("radio", { name: "Text", exact: true }).click();
  await expect(page.getByText("String 1", { exact: true })).toBeVisible();
  await expect(page.getByText("Fret 0", { exact: true })).toBeVisible();
  await expect(page.locator(".spot")).toHaveCount(0);
  await wheel.focus();
  await wheel.press("ArrowDown");
  await wheel.press("ArrowDown");
  await expect(
    wheel.getByRole("option", { name: "E", exact: true }),
  ).toHaveAttribute("aria-selected", "true");
  await check.click();
  await expect(page.getByRole("status")).toHaveText("Correct!");

  await page.getByRole("button", { name: "Training settings" }).click();
  const accidentals = page.getByRole("checkbox", {
    name: "Include accidentals (sharps and flats)",
  });
  await accidentals.click();
  await expect(accidentals).toBeChecked();
  await page.getByRole("button", { name: "Close training settings" }).click();
  await page.getByRole("button", { name: "Next" }).click();

  await expect(page.getByText("Fret 1", { exact: true })).toBeVisible();
  await expect(wheel.getByRole("option")).toHaveCount(12);
  await expect(page.getByRole("button", { name: "Skip" })).toBeInViewport();
  await wheel.focus();
  await wheel.press("End");
  await expect(
    wheel.getByRole("option", { name: "B", exact: true }),
  ).toHaveAttribute("aria-selected", "true");
  await check.click();
  await expect(page.getByRole("status")).toHaveText("Answer: F");
  await expect(page.getByText("1/2", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByRole("button", { name: "Skip" }).click();
  await expect(page.getByText("Question 4")).toBeVisible();
  await expect(page.getByText("1/2", { exact: true })).toBeVisible();
});
