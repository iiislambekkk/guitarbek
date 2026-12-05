import { expect, test } from "@playwright/test";

test("opens the saved startup page when no route is specified", async ({
  page,
  context,
}) => {
  await page.goto("/Guitarbek/");
  await expect(page).toHaveURL(/#\/home$/);
  await page.getByRole("link", { name: "Settings" }).click();
  const startupPage = page.getByLabel("Startup page");
  await startupPage.selectOption("tuner");
  await expect(startupPage).toHaveValue("tuner");
  await expect(startupPage).toBeEnabled();
  await expect(page).toHaveURL(/#\/settings$/);

  const reopened = await context.newPage();
  await reopened.goto("/Guitarbek/");
  await expect(reopened).toHaveURL(/#\/tuner$/);
  await reopened.goto("/Guitarbek/#/progress");
  await expect(reopened).toHaveURL(/#\/fretboard$/);
  await expect(reopened.getByRole("button", { name: "Progress" })).toBeVisible();
  await expect(reopened.getByRole("link", { name: "Progress" })).toHaveCount(0);
});
