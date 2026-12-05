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
  const grid = page.locator(".pitch-panel");
  await expect(grid).toHaveCSS("animation-name", "tuner-grid-rise");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(grid).toHaveCSS("animation-name", "none");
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
    const played: number[] = [];
    const start = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function (when) {
      played.push(this.frequency.value);
      return start.call(this, when);
    };
    Object.assign(window, { played });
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
  await page.goto("/Guitarbek/#/home");
  await page.getByRole("link", { name: "Tuner" }).click();
  await expect(page.locator(".pitch-reading")).toContainText("E2");
  await expect(page.locator(".pitch-status")).toContainText("In tune");
  const marker = page.getByLabel("Pitch offset in cents");
  await expect(marker).toHaveText("0");
  const played = () =>
    page.evaluate(() => (window as Window & { played?: number[] }).played);
  await expect.poll(played).toContain(880);
  await expect
    .poll(async () =>
      (await played())?.some((hz) => Math.abs(hz - 1174.66) < 0.01),
    )
    .toBe(true);
  for (const cents of [-20, 20]) {
    await page.evaluate((offset) => {
      const tone = (window as Window & { testTone?: OscillatorNode }).testTone!;
      tone.frequency.value = 82.4069 * 2 ** (offset / 1200);
    }, cents);
    await expect(marker).toHaveText(cents > 0 ? `+${cents}` : String(cents));
    await expect(marker).toHaveAttribute("style", `left: ${50 + cents}%;`);
  }
  await page.getByRole("button", { name: /^Select tuning,/ }).click();
  const precision = page.getByRole("switch", {
    name: "Professional precision",
  });
  await expect(precision).toBeChecked();
  await page.getByText("Simple", { exact: true }).click();
  await expect(precision).not.toBeChecked();
  await page.getByRole("button", { name: "Close tuning picker" }).click();
  await expect(page.getByLabel("Pitch offset in ten-cent steps")).toHaveText(
    "+2",
  );
  await page.getByRole("button", { name: "String 6, E2" }).click();
  await expect(
    page.getByRole("button", { name: "String 6, E2" }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect
    .poll(
      async () =>
        (await played())?.filter((hz) => Math.abs(hz - 82.4069) < 0.01).length,
    )
    .toBe(2);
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
  await expect(
    picker.getByRole("button", { name: "Standard E", exact: true }),
  ).toBeHidden();
  await picker.locator("summary").filter({ hasText: /^Standard/ }).click();
  await expect(
    picker.getByRole("button", { name: "Standard E", exact: true }),
  ).toBeVisible();
  await picker.getByRole("searchbox").fill("7-string Drop A");
  await expect(picker.locator(".tuning-choice")).toHaveCount(1);
  await picker
    .getByRole("button", { name: "7-string Drop A", exact: true })
    .click();
  await expect(picker).toHaveCount(0);
  await expect(trigger).toBeFocused();
  const strings = page.getByRole("group", { name: "Target string" });
  await expect(strings.getByRole("button")).toHaveCount(7);
  await expect(page.locator(".tuner-headstock")).toHaveCount(0);
  await trigger.click();
  await picker.getByRole("button", { name: "Custom tuning" }).click();
  await page.getByLabel("Name", { exact: true }).fill("My bass");
  await page
    .getByRole("combobox", { name: "Number of strings" })
    .selectOption("4");
  const raise = picker.getByRole("button", { name: "Raise by one semitone" });
  await raise.click();
  await raise.click();
  await page.getByRole("button", { name: "Save tuning" }).click();
  await expect(picker).toHaveCount(0);
  await expect(
    strings.getByRole("button", { name: "String 4, B1" }),
  ).toBeVisible();
  await page.reload();
  await expect(trigger).toHaveAccessibleName("Select tuning, My bass");
  await trigger.click();
  await picker.getByText("My tunings", { exact: false }).click();
  await picker.getByRole("button", { name: "Edit My bass" }).click();
  await page.getByLabel("Name", { exact: true }).fill("Bass in A");
  const lower = picker.getByRole("button", { name: "Lower by one semitone" });
  await lower.click();
  await lower.click();
  await page.getByRole("button", { name: "Save tuning" }).click();
  await expect(
    strings.getByRole("button", { name: "String 4, A1" }),
  ).toBeVisible();
  await trigger.click();
  await picker.getByText("My tunings", { exact: false }).click();
  await picker.getByRole("button", { name: "Edit Bass in A" }).click();
  await picker.getByRole("button", { name: "Delete tuning" }).click();
  await expect(picker.locator(".tuning-choice")).toHaveCount(33);
});

test.describe("mobile tuner", () => {
  test.use({
    isMobile: true,
    hasTouch: true,
    viewport: { width: 390, height: 844 },
  });
  test("requests the microphone on entry with no start button", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator.mediaDevices, "getUserMedia", {
        value: async () => {
          document.documentElement.dataset.micRequested = "true";
          return new AudioContext().createMediaStreamDestination().stream;
        },
      });
    });
    await page.goto("/Guitarbek/#/home");
    await page.getByRole("link", { name: "Tuner" }).tap();
    await expect(page.locator("html")).toHaveAttribute(
      "data-mic-requested",
      "true",
    );
    await expect(
      page.getByRole("button", { name: "Start microphone" }),
    ).toHaveCount(0);
    const nav = page.getByRole("navigation", { name: "Main navigation" });
    const tabs = await nav.getByRole("link").evaluateAll((links) =>
      links.map((link) => {
        const { x, y, width } = link.getBoundingClientRect();
        return { x, y, width };
      }),
    );
    expect(tabs).toHaveLength(4);
    expect(tabs.map(({ width }) => width)).toEqual([97.5, 97.5, 97.5, 97.5]);
    expect(tabs.every(({ y }) => y === tabs[0].y)).toBe(true);
    await expect(nav.getByRole("link", { name: "Tuner" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    await page.setViewportSize({ width: 844, height: 390 });
    const landscape = await page.locator(".navigation").boundingBox();
    expect(landscape!.width).toBe(844);
    expect(landscape!.y + landscape!.height).toBe(390);
  });
});

test("favorites and selected tuning survive reload, with Chromatic outside groups", async ({
  page,
}) => {
  await page.goto("/Guitarbek/#/tuner");
  const trigger = page.getByRole("button", { name: /^Select tuning,/ });
  await trigger.click();
  const picker = page.getByRole("dialog");
  await expect(
    picker.getByRole("button", { name: "Chromatic", exact: true }),
  ).toBeVisible();
  await picker.locator("summary").filter({ hasText: /^Drop/ }).click();
  await picker
    .getByRole("button", { name: "Favorite Drop D", exact: true })
    .click();
  const favorites = picker.getByRole("region", { name: "Favorites" });
  await favorites.getByRole("button", { name: "Drop D", exact: true }).click();
  await expect(picker).toBeHidden();
  await page.reload();
  await expect(trigger).toHaveAccessibleName("Select tuning, Drop D");
  await trigger.click();
  await expect(
    favorites.getByRole("button", { name: "Drop D", exact: true }),
  ).toBeVisible();
  await favorites
    .getByRole("button", { name: "Favorite Drop D", exact: true })
    .click();
  await expect(favorites).toBeHidden();
  await picker.getByRole("button", { name: "Chromatic", exact: true }).click();
  await page.reload();
  await expect(trigger).toHaveAccessibleName("Select tuning, Chromatic");
});
