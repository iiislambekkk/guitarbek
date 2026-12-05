import { create } from "zustand";
import { z } from "zod";
import { useStore } from "../app/store";
import type { Round } from "../features/fretboard-trainer/model";
import { importData, initial, type Snapshot } from "./database";
import { applyAppData, captureAppData } from "./app-sync-data";
import {
  cloudDataSchema,
  emptyCloudData,
  mergeCloudData,
  sameValue,
  type CloudData,
} from "./cloud-data";

const storageKey = "guitarbek.cloud-sync.v1";
const settingsSchema = z.object({
  url: z.url().refine((value) => {
    const url = new URL(value);
    return (
      url.protocol === "https:" &&
      !url.username &&
      !url.password &&
      url.pathname === "/" &&
      !url.search &&
      !url.hash
    );
  }),
  key: z.string().regex(/^[a-f0-9]{64}$/),
});
type Settings = z.infer<typeof settingsSchema>;
const pageSchema = z.object({
  history: z.array(z.unknown()).max(25),
  cursor: z.number().int().nonnegative(),
  more: z.boolean(),
});
const remoteStateSchema = z.object({
  revision: z.number().int().nonnegative(),
  data: cloudDataSchema.nullable(),
});
let stateCache: { revision: number; data: CloudData } | undefined;

function loadSettings() {
  try {
    return settingsSchema.parse(
      JSON.parse(localStorage.getItem(storageKey) ?? "null"),
    );
  } catch {
    return undefined;
  }
}

let settings = loadSettings();
let cursor = 0;
const uploaded = new Set<string>();

export const useCloudSync = create(() => ({
  url: settings?.url ?? "",
  busy: false,
  message: "",
}));
const status = useCloudSync.setState;

export function connectCloud(url: string, key: string) {
  const config = settingsSchema.safeParse({ url: url.trim(), key: key.trim() });
  if (!config.success) {
    status({
      message: "Enter the HTTPS Worker URL and the 64-character sync key.",
    });
    return;
  }
  try {
    localStorage.setItem(storageKey, JSON.stringify(config.data));
  } catch {
    status({ message: "Could not save the sync settings on this device." });
    return;
  }
  settings = config.data;
  status({ url: settings.url });
  void runCloudSync();
}

export function disconnectCloud() {
  try {
    localStorage.removeItem(storageKey);
  } catch {
    status({ message: "Could not remove the sync settings on this device." });
    return;
  }
  settings = undefined;
  cursor = 0;
  uploaded.clear();
  stateCache = undefined;
  status({ url: "", message: "Cloud sync disconnected." });
}

function request(config: Settings, path: string, body?: string) {
  return fetch(new URL(path, config.url), {
    method: body ? "POST" : "GET",
    headers: {
      Authorization: "Bearer " + config.key,
      ...(body && { "Content-Type": "application/json" }),
    },
    body,
    redirect: "error",
    signal: AbortSignal.timeout(30_000),
  });
}

function checkResponse(response: Response) {
  if (response.status === 401)
    throw new Error(
      "The Worker rejected the sync key. Disconnect and enter it again.",
    );
  if (!response.ok)
    throw new Error("Cloud sync failed (" + response.status + ").");
}

async function upload(config: Settings, rounds: Round[]) {
  const response = await request(config, "/v1/rounds", JSON.stringify(rounds));
  if (response.status === 413) {
    if (rounds.length === 1) throw new Error("A round is too large to sync.");
    const middle = Math.floor(rounds.length / 2);
    await upload(config, rounds.slice(0, middle));
    await upload(config, rounds.slice(middle));
    return;
  }
  checkResponse(response);
  for (const { id } of rounds) uploaded.add(id);
}

