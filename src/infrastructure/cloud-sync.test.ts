import "fake-indexeddb/auto";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { expect, it, vi } from "vitest";
import worker from "../../worker/index";
import { useStore } from "../app/store";
import { start, transition } from "../features/fretboard-trainer/model";
import {
  connectCloud,
  disconnectCloud,
  runCloudSync,
  useCloudSync,
} from "./cloud-sync";
import { initial } from "./database";

it("authenticates, merges both devices' rounds, and deduplicates retries in SQLite", async () => {
  const sqlite = new DatabaseSync(":memory:");
  sqlite.exec(
    readFileSync(
      new URL("../../worker/migrations/0001_rounds.sql", import.meta.url),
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
  const put = (key: string, history: unknown) =>
    worker.fetch(
      new Request(url, {
        method: "POST",
        headers: { Authorization: "Bearer " + key },
        body: JSON.stringify(history),
      }),
      env,
    );
  const storage = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
    removeItem: (key: string) => storage.delete(key),
  });
  vi.stubGlobal("navigator", { onLine: true });
  vi.stubGlobal("fetch", (target: URL, options: RequestInit) =>
    worker.fetch(new Request(target, options), env),
  );
  useStore.setState({ data: local });

  try {
    expect((await put("b".repeat(64), [remoteRound])).status).toBe(401);
    expect((await put(env.SYNC_KEY, [start(local.settings)])).status).toBe(400);
    expect((await put(env.SYNC_KEY, [remoteRound])).status).toBe(200);
    connectCloud(origin, env.SYNC_KEY);
    await vi.waitFor(() =>
      expect(useCloudSync.getState().message).toBe("Fretboard history synced."),
    );
    expect(useStore.getState().data?.history).toEqual([
      localRound,
      remoteRound,
    ]);

    expect((await put(env.SYNC_KEY, [localRound, remoteRound])).status).toBe(
      200,
    );
    await runCloudSync();
    expect(
      sqlite.prepare("SELECT count(*) AS total FROM rounds").get()?.total,
    ).toBe(2);
    expect(useStore.getState().data?.history).toHaveLength(2);
  } finally {
    disconnectCloud();
    vi.unstubAllGlobals();
    sqlite.close();
  }
});
