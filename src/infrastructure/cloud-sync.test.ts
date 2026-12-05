import "fake-indexeddb/auto";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { expect, it, vi } from "vitest";
import worker from "../../worker/index";
import { useStore } from "../app/store";
import { start, transition } from "../features/fretboard-trainer/model";
import { defaultConfig } from "../features/tools/metronome-model";
import { loadTraining, practiceStorageKey } from "../features/training/storage";
import {
  progressKey,
  readWorkbookProgress,
} from "../features/fretboard-workbook/progress";
import { emptyCloudData } from "./cloud-data";
import {
  connectCloud,
  disconnectCloud,
  runCloudSync,
  useCloudSync,
} from "./cloud-sync";
import { initial } from "./database";

it("syncs both devices through SQLite, preserves active sessions, and propagates deletion", async () => {
  const sqlite = new DatabaseSync(":memory:");
  sqlite.exec(
    readFileSync(
      new URL("../../worker/migrations/0001_rounds.sql", import.meta.url),
      "utf8",
    ),
  );
  sqlite.exec(
    readFileSync(
      new URL("../../worker/migrations/0002_app_state.sql", import.meta.url),
      "utf8",
    ),
  );
  const env = {
    SYNC_KEY: "a".repeat(64),
    DB: {
      prepare(sql: string) {
        const statement = sqlite.prepare(sql);
        const bound = (...values: (string | number)[]) => ({
          bind: bound,
          all: async <T>() => ({ results: statement.all(...values) as T[] }),
        });
        return bound();
      },
      async batch(statements: { all(): Promise<unknown> }[]) {
        for (const statement of statements) await statement.all();
      },
    },
  };
  const origin = "https://guitarbek.example";
  const url = origin + "/v1/rounds";
  const local = initial();
  const remoteRound = transition(start(local.settings), { type: "surrender" });
  const localRound = transition(start(local.settings), { type: "surrender" });
  local.history = [localRound];
  local.current = start(local.settings);
  local.tuner = {
    selected: "custom-local",
    precision: "simple",
    custom: [
      {
        id: "custom-local",
        name: "Local tuning",
        notes: [40, 45, 50, 55, 59, 64],
      },
    ],
    favorites: [],
  };
  const stateUrl = origin + "/v1/state";
  const putState = (revision: number, data: unknown) =>
    worker.fetch(
      new Request(stateUrl, {
        method: "POST",
        headers: { Authorization: "Bearer " + env.SYNC_KEY },
        body: JSON.stringify({ revision, data }),
      }),
      env,
    );
  const put = (key: string, history: unknown) =>
    worker.fetch(
      new Request(url, {
        method: "POST",
        headers: { Authorization: "Bearer " + key },
        body: JSON.stringify(history),
      }),
      env,
    );
  const session = {
    name: "Local workout",
    exercises: [
      {
        id: "local-workout",
        name: "Local exercise",
        description: "",
        seconds: 60,
      },
    ],
    index: 0,
    deadline: 123000,
    remaining: 60_000,
    practiced: 0,
  };
  const storage = new Map<string, string>([
    [
      practiceStorageKey,
      JSON.stringify({ exercises: [], sets: [], history: [], session }),
    ],
    [
      progressKey,
      JSON.stringify({
        lessons: ["local-lesson"],
        exercises: [],
        last: "local-lesson",
      }),
    ],
  ]);
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
    removeItem: (key: string) => storage.delete(key),
  });
  vi.stubGlobal("navigator", { onLine: true });
  vi.stubGlobal("window", new EventTarget());
  vi.stubGlobal("fetch", (target: URL, options: RequestInit) =>
    worker.fetch(new Request(target, options), env),
  );
  useStore.setState({ data: local });

  try {
    expect((await put("b".repeat(64), [remoteRound])).status).toBe(401);
    expect((await put(env.SYNC_KEY, [start(local.settings)])).status).toBe(400);
    expect((await put(env.SYNC_KEY, [remoteRound])).status).toBe(200);
    const remote = emptyCloudData();
    remote.settings.theme = "dark";
    remote.metronomePresets = [
      { id: "remote-preset", name: "Remote preset", config: defaultConfig },
    ];
    remote.workbookExercises = ["remote-exercise"];
    remote.practice.history = [
      {
        id: "remote-workout",
        name: "Remote workout",
        date: 100,
        practiced: 456,
        completed: 1,
        total: 1,
      },
    ];
    remote.gameResults = [
      { id: crypto.randomUUID(), game: "name-note", correct: true },
    ];
    expect((await putState(0, remote)).status).toBe(200);
    expect((await putState(0, emptyCloudData())).status).toBe(409);
    connectCloud(origin, env.SYNC_KEY);
    await vi.waitFor(() =>
      expect(useCloudSync.getState().message).toBe(
        "Settings and progress synced.",
      ),
    );
    expect(useStore.getState().data?.history).toEqual([
      localRound,
      remoteRound,
    ]);
    expect(useStore.getState().data).toMatchObject({
      current: local.current,
      settings: { theme: "dark" },
      tuner: local.tuner,
      metronome: { presets: remote.metronomePresets },
      gameResults: remote.gameResults,
    });
    expect(loadTraining()).toMatchObject({
      session,
      history: remote.practice.history,
    });
    expect(readWorkbookProgress()).toEqual({
      steps: ["local-lesson"],
      exercises: ["remote-exercise"],
      last: "local-lesson",
    });

    await useStore.getState().update((snapshot) => ({
      ...snapshot,
      metronome: { last: defaultConfig, presets: [] },
    }));
    await runCloudSync();
    const saved = await worker.fetch(
      new Request(stateUrl, {
        headers: { Authorization: "Bearer " + env.SYNC_KEY },
      }),
      env,
    );
    const savedState = await saved.json();
    expect(savedState.data).toMatchObject({
      customTunings: local.tuner.custom,
      metronomePresets: [],
      practice: { history: remote.practice.history },
    });

    expect((await put(env.SYNC_KEY, [localRound, remoteRound])).status).toBe(
      200,
    );
    await runCloudSync();
    expect(
      sqlite.prepare("SELECT count(*) AS total FROM rounds").get()?.total,
    ).toBe(2);
    expect(useStore.getState().data?.history).toHaveLength(2);
    expect(
      (
        await putState(savedState.revision, {
          ...savedState.data,
          deletedRounds: [remoteRound.id],
        })
      ).status,
    ).toBe(200);
    await runCloudSync();
    expect(useStore.getState().data?.history).toEqual([localRound]);
    disconnectCloud();
    connectCloud(origin, env.SYNC_KEY);
    await vi.waitFor(() =>
      expect(useCloudSync.getState().message).toBe(
        "Settings and progress synced.",
      ),
    );
    expect(useStore.getState().data?.history).toEqual([localRound]);
  } finally {
    disconnectCloud();
    vi.unstubAllGlobals();
    sqlite.close();
  }
});
