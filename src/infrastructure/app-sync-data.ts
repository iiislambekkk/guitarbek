import { useStore } from "../app/store";
import { defaults, settingsSchema } from "../features/fretboard-trainer/model";
import {
  applyWorkbookProgress,
  readWorkbookProgress,
} from "../features/fretboard-workbook/progress";
import { defaultConfig } from "../features/tools/metronome-model";
import { applyPracticeData, loadTraining } from "../features/training/storage";
import { presetTunings, readCustomTunings } from "../features/tuner/tunings";
import {
  cloudDataSchema,
  mergeCloudData,
  sameValue,
  type CloudData,
} from "./cloud-data";
import type { Snapshot } from "./database";

const defaultTuning = presetTunings[0].id;
export const metronomeSyncEvent = "guitarbek-metronome-sync";

export function captureAppData(snapshot: Snapshot): CloudData {
  const workbook = readWorkbookProgress();
  const { exercises, sets, history } = loadTraining();
  const precision =
    snapshot.tuner?.precision ??
    localStorage.getItem("guitarbek.tuner-precision");
  return cloudDataSchema.parse({
    settings: Object.fromEntries(
      Object.entries(snapshot.settings).filter(
        ([key, value]) => value !== defaults[key as keyof typeof defaults],
      ),
    ),
    selectedTuning:
      snapshot.tuner?.selected === defaultTuning
        ? undefined
        : snapshot.tuner?.selected,
    tunerPrecision: precision === "simple" ? precision : undefined,
    customTunings: snapshot.tuner?.custom ?? readCustomTunings(),
    favoriteTunings: snapshot.tuner?.favorites ?? [],
    metronomeLast: sameValue(snapshot.metronome?.last, defaultConfig)
      ? undefined
      : snapshot.metronome?.last,
    metronomePresets: snapshot.metronome?.presets ?? [],
    workbookSteps: workbook.steps,
    workbookExercises: workbook.exercises,
    workbookLast: workbook.last,
    practice: { exercises, sets, history },
    gameResults: snapshot.gameResults ?? [],
    deletedRounds: snapshot.deletedRounds ?? [],
  });
}

export async function applyAppData(before: CloudData, cloud: CloudData) {
  const store = useStore.getState();
  if (!store.data || store.busy)
    throw new Error("Local storage is busy. Cloud sync will retry.");

  const current = captureAppData(store.data);
  const next = mergeCloudData(current, cloud, before);
  const {
    workbookSteps,
    workbookExercises,
    workbookLast,
    practice,
    ...nextDb
  } = next;
  const {
    workbookSteps: localSteps,
    workbookExercises: localExercises,
    workbookLast: localLast,
    practice: localPractice,
    ...currentDb
  } = current;
  const deleted = new Set(next.deletedRounds);
  if (
    !sameValue(nextDb, currentDb) ||
    store.data.history.some(({ id }) => deleted.has(id))
  ) {
    await store.update((snapshot) => ({
      ...snapshot,
      settings: settingsSchema.parse({ ...defaults, ...next.settings }),
      tuner: {
        precision: next.tunerPrecision ?? "pro",
        selected: next.selectedTuning ?? defaultTuning,
        custom: next.customTunings,
        favorites: next.favoriteTunings,
      },
      metronome: {
        last: next.metronomeLast ?? defaultConfig,
        presets: next.metronomePresets,
      },
      gameResults: next.gameResults,
      deletedRounds: next.deletedRounds,
      history: snapshot.history.filter(({ id }) => !deleted.has(id)),
      current:
        snapshot.current &&
        snapshot.current.status !== "active" &&
        deleted.has(snapshot.current.id)
          ? null
          : snapshot.current,
    }));
    const saved = useStore.getState();
    if (
      saved.error ||
      !saved.data ||
      saved.data.revision === store.data.revision
    ) {
      throw new Error(
        "Synced settings or progress could not be saved locally.",
      );
    }
    if (
      !sameValue(next.metronomeLast, current.metronomeLast) ||
      !sameValue(next.metronomePresets, current.metronomePresets)
    ) {
      window.dispatchEvent(new Event(metronomeSyncEvent));
    }
  }

  if (
    !sameValue(workbookSteps, localSteps) ||
    !sameValue(workbookExercises, localExercises) ||
    workbookLast !== localLast
  ) {
    const liveLast = readWorkbookProgress().last;
    applyWorkbookProgress(
      workbookSteps,
      workbookExercises,
      liveLast === localLast ? workbookLast : liveLast,
    );
  }
  // An active workout may have progressed while the database write was pending.
  const training = loadTraining();
  const livePractice = {
    exercises: training.exercises,
    sets: training.sets,
    history: training.history,
  };
  const mergedPractice = mergeCloudData(
    { ...current, practice: livePractice },
    { ...next, practice },
    { ...current, practice: localPractice },
  ).practice;
  if (!sameValue(mergedPractice, livePractice))
    applyPracticeData(mergedPractice);
}
