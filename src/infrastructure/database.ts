import Dexie, { type Table } from "dexie";
import { Capacitor, registerPlugin } from "@capacitor/core";
import { z } from "zod";
import type { TunerPreferences } from "../features/tuner/tunings";
import type { MetronomeData } from "../features/tools/metronome-model";
import type { GameResult } from "./cloud-data";
import {
  defaults,
  roundSchema,
  settingsSchema,
  type Round,
  type Settings,
} from "../features/fretboard-trainer/model";

export interface Snapshot {
  revision: number;
  settings: Settings;
  current: Round | null;
  history: Round[];
  tuner?: TunerPreferences;
  metronome?: MetronomeData;
  gameResults?: GameResult[];
  deletedRounds?: string[];
}
export interface Repository {
  load(): Promise<Snapshot>;
  save(snapshot: Snapshot, previous: number): Promise<void>;
}
export const initial = (): Snapshot => ({
  revision: 0,
  settings: defaults,
  current: null,
  history: [],
});
type Row = { id: string; value: Snapshot };
export class IndexedRepository implements Repository {
  readonly db: Dexie;
  private state: Table<Row, string>;
  constructor(name = "guitarbek") {
    this.db = new Dexie(name);
    this.db.version(1).stores({ state: "id" });
    this.db
      .version(2)
      .stores({ state: "id" })
      .upgrade((tx) =>
        tx
          .table<Row>("state")
          .toCollection()
          .modify((row) => {
            row.value.settings = { ...defaults, ...row.value.settings };
          }),
      );
    this.state = this.db.table("state");
  }
  async load() {
    const snapshot = (await this.state.get("app"))?.value;
    return snapshot
      ? { ...snapshot, settings: { ...defaults, ...snapshot.settings } }
      : initial();
  }
  async save(snapshot: Snapshot, previous: number) {
    await this.db.transaction("rw", this.state, async () => {
      if ((await this.load()).revision !== previous)
        throw new Error(
          "Training data changed in another window. Reload to continue.",
        );
      await this.state.put({ id: "app", value: snapshot });
    });
  }
}
interface NativeBridge {
  read(): Promise<{ payload?: string; revision?: number }>;
  write(input: {
    payload: string;
    previous: number;
    revision: number;
  }): Promise<void>;
  shareBackup(input: { json: string }): Promise<void>;
  immersive(input: { enabled: boolean }): Promise<void>;
  trainingOrientation(input: {
    orientation: "landscape" | "portrait" | "system";
  }): Promise<void>;
}
export const native = registerPlugin<NativeBridge>("Guitarbek");
class SQLiteRepository implements Repository {
  async load() {
    const { payload, revision } = await native.read();
    if (!payload) return initial();
    const state = JSON.parse(payload) as Snapshot;
    return {
      ...state,
      revision: revision ?? 0,
      settings: { ...defaults, ...state.settings },
    };
  }
  async save(snapshot: Snapshot, previous: number) {
    await native.write({
      payload: JSON.stringify(snapshot),
      previous,
      revision: snapshot.revision,
    });
  }
}
export const repository =
  Capacitor.getPlatform() === "android"
    ? new SQLiteRepository()
    : new IndexedRepository();
const backupSchema = z.object({
  version: z.literal(1),
  settings: settingsSchema,
  history: z
    .array(roundSchema)
    .refine(
      (history) =>
        history.every((r) => r.status !== "active") &&
        new Set(history.map((r) => r.id)).size === history.length,
    ),
});
export const exportData = (snapshot: Snapshot) =>
  JSON.stringify(
    { version: 1, settings: snapshot.settings, history: snapshot.history },
    null,
    2,
  );
export function importData(snapshot: Snapshot, json: string): Snapshot {
  const backup = backupSchema.parse(JSON.parse(json));
  const occupied = new Set([
    ...snapshot.history.map((r) => r.id),
    snapshot.current?.id,
  ]);
  return {
    ...snapshot,
    history: [
      ...snapshot.history,
      ...backup.history.filter((r) => !occupied.has(r.id)),
    ],
  };
}
export function backupSettings(json: string) {
  return backupSchema.parse(JSON.parse(json)).settings;
}
