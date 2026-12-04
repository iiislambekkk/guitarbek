import { create } from "zustand";
import {
  start,
  transition,
  type Action,
  type Settings,
} from "../features/fretboard-trainer/model";
import { repository, type Snapshot } from "../infrastructure/database";

type State = {
  data: Snapshot | null;
  busy: boolean;
  error: string;
  load: () => Promise<void>;
  update: (change: (s: Snapshot) => Snapshot) => Promise<void>;
};
export const useStore = create<State>((set, get) => ({
  data: null,
  busy: false,
  error: "",
  async load() {
    set({ busy: true, error: "" });
    try {
      set({ data: await repository.load() });
    } catch {
      set({ error: "Local storage could not be opened." });
    } finally {
      set({ busy: false });
    }
  },
  async update(change) {
    const { data, busy } = get();
    if (!data || busy) return;
    set({ busy: true, error: "" });
    try {
      const updated = { ...change(data), revision: data.revision + 1 };
      await repository.save(updated, data.revision);
      set({ data: updated });
    } catch (error) {
      set({
        error:
          error instanceof Error ? error.message : "Could not save local data.",
      });
    } finally {
      set({ busy: false });
    }
  },
}));
export const nextRound = (s: Snapshot): Snapshot => ({
  ...s,
  current: start(s.settings),
});
export function play(s: Snapshot, action: Action): Snapshot {
  if (!s.current) return s;
  const current = transition(s.current, action);
  return {
    ...s,
    current,
    history:
      current !== s.current && current.status !== "active"
        ? [...s.history, current]
        : s.history,
  };
}
export function configure(s: Snapshot, settings: Settings): Snapshot {
  const changesPositions =
    s.settings.frets !== settings.frets || s.settings.open !== settings.open;
  if (s.current?.status === "active" && changesPositions)
    return nextRound({ ...play(s, { type: "abandon" }), settings });
  return { ...s, settings };
}
