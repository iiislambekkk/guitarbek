import { expect, test } from "@playwright/test";

test("saves multiple songs under one favorite BPM and restores the tempo", async ({
  page,
}) => {
  await page.goto("/Guitarbek/#/tools/metronome");
  const bpm = page.getByRole("textbox", { name: "BPM", exact: true });
  const favorites = page.getByRole("button", {
    name: "Favorites",
    exact: true,
  });
  await bpm.fill("128");
  await favorites.click();
  const dialog = page.getByRole("dialog");
  const titles = dialog.getByLabel("Song titles (one per line)");
  await titles.fill("First song\nSecond song");
  await dialog.getByRole("button", { name: "Save at 128 BPM" }).click();
  await titles.fill("Second song\nThird song");
  await dialog.getByRole("button", { name: "Save at 128 BPM" }).click();
  await dialog.getByRole("button", { name: "Close settings" }).click();
  await bpm.fill("90");
  await page.reload();
  await expect(bpm).toHaveValue("90");
  await favorites.click();
  await expect(dialog.getByRole("listitem").locator("span")).toHaveText([
    "First song",
    "Second song",
    "Third song",
  ]);
  await dialog.getByRole("button", { name: "Edit First song" }).click();
  await dialog
    .getByRole("textbox", { name: "Song title", exact: true })
    .fill("Renamed song");
  await dialog.getByRole("spinbutton", { name: "Song BPM" }).fill("140");
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  page.once("dialog", (confirmation) => confirmation.accept());
  await dialog.getByRole("button", { name: "Delete Second song" }).click();
  await expect(dialog.getByRole("listitem").locator("span")).toHaveText([
    "Third song",
    "Renamed song",
  ]);
  const newGroup = dialog.locator("section").filter({
    has: page.getByRole("button", { name: "140 BPM", exact: true }),
  });
  await expect(newGroup.getByRole("listitem")).toContainText("Renamed song");
  await newGroup.getByRole("button", { name: "140 BPM", exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(bpm).toHaveValue("140");
});

test("moves the BPM wheel one beat at a time during playback", async ({
  page,
}) => {
  await page.goto("/Guitarbek/#/tools/metronome");
  await page.getByRole("button", { name: "Start", exact: true }).click();
  const wheel = page.getByRole("spinbutton", { name: "BPM wheel" });
  await wheel.hover();
  await page.mouse.wheel(0, 120);
  await expect(wheel).toHaveAttribute("aria-valuenow", "101");
  await wheel.press("ArrowLeft");
  await expect(wheel).toHaveAttribute("aria-valuenow", "100");
  await expect(
    page.getByRole("button", { name: "Stop", exact: true }),
  ).toBeVisible();
});

test("fits all three BPM digits across viewport sizes", async ({ page }) => {
  await page.goto("/Guitarbek/#/tools/metronome");
  const bpm = page.getByRole("textbox", { name: "BPM", exact: true });
  await bpm.fill("400");
  for (const [width, height] of [
    [320, 700],
    [480, 320],
    [1280, 800],
  ]) {
    await page.setViewportSize({ width, height });
    expect(
      await bpm.evaluate((node: HTMLInputElement) => {
        const style = getComputedStyle(node);
        const canvas = document.createElement("canvas").getContext("2d")!;
        canvas.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
        return (
          node.clientWidth -
          parseFloat(style.paddingLeft) -
          parseFloat(style.paddingRight) -
          canvas.measureText(node.value).width
        );
      }),
    ).toBeGreaterThan(0);
  }
});

test("opens each tool on its own screen and returns to Home", async ({
  page,
}) => {
  await page.goto("/Guitarbek/#/tools");
  await expect(page).toHaveURL(/#\/home$/);
  await expect(page.getByRole("heading", { name: "Practise" })).toBeVisible();
  await expect(
    page
      .getByRole("navigation", { name: "Main navigation" })
      .getByRole("link", { name: "Tools" }),
  ).toHaveCount(0);
  for (const title of ["Metronome", "Audio Looper", "Fretboard Explorer"]) {
    await expect(page.getByRole("heading", { name: "Tools" })).toBeVisible();
    await page.getByRole("link", { name: title, exact: true }).click();
    await expect(
      page.getByRole("heading", { name: title, exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("navigation", { name: "Main navigation" }),
    ).toBeHidden();
    await page.getByRole("link", { name: "Back to Home" }).click();
    await expect(page).toHaveURL(/#\/home$/);
  }
});

test("schedules real Web Audio clicks, changes tempo live and stops scheduling immediately", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const starts: number[] = [];
    Object.assign(window, { clickStarts: starts });
    const fn = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (
      ...args: Parameters<typeof fn>
    ) {
      starts.push(args[0] ?? 0);
      fn.apply(this, args);
    };
  });
  await page.goto("/Guitarbek/#/tools/metronome");
  const times = () =>
    page.evaluate(
      () => (window as unknown as { clickStarts: number[] }).clickStarts,
    );
  const bpm = page.getByLabel("BPM", { exact: true });
  await bpm.fill("120");
  await page.getByLabel("Time signature").selectOption("5/8");
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await expect(page.locator('.metro-beats [data-active="true"]')).toBeVisible();
  await expect
    .poll(async () => (await times()).length)
    .toBeGreaterThanOrEqual(3);
  const first = await times();
  expect(first[1] - first[0]).toBeCloseTo(0.25, 6);
  await bpm.fill("240");
  await expect
    .poll(async () => (await times()).length)
    .toBeGreaterThanOrEqual(first.length + 4);
  const faster = await times();
  expect(faster.at(-1)! - faster.at(-2)!).toBeCloseTo(0.125, 6);
  expect(faster.every((time, i) => !i || time > faster[i - 1])).toBe(true);
  await page.getByLabel("Time signature").selectOption("3/4");
  await page
    .getByRole("combobox", { name: "Subdivision", exact: true })
    .selectOption("3");
  await page.getByLabel("Master volume", { exact: true }).fill("49");
  await expect(
    page.getByRole("button", { name: "Stop", exact: true }),
  ).toBeVisible();
  await expect
    .poll(async () => {
      const updated = await times();
      return updated.at(-1)! - updated.at(-2)!;
    })
    .toBeCloseTo(0.25 / 3, 6);
  await page.getByRole("button", { name: "Beat 1, Strong" }).click();
  await expect(
    page.getByRole("button", { name: "Beat 1, Medium" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Stop", exact: true }).click();
  await expect(page.locator('.metro-beats [data-active="true"]')).toHaveCount(
    0,
  );
  const stopped = await times();
  await page.waitForTimeout(300);
  expect(await times()).toEqual(stopped);
});

test("allows custom meter, held tempo buttons and browser fullscreen", async ({
  page,
}) => {
  await page.goto("/Guitarbek/#/tools/metronome");
  const bpm = page.getByLabel("BPM", { exact: true });
  const plus = page.getByRole("button", { name: "Increase tempo" });
  await plus.hover();
  await page.mouse.down();
  await expect
    .poll(async () => Number(await bpm.inputValue()))
    .toBeGreaterThan(103);
  await page.mouse.up();
  const held = await bpm.inputValue();
  await page
    .getByRole("combobox", { name: "Time signature" })
    .selectOption("custom");
  await page.getByRole("combobox", { name: "Numerator" }).selectOption("11");
  await page.getByRole("combobox", { name: "Denominator" }).selectOption("32");
  await expect(
    page.getByRole("button", { name: "Beat 11, Regular" }),
  ).toBeVisible();
  await expect(bpm).toHaveValue(held);
  await page.getByRole("button", { name: "Enter fullscreen" }).click();
  await expect
    .poll(() => page.evaluate(() => Boolean(document.fullscreenElement)))
    .toBe(true);
  await page.getByRole("link", { name: "Back to Home" }).click();
  await expect
    .poll(() => page.evaluate(() => Boolean(document.fullscreenElement)))
    .toBe(false);
});

test("preserves named presets and restores the last configuration without starting", async ({
  page,
}) => {
  await page.goto("/Guitarbek/#/tools/metronome");
  const bpm = page.getByLabel("BPM", { exact: true });
  await bpm.fill("142");
  await page.getByLabel("Time signature").selectOption("7/8");
  await page.getByText("Meter & grouping", { exact: true }).click();
  await page.getByLabel("Grouping", { exact: true }).fill("2+2+3");
  await page.getByLabel("Grouping", { exact: true }).press("Enter");
  await expect(
    page.getByRole("button", { name: "Beat 5, Medium" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Metronome settings" }).click();
  await page.getByRole("button", { name: "Mixed meter", exact: true }).click();
  await page.getByLabel("Use mixed-meter sequence").check();
  await page.getByRole("button", { name: "Add meter" }).click();
  await page.getByText("Meter 2 · 7/8 × 1", { exact: true }).click();
  await page
    .getByRole("combobox", { name: "Measures", exact: true })
    .selectOption("2");
  await page.getByRole("button", { name: "Duplicate" }).click();
  await page.getByRole("button", { name: "Close settings" }).click();
  await page.getByRole("button", { name: "Metronome settings" }).click();
  await page.getByRole("button", { name: "Presets", exact: true }).click();
  await page.getByLabel("Preset name").fill("Odd meters");
  await page.getByRole("button", { name: "Save new" }).click();
  await page.getByLabel("Preset name").fill("Odd meter loop");
  await page.getByRole("button", { name: "Rename" }).click();
  await page.getByRole("button", { name: "Close settings" }).click();
  await bpm.fill("200");
  await bpm.press("Enter");
  await expect
    .poll(() =>
      page.evaluate(async () => {
        const open = indexedDB.open("guitarbek");
        const db = await new Promise<IDBDatabase>((resolve, reject) => {
          open.onsuccess = () => resolve(open.result);
          open.onerror = () => reject(open.error);
        });
        const read = db.transaction("state").objectStore("state").get("app");
        return new Promise<number>((resolve, reject) => {
          read.onsuccess = () => {
            db.close();
            resolve(read.result?.value.metronome?.last.bpm);
          };
          read.onerror = () => {
            db.close();
            reject(read.error);
          };
        });
      }),
    )
    .toBe(200);
  await page.reload();
  await expect(bpm).toHaveValue("200");
  await expect(
    page.getByRole("button", { name: "Start", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Metronome settings" }).click();
  await page.getByRole("button", { name: "Presets", exact: true }).click();
  await page
    .getByLabel("Saved preset")
    .selectOption({ label: "Odd meter loop" });
  await page.getByRole("button", { name: "Load", exact: true }).click();
  await expect(bpm).toHaveValue("142");
  await expect(page.getByText("Meter 1/3", { exact: true })).toBeVisible();
});

test("keeps the tempo and playback controls visible in mobile portrait and landscape", async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/Guitarbek/#/tools/metronome");
  const start = page.getByRole("button", { name: "Start", exact: true });
  await expect(start).toBeInViewport();
  await page.screenshot({ path: info.outputPath("metronome-portrait.png") });
  await page.emulateMedia({ colorScheme: "dark" });
  await page.setViewportSize({ width: 844, height: 390 });
  await expect(start).toBeInViewport();
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
    .toBe(844);
  await page.screenshot({ path: info.outputPath("metronome-landscape.png") });
  await page.getByRole("button", { name: "Metronome settings" }).click();
  await expect(page.getByRole("dialog", { name: "Sound" })).toBeVisible();
  await page.getByLabel("Click sound").selectOption("Woodblock");
  await page.getByRole("button", { name: "Preview" }).click();
  await expect(page.getByRole("alert")).toHaveCount(0);
});
