import { useSyncExternalStore } from "react";

export const progressKey = "guitarbek.workbook.v1";
type Progress = { steps: string[]; exercises: string[]; last?: string };

export function readWorkbookProgress(): Progress {
  try {
    const value = JSON.parse(localStorage.getItem(progressKey) ?? "{}");
    const ids = (field: unknown) =>
      Array.isArray(field)
        ? field.filter((id): id is string => typeof id === "string")
        : [];
    return {
      steps: ids(value?.steps ?? value?.lessons),
      exercises: ids(value?.exercises),
      last: typeof value?.last === "string" ? value.last : undefined,
    };
  } catch {
    return { steps: [], exercises: [] };
  }
}

let progress = readWorkbookProgress();
let writeError = false;
let snapshot = { progress, writeError };
const eventName = "guitarbek-workbook-progress";
const publish = () => {
  snapshot = { progress, writeError };
  window.dispatchEvent(new Event(eventName));
};
function save(field: "steps" | "exercises" | "last", id: string) {
  const stored = readWorkbookProgress();
  const current = {
    steps: [...new Set([...stored.steps, ...progress.steps])],
    exercises: [...new Set([...stored.exercises, ...progress.exercises])],
    last: progress.last ?? stored.last,
  };
  if (field === "last") current.last = id;
  else if (!current[field].includes(id)) current[field].push(id);
  progress = current;
  try {
    localStorage.setItem(progressKey, JSON.stringify(progress));
    writeError = false;
  } catch {
    writeError = true;
  }
  publish();
}
function subscribe(listener: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key === progressKey || event.key === null) {
      progress = readWorkbookProgress();
      publish();
    }
  };
  window.addEventListener(eventName, listener);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(eventName, listener);
    window.removeEventListener("storage", onStorage);
  };
}
export const useWorkbookProgress = () =>
  useSyncExternalStore(subscribe, () => snapshot);
export const visitStep = (id: string) => save("last", id);
export const finishStep = (id: string) => save("steps", id);
export const finishExercise = (id: string) => save("exercises", id);

export function applyWorkbookProgress(
  steps: string[],
  exercises: string[],
  last: string | undefined,
) {
  const stored = readWorkbookProgress();
  const next = {
    steps: [...new Set([...stored.steps, ...steps])],
    exercises: [...new Set([...stored.exercises, ...exercises])],
    last,
  };
  if (
    next.steps.length === stored.steps.length &&
    next.exercises.length === stored.exercises.length &&
    next.last === stored.last
  )
    return;
  localStorage.setItem(progressKey, JSON.stringify(next));
  progress = next;
  writeError = false;
  publish();
}
