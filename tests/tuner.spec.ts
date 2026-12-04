import { expect, test } from "@playwright/test";

test("tuner controls use the app palette in light and dark mode", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/Guitarbek/#/tuner");
  const trigger = page.getByRole("button", { name: /^Select tuning,/ });
  const headstock = page.locator(".tuner-headstock");
  await expect(headstock).toBeVisible();
  await expect(headstock).toHaveJSProperty("naturalWidth", 480);
  await expect(trigger).toHaveCSS("background-color", "rgb(255, 255, 255)");
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(trigger).toHaveCSS("background-color", "rgb(32, 41, 35)");
  await page.getByRole("link", { name: "Settings" }).click();
  await page.getByRole("combobox", { name: "Theme" }).selectOption("light");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await page.getByRole("link", { name: "Tuner" }).click();
  await expect(trigger).toHaveCSS("background-color", "rgb(255, 255, 255)");
});

test("tuner reads a microphone signal and releases the track on navigation", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator.mediaDevices, "getUserMedia", {
      value: async () => {
        const context = new AudioContext();
        const destination = context.createMediaStreamDestination();
        const tone = context.createOscillator();
        tone.frequency.value = 82.4069;
        tone.connect(destination);
        tone.start();
        await context.resume();
        Object.assign(window, {
          testTrack: destination.stream.getAudioTracks()[0],
          testTone: tone,
        });
        return destination.stream;
      },
    });
  });
  await page.goto("/Guitarbek/#/tuner");
  await page.getByRole("button", { name: "Start microphone" }).click();
  await expect(page.locator(".pitch-reading")).toContainText("E2");
  await expect(page.locator(".pitch-status")).toContainText("In tune");
  const marker = page.getByLabel("Pitch offset in cents");
  await expect(marker).toHaveText("0");
  for (const cents of [-20, 20]) {
    await page.evaluate((offset) => {
      const tone = (window as Window & { testTone?: OscillatorNode }).testTone!;
      tone.frequency.value = 82.4069 * 2 ** (offset / 1200);
    }, cents);
    await expect(marker).toHaveText(cents > 0 ? `+${cents}` : String(cents));
    await expect(marker).toHaveAttribute("style", `left: ${50 + cents}%;`);
  }
  await page.getByRole("button", { name: "String 6, E2" }).click();
  await expect(
    page.getByRole("button", { name: "String 6, E2" }),
  ).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("link", { name: "Home" }).click();
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          (window as Window & { testTrack?: MediaStreamTrack }).testTrack
            ?.readyState,
      ),
    )
    .toBe("ended");
});

test("custom tunings can be created, reloaded, edited and deleted", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/Guitarbek/#/tuner");
  const trigger = page.getByRole("button", { name: /^Select tuning,/ });
  const picker = page.locator("#tuning-picker");
  await trigger.click();
  await expect(picker).toBeVisible();
  expect(await picker.boundingBox()).toEqual({
    x: 0,
    y: 0,
    width: 390,
    height: 844,
  });
  await expect(picker.locator(".tuning-choice")).toHaveCount(33);
  await picker.getByRole("searchbox").fill("7-string Drop A");
  await expect(picker.locator(".tuning-choice")).toHaveCount(1);
  await picker.getByRole("button", { name: "7-string Drop A" }).click();
  await expect(picker).toHaveCount(0);
  await expect(trigger).toBeFocused();
  const strings = page.getByRole("group", { name: "Target string" });
  await expect(strings.getByRole("button")).toHaveCount(7);
  await expect(page.locator(".tuner-headstock")).toHaveCount(0);
  await trigger.click();
  await picker.getByRole("button", { name: "Custom tuning" }).click();
  await page.getByLabel("Name", { exact: true }).fill("My bass");
  await page.getByLabel("String notes").fill("D1 A1 D2 X2");
  await page.getByRole("button", { name: "Save tuning" }).click();
  await expect(page.getByRole("alert")).toContainText("valid notes");
  await page.getByLabel("String notes").fill("D1 A1 D2 G2");
  await page.getByRole("button", { name: "Save tuning" }).click();
  await expect(picker).toHaveCount(0);
  await expect(
    strings.getByRole("button", { name: "String 4, D1" }),
  ).toBeVisible();
  await page.reload();
  await trigger.click();
  await picker.getByRole("button", { name: "Edit My bass" }).click();
  await page.getByLabel("Name", { exact: true }).fill("Bass Drop C");
  await page.getByLabel("String notes").fill("C1 G1 C2 F2");
  await page.getByRole("button", { name: "Save tuning" }).click();
  await expect(
    strings.getByRole("button", { name: "String 4, C1" }),
  ).toBeVisible();
  await trigger.click();
  await picker.getByRole("button", { name: "Edit Bass Drop C" }).click();
  await picker.getByRole("button", { name: "Delete tuning" }).click();
  await expect(picker.locator(".tuning-choice")).toHaveCount(33);
});