async function syncAppData(config: Settings) {
  const baselineKey = storageKey + ".baseline." + new URL(config.url).origin;
  const stored = localStorage.getItem(baselineKey);
  const baseline = stored
    ? cloudDataSchema.parse(JSON.parse(stored))
    : emptyCloudData();
  for (let attempt = 0; attempt < 3; attempt++) {
    const response = await request(
      config,
      "/v1/state?revision=" + (stateCache?.revision ?? -1),
    );
    if (response.status === 404)
      throw new Error(
        "Update the Worker and apply its D1 migrations to sync settings and progress.",
      );
    checkResponse(response);
    const remote = remoteStateSchema.parse(await response.json());
    const cloud =
      remote.data ??
      (stateCache?.revision === remote.revision
        ? stateCache.data
        : emptyCloudData());
    stateCache = { revision: remote.revision, data: cloud };

    const store = useStore.getState();
    if (!store.data || store.busy)
      throw new Error("Local storage is busy. Cloud sync will retry.");
    const local = captureAppData(store.data);
    const merged = mergeCloudData(local, cloud, baseline);
    if (!sameValue(merged, cloud)) {
      const save = await request(
        config,
        "/v1/state",
        JSON.stringify({ revision: remote.revision, data: merged }),
      );
      if (save.status === 409) continue;
      if (save.status === 413)
        throw new Error(
          "Settings and progress exceed the cloud state size limit.",
        );
      checkResponse(save);
      stateCache = { revision: remote.revision + 1, data: merged };
    }

    await applyAppData(local, merged);
    const serialized = JSON.stringify(merged);
    if (serialized !== stored) localStorage.setItem(baselineKey, serialized);
    return;
  }
  throw new Error("Another device is syncing. Cloud sync will retry.");
}

export async function runCloudSync() {
  const config = settings;
  const store = useStore.getState();
  if (!config || !store.data || store.busy || useCloudSync.getState().busy)
    return;
  if (!navigator.onLine) {
    status({ message: "Offline. Cloud sync will retry when online." });
    return;
  }
  status({ busy: true, message: "" });
  try {
    let more: boolean;
    do {
      const response = await request(config, "/v1/rounds?after=" + cursor);
      checkResponse(response);
      const page = pageSchema.parse(await response.json());
      if (page.cursor < cursor || (page.more && page.cursor === cursor)) {
        throw new Error("The Worker returned an invalid sync cursor.");
      }
      const backup = JSON.stringify({
        version: 1,
        settings: initial().settings,
        history: page.history,
      });
      const cloud = importData(initial(), backup);
      const merge = (snapshot: Snapshot) => {
        const deleted = new Set(snapshot.deletedRounds);
        const merged = importData(snapshot, backup);
        return {
          ...merged,
          history: merged.history.filter(({ id }) => !deleted.has(id)),
        };
      };
      const local = useStore.getState();
      if (!local.data || local.busy)
        throw new Error("Local storage is busy. Cloud sync will retry.");
      const previous = local.data.history;
      const history = merge(local.data).history;
      if (
        history.length !== previous.length ||
        history.some((round, index) => round !== previous[index])
      ) {
        await local.update(merge);
        if (useStore.getState().error)
          throw new Error("Cloud history could not be saved locally.");
      }
      for (const { id } of cloud.history) uploaded.add(id);
      cursor = page.cursor;
      more = page.more;
    } while (more);

    const latest = useStore.getState().data;
    const deleted = new Set(latest?.deletedRounds);
    const missing =
      latest?.history.filter(
        ({ id }) => !uploaded.has(id) && !deleted.has(id),
      ) ?? [];
    for (let index = 0; index < missing.length; index += 25) {
      await upload(config, missing.slice(index, index + 25));
    }
    await syncAppData(config);
    status({ message: "Settings and progress synced." });
  } catch (error) {
    status({
      message: error instanceof Error ? error.message : "Cloud sync failed.",
    });
  } finally {
    status({ busy: false });
  }
}

export function startCloudSync() {
  const syncVisible = () => {
    if (!document.hidden) void runCloudSync();
  };
  const timer = window.setInterval(syncVisible, 5 * 60_000);
  document.addEventListener("visibilitychange", syncVisible);
  window.addEventListener("online", syncVisible);
  syncVisible();
  return () => {
    window.clearInterval(timer);
    document.removeEventListener("visibilitychange", syncVisible);
    window.removeEventListener("online", syncVisible);
  };
}
