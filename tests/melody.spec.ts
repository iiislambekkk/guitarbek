import { expect, test } from "@playwright/test";

test("replays a round, checks notes by position, and reveals the solution", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/Guitarbek/#/home");
  await page.getByRole("link", { name: "Melody by Ear" }).click();
  await page
    .getByRole("combobox", { name: "Key" })
    .selectOption({ label: "F♯ major" });
  await expect(
    page.getByRole("button", { name: "E♯5", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Play melody" }).click();
  await page.getByRole("button", { name: "Play slowly" }).click();

  const check = page.getByRole("button", { name: "Check answer" });
  await expect(check).toBeDisabled();
  for (let index = 0; index < 8; index++) {
    await page.getByRole("button", { name: "F♯4", exact: true }).click();
  }
  await check.click();
  await expect(page.getByRole("status")).toContainText("Revisit the notes");
  await expect(
    page.getByRole("button", { name: /incorrect/ }).first(),
  ).toBeVisible();
  await page.getByRole("button", { name: /^Slot 2,/ }).click();
  await page.getByRole("button", { name: "G♯4", exact: true }).click();
  await expect(page.getByRole("button", { name: "Slot 2, G♯4" })).toBeVisible();

  await page.getByRole("button", { name: "Give up" }).click();
  await expect(page.getByRole("status")).toHaveText("Solution revealed.");
  await expect(page.getByRole("button", { name: /^Slot .*empty/ })).toHaveCount(
    0,
  );
  await page.getByRole("button", { name: "New melody" }).click();
  await expect(page.getByRole("button", { name: /^Slot .*empty/ })).toHaveCount(
    8,
  );
  await expect(page.getByRole("combobox", { name: "Key" })).toHaveValue("6");
  await page.reload();
  const history = page.getByRole("region", { name: "History" });
  await expect(history.getByRole("listitem")).toHaveCount(3);
  await expect(history).toContainText("F♯ major · Revealed");
  await expect(page.getByRole("combobox", { name: "Key" })).toHaveValue("6");
  await expect(
    history
      .getByRole("listitem")
      .filter({ hasText: "Revealed" })
      .locator("span"),
  ).toHaveText("8 notes");
  await history.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("button", { name: /^Slot .*empty/ })).toHaveCount(
    8,
  );
  await expect(history.getByRole("listitem")).toHaveCount(3);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );
});

test("keeps generated melodies and unfinished answers after leaving", async ({
  page,
}) => {
  await page.goto("/Guitarbek/#/tools/melody");
  await page.getByRole("button", { name: "C4", exact: true }).click();
  await page
    .getByRole("combobox", { name: "Key" })
    .selectOption({ label: "D major" });
  await page.getByRole("link", { name: "Back to Home" }).click();
  await page.reload();
  await page.getByRole("link", { name: "Melody by Ear" }).click();
  await expect(page.getByRole("combobox", { name: "Key" })).toHaveValue("2");
  const history = page.getByRole("region", { name: "History" });
  await expect(history.getByRole("listitem")).toHaveCount(2);
  await expect(history.getByRole("listitem").first()).toContainText(
    "D major · Unfinished",
  );
  await history.getByRole("button", { name: "Resume" }).click();
  await expect(page.getByRole("combobox", { name: "Key" })).toHaveValue("0");
  await expect(page.getByRole("button", { name: "Slot 1, C4" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: "Slot 1, C4" })).toBeVisible();
});

test("sets, checks and edits a later slot in a custom-length round", async ({
  page,
}) => {
  await page.goto("/Guitarbek/#/tools/melody");
  await page
    .getByRole("combobox", { name: "Number of notes" })
    .selectOption("4");
  await expect(page.getByRole("button", { name: /^Slot / })).toHaveCount(4);
  await page.getByRole("button", { name: "Slot 4, empty" }).click();
  await page.getByRole("button", { name: "D4", exact: true }).click();
  await page.getByRole("button", { name: "Check note 4" }).click();
  await expect(
    page.getByRole("button", { name: "Slot 4, D4, incorrect", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: /^Slot .*empty$/ }),
  ).toHaveCount(3);
  await page.getByRole("button", { name: "C4", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Slot 4, C4", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("combobox", { name: "Number of notes" })
    .selectOption("12");
  await expect(page.getByRole("button", { name: /^Slot / })).toHaveCount(12);
  await page.getByRole("button", { name: "Resume" }).first().click();
  await expect(
    page.getByRole("button", { name: "Slot 4, C4", exact: true }),
  ).toBeVisible();
});
