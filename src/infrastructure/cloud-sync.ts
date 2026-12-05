import { create } from "zustand";
import { z } from "zod";
import { useStore } from "../app/store";
import type { Round } from "../features/fretboard-trainer/model";
import { importData, initial } from "./database";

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
  status({ url: "", message: "Cloud sync disconnected." });
}

function request(config: Settings, query = "", body?: string) {
  return fetch(new URL("/v1/rounds" + query, config.url), {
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
  const response = await request(config, "", JSON.stringify(rounds));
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
      const response = await request(config, "?after=" + cursor);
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
      const local = useStore.getState();
      if (!local.data || local.busy)
        throw new Error("Local storage is busy. Cloud sync will retry.");
      if (
        importData(local.data, backup).history.length !==
        local.data.history.length
      ) {
        await local.update((data) => importData(data, backup));
        if (useStore.getState().error)
          throw new Error("Cloud history could not be saved locally.");
      }
      for (const { id } of cloud.history) uploaded.add(id);
      cursor = page.cursor;
      more = page.more;
    } while (more);

    const missing =
      useStore.getState().data?.history.filter(({ id }) => !uploaded.has(id)) ??
      [];
    for (let index = 0; index < missing.length; index += 25) {
      await upload(config, missing.slice(index, index + 25));
    }
    status({ message: "Fretboard history synced." });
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
  const timer = window.setInterval(syncVisible, 60_000);
  document.addEventListener("visibilitychange", syncVisible);
  window.addEventListener("online", syncVisible);
  syncVisible();
  return () => {
    window.clearInterval(timer);
    document.removeEventListener("visibilitychange", syncVisible);
    window.removeEventListener("online", syncVisible);
  };
}
