import { expect, test } from "@playwright/test";

test("practises both directions and saves settings and answers", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Math.random = () => 0;
  });
  await page.goto("/Guitarbek/#/home");
  await page
    .getByRole("navigation", { name: "Practise" })
    .getByRole("link", { name: "Note Steps" })
    .click();
  await expect(
    page.getByRole("heading", { name: "From F, go down 1 fret" }),
  ).toBeVisible();
  await page.setViewportSize({ width: 375, height: 667 });
  const check = page.getByRole("button", { name: "Check", exact: true });
  await expect(check).toBeInViewport();
  await expect(check).toBeDisabled();
  const choices = page.getByRole("group", { name: "Choose a note" });
  await choices.getByRole("button", { name: "E", exact: true }).click();
  await check.click();
  await expect(page.getByRole("status")).toHaveText("Correct!");
  await expect(page.getByText("F → E", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Training settings" }).click();
  await page.getByRole("combobox", { name: "Direction" }).selectOption("up");
  await page.getByRole("combobox", { name: "Maximum steps" }).selectOption("1");
  await page.getByRole("button", { name: "Close training settings" }).click();
  await page.getByRole("button", { name: "Next" }).click();
  await expect(
    page.getByRole("heading", { name: "From E, go up 1 fret" }),
  ).toBeVisible();
  await page.getByRole("radio", { name: "Text", exact: true }).click();
  await choices.getByRole("button", { name: "E", exact: true }).click();
  await check.click();
  await expect(page.getByRole("status")).toHaveText("Answer: F");
  await expect(page.getByText("E → F", { exact: true })).toBeVisible();
  await expect(page.getByText("1/2 all time")).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "From E, go up 1 fret" }),
  ).toBeVisible();
  await expect(
    page.getByRole("radio", { name: "Text", exact: true }),
  ).toBeChecked();
  await expect(page.getByText("1/2 all time")).toBeVisible();
});
