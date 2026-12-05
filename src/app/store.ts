import { create } from "zustand";
import {
  start,
  transition,
  type Action,
  type Settings,
} from "../features/fretboard-trainer/model";
import { repository, type Snapshot } from "../infrastructure/database";
import type { MetronomeData } from "../features/tools/metronome-model";
import type { GameResult } from "../infrastructure/cloud-data";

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

let pendingMetronome: MetronomeData | undefined;
let activeMetronome: MetronomeData | undefined;
let savingMetronome = false;

export function saveMetronome(data: MetronomeData) {
  pendingMetronome = data;
  flushMetronome();
}

function flushMetronome() {
  const store = useStore.getState();
  if (savingMetronome || store.busy || !store.data || !pendingMetronome) return;
  const metronome = pendingMetronome;
  pendingMetronome = undefined;
  activeMetronome = metronome;
  savingMetronome = true;
  void store
    .update((snapshot) => ({ ...snapshot, metronome }))
    .finally(() => {
      savingMetronome = false;
      activeMetronome = undefined;
      flushMetronome();
    });
}

useStore.subscribe((state, previous) => {
  if (previous.busy && !state.busy) flushMetronome();
});

export function readMetronome() {
  return (
    pendingMetronome ?? activeMetronome ?? useStore.getState().data?.metronome
  );
}
export async function recordGameResult(result: GameResult) {
  while (useStore.getState().busy) {
    await new Promise<void>((resolve) => {
      const unsubscribe = useStore.subscribe(({ busy }) => {
        if (!busy) {
          unsubscribe();
          resolve();
        }
      });
    });
  }
  const store = useStore.getState();
  if (store.data?.gameResults?.some(({ id }) => id === result.id)) return;
  await store.update((snapshot) => ({
    ...snapshot,
    gameResults: [...(snapshot.gameResults ?? []), result],
  }));
}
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
