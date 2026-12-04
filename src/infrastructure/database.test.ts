import "fake-indexeddb/auto";
import Dexie from "dexie";
import { expect, it } from "vitest";
import { exportData, importData, IndexedRepository, initial } from "./database";
import { start, transition } from "../features/fretboard-trainer/model";
it("initializes, persists settings and attempts, restores active rounds, and rejects stale completion writes", async () => {
  const name = crypto.randomUUID();
  const first = new IndexedRepository(name);
  const state = await first.load();
  const settings = { ...state.settings, theme: "dark" as const };
  const active = transition(start(settings), { type: "check" });
  await first.save({ ...state, revision: 1, settings, current: active }, 0);
  const second = new IndexedRepository(name);
  const loaded = await second.load();
  expect(loaded.current).toEqual(active);
  expect(loaded.settings.theme).toBe("dark");
  const final = transition(active, { type: "surrender" });
  await second.save(
    { ...loaded, revision: 2, current: final, history: [final] },
    1,
  );
  await expect(
    first.save({ ...loaded, revision: 2, history: [final, final] }, 1),
  ).rejects.toThrow("another window");
  expect(
    importData(await second.load(), exportData(await second.load())).history,
  ).toEqual([final]);
  expect(
    importData(initial(), exportData(await second.load())).history,
  ).toEqual([final]);
  expect(() => importData(initial(), '{"version":2}')).toThrow();
  first.db.close();
  await second.db.delete();
});
it("fills new preferences when upgrading an existing v1 database", async () => {
  const name = crypto.randomUUID();
  const legacy = new Dexie(name);
  legacy.version(1).stores({ state: "id" });
  await legacy
    .table("state")
    .put({ id: "app", value: { ...initial(), settings: { theme: "dark" } } });
  legacy.close();
  const migrated = new IndexedRepository(name);
  expect((await migrated.load()).settings).toMatchObject({
    theme: "dark",
    reduceMotion: false,
    frets: 24,
  });
  await migrated.db.delete();
});
