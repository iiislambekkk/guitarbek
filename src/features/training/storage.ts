import type { practiceDataSchema } from "../../infrastructure/cloud-data";
import type { z } from "zod";

type PracticeData = z.infer<typeof practiceDataSchema>;
export type Exercise = PracticeData["exercises"][number];
export type SetTemplate = PracticeData["sets"][number];
type Session = {
  name: string;
  exercises: Exercise[];
  index: number;
  remaining: number;
  deadline: number | null;
  practiced: number;
};
export type TrainingData = PracticeData & { session: Session | null };

export const practiceStorageKey = "guitarbek.practice.v1";
export const practiceSyncEvent = "guitarbek-practice-sync";

export function loadTraining(): TrainingData {
  try {
    const saved = localStorage.getItem(practiceStorageKey);
    if (saved) return JSON.parse(saved) as TrainingData;
  } catch {
    // Open an empty library if saved data cannot be read.
  }
  return { exercises: [], sets: [], session: null, history: [] };
}

export function saveTraining(data: TrainingData) {
  localStorage.setItem(practiceStorageKey, JSON.stringify(data));
}

export function applyPracticeData(practice: PracticeData) {
  const current = loadTraining();
  saveTraining({
    ...practice,
    history: [...practice.history].sort((a, b) => b.date - a.date),
    session: current.session,
  });
  window.dispatchEvent(new Event(practiceSyncEvent));
}
