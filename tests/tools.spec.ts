import { expect, test } from "@playwright/test";

test("decodes local audio and advances the playhead inside the loop region", async ({
  page,
}) => {
  await page.goto("/Guitarbek/#/tools/looper");
  const samples = 8000;
  const wav = Buffer.alloc(44 + samples * 2);
  wav.write("RIFF", 0);
  wav.writeUInt32LE(wav.length - 8, 4);
  wav.write("WAVEfmt ", 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(samples, 24);
  wav.writeUInt32LE(samples * 2, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write("data", 36);
  wav.writeUInt32LE(samples * 2, 40);
  await page
    .locator('input[type="file"]')
    .setInputFiles({ name: "loop.wav", mimeType: "audio/wav", buffer: wav });
  await expect(page.getByText("loop.wav")).toBeVisible();
  await page.getByLabel(/^A ·/).fill("0.2");
  await page.getByLabel(/^B ·/).fill("0.6");
  await page.getByRole("button", { name: "Play loop" }).click();
  const playhead = page.getByLabel("Playhead");
  await expect
    .poll(async () => Number(await playhead.inputValue()))
    .toBeGreaterThan(0.2);
  await expect
    .poll(async () => Number(await playhead.inputValue()))
    .toBeLessThan(0.6);
  await page.getByRole("button", { name: "Pause" }).click();
  await expect(page.getByRole("button", { name: "Play loop" })).toBeVisible();
});

test("maps chords and custom intervals across the whole fretboard in dark mode", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/Guitarbek/#/tools/explorer");
  await page.getByLabel("Root").selectOption("4");
  await page.getByLabel("Mode").selectOption("Chord");
  await page
    .getByRole("combobox", { name: "Chord", exact: true })
    .selectOption("Minor");
  const openE = page.getByRole("button", {
    name: "String 1, fret 0, E4",
    exact: true,
  });
  await expect(openE).toHaveText("E");
  await page.getByLabel("Labels").selectOption("Degrees");
  await expect(openE).toHaveText("1");
  await expect(
    page.getByRole("button", { name: "String 1, fret 24, E6", exact: true }),
  ).toHaveText("1");
  await page.getByLabel("Mode").selectOption("Intervals");
  await page.getByRole("button", { name: "♭3", exact: true }).click();
  await page
    .getByRole("button", { name: "String 1, fret 3, G4", exact: true })
    .click();
  await expect(page.getByRole("status")).toHaveText("G4 · Fret 3 · Degree ♭3");
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
    .toBe(390);
});
