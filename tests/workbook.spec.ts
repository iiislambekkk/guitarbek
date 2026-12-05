import { devices, expect, test } from "@playwright/test";

test("corrects a diagram and resumes a completed exercise after reload", async ({
  page,
}) => {
  await page.goto("/Guitarbek/#/home");
  await page.getByRole("link", { name: "Fretboard Workbook" }).click();
  await expect(
    page.getByRole("heading", { name: "Fretboard Workbook" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Start course" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Diagrams, Frets, and Strings",
  );
  await expect(
    page.getByLabel("Theory").getByText("fret wires", { exact: true }),
  ).toBeVisible();
  await expect(page.getByLabel("Exercise", { exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(page.getByLabel("Theory")).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Check answer", exact: true }),
  ).toBeDisabled();
  const exercise = page.locator(".wb-exercise");
  const wrong = exercise.getByRole("button", {
    name: "String 4, fret 6",
    exact: true,
  });
  await wrong.click();
  await exercise.getByRole("button", { name: "Check answer" }).click();
  await expect(exercise.getByRole("status")).toContainText(
    "1 marked position needs correction",
  );
  await exercise.getByRole("button", { name: "Reset" }).click();
  await exercise
    .getByRole("button", { name: "String 4, fret 7", exact: true })
    .click();
  await exercise.getByRole("button", { name: "Check answer" }).click();
  await expect(exercise.getByRole("status")).toContainText("Exercise complete");
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Continue", exact: true }),
  ).toBeEnabled();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Name the open strings" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Workbook", exact: true }).click();
  expect(
    await page
      .getByLabel("Chapter 01 progress")
      .evaluate((element: HTMLProgressElement) => element.value),
  ).toBeGreaterThan(0);
  await page.getByRole("link", { name: "Continue learning" }).click();
  await expect(
    page.getByRole("heading", { name: "Name the open strings" }),
  ).toBeVisible();
});

test("checks both accidental names and the fret when spelling backward", async ({
  page,
}) => {
  await page.goto("/Guitarbek/#/workbook/03/add-accidentals--string-5");
  const exercise = page.locator(".wb-exercise");
  const check = exercise.getByRole("button", { name: "Check answer" });
  const feedback = exercise.getByRole("status");
  const answer = (name: string) =>
    exercise.getByRole("button", { name, exact: true }).click();
  await answer("A♯");
  await check.click();
  await expect(feedback).toContainText("Now choose the flat name");
  await answer("D♭");
  await check.click();
  await expect(feedback).toContainText("Try again");
  await answer("B♭");
  await check.click();
  await expect(feedback).toContainText("Continue to the next");

  await page.goto("/Guitarbek/#/workbook/03/spell-backward--string-5");
  await answer("A");
  await check.click();
  await expect(
    exercise.getByText("Tap the next natural position"),
  ).toBeVisible();
  await exercise
    .getByRole("button", { name: "String 5, fret 11", exact: true })
    .click();
  await answer("G");
  await check.click();
  await expect(feedback).toContainText("Check your fret position");
  await exercise
    .getByRole("button", { name: "String 5, fret 10", exact: true })
    .click();
  await check.click();
  await expect(
    exercise.getByRole("button", { name: "String 5, fret 10, G", exact: true }),
  ).toBeVisible();
});

test("free training generates another round and returns to the same exercise", async ({
  page,
}) => {
  await page.goto("/Guitarbek/#/workbook/01/read-the-neck--read-roman");
  await page
    .getByRole("button", { name: "String 4, fret 6", exact: true })
    .click();
  await page.getByRole("button", { name: "Train", exact: true }).click();
  const prompt = page.locator(".wb-prompt:visible");
  const firstRound = await prompt.innerText();
  await expect(page.getByText("Training · Round 1")).toBeVisible();
  await page.getByRole("button", { name: "Skip round" }).click();
  await expect(page.getByText("Training · Round 2")).toBeVisible();
  await expect(prompt).not.toHaveText(firstRound);
  await page.getByRole("button", { name: "Back to exercise" }).click();
  await expect(prompt).toContainText("Place your index finger");
  await expect(
    page.getByRole("button", { name: /String 4, fret 6/ }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(
    page.getByRole("button", { name: "Check answer", exact: true }),
  ).toBeEnabled();
});

test.describe("touch-sized Android viewport", () => {
  const pixel = devices["Pixel 7"];
  test.use({
    viewport: pixel.viewport,
    userAgent: pixel.userAgent,
    deviceScaleFactor: pixel.deviceScaleFactor,
    isMobile: true,
    hasTouch: true,
  });

  test("transposes shared shapes and links guitar distances to piano keys", async ({
    page,
  }) => {
    await page.goto("/Guitarbek/#/workbook/02/root-map");
    await page.getByLabel("Root note").selectOption("7");
    await page.locator(".wb-patterns button").first().tap();
    await expect(page.locator(".wb-cell.shared")).toHaveCount(2);
    await expect(page.locator(".wb-board-scroll")).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(await page.evaluate(() => window.innerWidth));

    await page.goto("/Guitarbek/#/workbook/03/step-sizes");
    const continueButton = page.getByRole("button", {
      name: "Continue",
      exact: true,
    });
    await expect(continueButton).toBeInViewport();
    await expect(
      page.getByRole("navigation", { name: "Main navigation" }),
    ).toBeHidden();
    const piano = page.getByRole("group", { name: /Piano keyboard/ });
    await piano.getByRole("button", { name: "E", exact: true }).tap();
    await piano.getByRole("button", { name: "F", exact: true }).tap();
    await expect(
      page.getByRole("status").filter({ hasText: "1 half step" }),
    ).toBeVisible();
    await expect(page.locator(".wb-example .wb-cell.target")).toHaveAttribute(
      "aria-label",
      /String 5, fret 8/,
    );
    await expect(continueButton).toBeInViewport();
  });
});
