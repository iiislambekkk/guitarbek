import { expect, test } from "@playwright/test";

test("runs a saved set with independent durations and manual timer transitions", async ({
  page,
}) => {
  await page.clock.install();
  await page.goto("/Guitarbek/#/training");
  await page.getByRole("button", { name: "Open exercise library" }).click();
  await page.getByRole("button", { name: "New exercise" }).click();
  await page.getByLabel("Name", { exact: true }).fill("Alternate picking");
  await page.getByLabel("Description").fill("Use a clean tone.");
  await page.getByRole("button", { name: "Save exercise" }).click();
  await page.getByRole("button", { name: "Sets", exact: true }).click();
  await page.getByRole("button", { name: "New set" }).click();
  await page.getByLabel("Set name").fill("Warm-up");
  const picker = page.getByLabel("Add exercise");
  await picker.selectOption({ label: "Alternate picking" });
  await picker.selectOption({ label: "Alternate picking" });
  await page.getByRole("button", { name: "Save set" }).click();

  await page.getByRole("button", { name: "Start workout" }).click();
  await page.getByLabel("1. Alternate picking (seconds)").fill("2");
  await page.getByLabel("2. Alternate picking (seconds)").fill("1");
  await page.getByRole("button", { name: "Prepare workout" }).click();
  await page.getByRole("button", { name: "Start timer" }).click();
  await page.getByRole("button", { name: "Pause timer" }).click();
  await page.clock.fastForward(5000);
  await expect(
    page.getByRole("button", { name: "Resume timer" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Resume timer" }).click();
  await page.clock.fastForward(2500);
  await expect(page.getByText("Time is up")).toBeVisible();
  await page.getByRole("button", { name: "Next exercise" }).click();
  await page.clock.fastForward(5000);
  await expect(page.getByRole("timer")).toHaveText("0:01");
  await page.getByRole("button", { name: "Start timer" }).click();
  await page.clock.fastForward(1500);
  await page.getByRole("button", { name: "Finish workout" }).click();

  await expect(page.getByText("2/2 completed")).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: "History", exact: true }).click();
  await expect(page.getByText("2/2 completed")).toBeVisible();
  await page.getByRole("button", { name: "Sets", exact: true }).click();
  await page.getByRole("button", { name: "Start workout" }).click();
  await expect(page.getByLabel("1. Alternate picking (seconds)")).toHaveValue(
    "60",
  );
  await expect(page.getByLabel("2. Alternate picking (seconds)")).toHaveValue(
    "60",
  );
});
