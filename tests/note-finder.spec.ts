import { expect, test } from "@playwright/test";
import { coordinates, pitchClass, positions } from "../src/shared/music";

test("find a named note in both answer modes and apply next-round settings", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Math.random = () => 0;
  });
  await page.goto("/Guitarbek/#/home");
  const practise = page.getByRole("navigation", { name: "Practise" });
  await expect(
    practise.getByRole("link", { name: /fretboard trainer/i }),
  ).toBeVisible();
  await practise.getByRole("link", { name: "Note Finder" }).click();
  await expect(
    page.getByRole("heading", { name: "Find every C", exact: true }),
  ).toBeVisible();
  await expect(page.locator(".spot.source")).toHaveCount(0);

  const answers = positions(24, true).filter((key) => pitchClass(key) === 0);
  await page.locator(`[data-position="${answers[0]}"]`).click();
  await page.getByRole("radio", { name: "Fret input" }).click();
  const fields = page.getByRole("textbox");
  await expect(fields.nth(0)).toHaveValue(String(coordinates(answers[0]).fret));
  await fields.nth(0).fill("25");
  await page.getByRole("button", { name: "Check", exact: true }).click();
  await expect(fields.nth(0)).toHaveAttribute("aria-invalid", "true");

  for (let string = 0; string < 6; string++) {
    await fields.nth(string).fill(
      answers
        .map(coordinates)
        .filter((answer) => answer.string === string)
        .map((answer) => answer.fret)
        .join(" ,  "),
    );
  }
  await page.getByRole("radio", { name: "Fretboard", exact: true }).click();
  await expect(page.locator(".spot.selected")).toHaveCount(answers.length);
  await page.getByRole("button", { name: "Check", exact: true }).click();
  await expect(page.getByRole("status")).toHaveText("Round complete");

  await page
    .getByRole("button", { name: "Training settings", exact: true })
    .click();
  await page
    .getByRole("checkbox", { name: "Include accidentals (sharps and flats)" })
    .click();
  await expect(
    page.getByRole("checkbox", {
      name: "Include accidentals (sharps and flats)",
    }),
  ).toBeChecked();
  await page.getByLabel("Fret count").selectOption("12");
  const openStrings = page.getByRole("checkbox", {
    name: "Include open strings",
  });
  await openStrings.click();
  await expect(openStrings).not.toBeChecked();
  await page.getByRole("button", { name: "Close training settings" }).click();
  await page.getByRole("button", { name: "Next" }).click();
  await expect(
    page.getByRole("heading", { name: /Find every C.+D/ }),
  ).toBeVisible();
  await expect(page.locator(".spot")).toHaveCount(72);
  await expect(page.locator(".spot.selected")).toHaveCount(0);
});

test("mobile web opens Note Finder fullscreen and restores orientation on exit", async ({
  browser,
}) => {
  const context = await browser.newContext({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 390, height: 844 },
  });
  try {
    const page = await context.newPage();
    await page.addInitScript(() => {
      Object.defineProperty(document, "fullscreenElement", {
        configurable: true,
        get: () =>
          document.documentElement.dataset.mockFullscreen === "on"
            ? document.documentElement
            : null,
      });
      HTMLElement.prototype.requestFullscreen = async function () {
        this.dataset.mockFullscreen = "on";
        document.dispatchEvent(new Event("fullscreenchange"));
      };
      document.exitFullscreen = async () => {
        delete document.documentElement.dataset.mockFullscreen;
        document.dispatchEvent(new Event("fullscreenchange"));
      };
      Object.defineProperties(screen.orientation, {
        lock: {
          value: async (orientation: string) => {
            document.documentElement.dataset.mockOrientation = orientation;
          },
        },
        unlock: {
          value: () => {
            delete document.documentElement.dataset.mockOrientation;
          },
        },
      });
    });
    await page.goto("/Guitarbek/#/home");
    await page.getByRole("link", { name: "Note Finder" }).tap();
    await expect(
      page.getByRole("button", { name: "Exit fullscreen" }),
    ).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute(
      "data-mock-orientation",
      "landscape",
    );
    await page.getByRole("link", { name: "Exit training" }).tap();
    await expect(page.locator("html")).not.toHaveAttribute(
      "data-mock-fullscreen",
      "on",
    );
    await expect(page.locator("html")).not.toHaveAttribute(
      "data-mock-orientation",
      "landscape",
    );
  } finally {
    await context.close();
  }
});
