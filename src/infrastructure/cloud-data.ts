import { z } from "zod";
import {
  defaults,
  settingsSchema,
  type Settings,
} from "../features/fretboard-trainer/model";
import { sounds, tempoUnits } from "../features/tools/metronome-model";
import { validNotes } from "../features/tuner/tunings";

const id = z.string().min(1);
const counter = z.number().int().nonnegative();
const percent = z.number().min(0).max(100);
const measure = z
  .object({
    beats: z.number().int().min(1).max(32),
    unit: z.number().refine((unit) => [1, 2, 4, 8, 16, 32].includes(unit)),
    grouping: z.string(),
    accents: z.array(
      z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]),
    ),
    repeats: z.number().int().min(1).max(32),
  })
  .refine((bar) => bar.accents.length === bar.beats);
const metronomeConfig = z.object({
  bpm: z.number().min(20).max(400),
  reference: z.enum(Object.keys(tempoUnits) as (keyof typeof tempoUnits)[]),
  measure,
  sequence: z.array(measure).min(1),
  mixed: z.boolean(),
  subdivisions: z.number().int().min(1).max(32),
  swing: percent,
  sound: z.enum(sounds),
  volume: z.object({
    master: percent,
    strong: percent,
    medium: percent,
    regular: percent,
    subdivision: percent,
  }),
});
export const practiceDataSchema = z.object({
  exercises: z.array(
    z.object({
      id,
      name: z.string(),
      description: z.string(),
      seconds: z.number().positive(),
    }),
  ),
  sets: z.array(z.object({ id, name: z.string(), exerciseIds: z.array(id) })),
  history: z.array(
    z.object({
      id: id.optional(),
      name: z.string(),
      date: counter,
      practiced: z.number().nonnegative(),
      completed: counter,
      total: counter,
    }),
  ),
});
export const gameResultSchema = z.object({
  id: z.uuid(),
  game: z.enum(["name-note", "note-finder", "workbook-practice", "note-steps"]),
  correct: z.boolean(),
});
export type GameResult = z.infer<typeof gameResultSchema>;

export const cloudDataSchema = z.object({
  settings: z.record(z.string(), z.unknown()).transform((entries, context) => {
    const parsed = settingsSchema.safeParse({ ...defaults, ...entries });
    if (!parsed.success) {
      context.addIssue({ code: "custom", message: "Invalid app settings" });
      return z.NEVER;
    }
    return Object.fromEntries(
      Object.entries(parsed.data).filter(([key]) =>
        Object.hasOwn(entries, key),
      ),
    ) as Partial<Settings>;
  }),
  selectedTuning: id.optional(),
  tunerPrecision: z.enum(["simple", "pro"]).optional(),
  customTunings: z.array(
    z.object({
      id: id.startsWith("custom-"),
      name: z.string(),
      notes: z.array(z.number()).refine(validNotes),
    }),
  ),
  favoriteTunings: z.array(id),
  metronomeLast: metronomeConfig.optional(),
  metronomePresets: z.array(
    z.object({ id, name: z.string(), config: metronomeConfig }),
  ),
  workbookSteps: z.array(id),
  workbookExercises: z.array(id),
  workbookLast: id.optional(),
  practice: practiceDataSchema,
  gameResults: z.array(gameResultSchema),
  deletedRounds: z.array(z.uuid()).default([]),
});
export type CloudData = z.infer<typeof cloudDataSchema>;

export const emptyCloudData = (): CloudData => ({
  settings: {},
  customTunings: [],
  favoriteTunings: [],
  metronomePresets: [],
  workbookSteps: [],
  workbookExercises: [],
  practice: { exercises: [], sets: [], history: [] },
  gameResults: [],
  deletedRounds: [],
});

export const sameValue = (a: unknown, b: unknown) =>
  JSON.stringify(a) === JSON.stringify(b);

function mergeEntries<T>(
  local: T[],
  cloud: T[],
  base: T[],
  key: (item: T) => string,
) {
  const previous = new Map(base.map((item) => [key(item), item]));
  const current = new Map(local.map((item) => [key(item), item]));
  const merged = new Map(cloud.map((item) => [key(item), item]));
  for (const [id, item] of previous) {
    if (!current.has(id) && sameValue(item, merged.get(id))) merged.delete(id);
  }
  for (const [id, item] of current) {
    if (!sameValue(previous.get(id), item)) merged.set(id, item);
  }
  return [...merged.values()];
}

export function mergeCloudData(
  local: CloudData,
  cloud: CloudData,
  base: CloudData,
) {
  const choose = <T>(value: T, remote: T, previous: T) =>
    sameValue(value, previous) ? remote : value;
  const identified = <T extends { id: string }>(a: T[], b: T[], c: T[]) =>
    mergeEntries(a, b, c, (entry) => entry.id);
  const union = <T>(a: T[], b: T[]) => [...new Set([...b, ...a])];
  const settings = Object.fromEntries(
    [
      ...new Set([
        ...Object.keys(local.settings),
        ...Object.keys(cloud.settings),
        ...Object.keys(base.settings),
      ]),
    ]
      .map((key) => {
        const setting = key as keyof CloudData["settings"];
        return [
          setting,
          choose(
            local.settings[setting],
            cloud.settings[setting],
            base.settings[setting],
          ),
        ];
      })
      .filter(([, value]) => value !== undefined),
  );
  const historyKey = (result: CloudData["practice"]["history"][number]) =>
    result.id ?? JSON.stringify(result);
  return cloudDataSchema.parse({
    settings,
    selectedTuning: choose(
      local.selectedTuning,
      cloud.selectedTuning,
      base.selectedTuning,
    ),
    tunerPrecision: choose(
      local.tunerPrecision,
      cloud.tunerPrecision,
      base.tunerPrecision,
    ),
    customTunings: identified(
      local.customTunings,
      cloud.customTunings,
      base.customTunings,
    ),
    favoriteTunings: mergeEntries(
      local.favoriteTunings,
      cloud.favoriteTunings,
      base.favoriteTunings,
      (entry) => entry,
    ),
    metronomeLast: choose(
      local.metronomeLast,
      cloud.metronomeLast,
      base.metronomeLast,
    ),
    metronomePresets: identified(
      local.metronomePresets,
      cloud.metronomePresets,
      base.metronomePresets,
    ),
    workbookSteps: union(local.workbookSteps, cloud.workbookSteps),
    workbookExercises: union(local.workbookExercises, cloud.workbookExercises),
    workbookLast: choose(
      local.workbookLast,
      cloud.workbookLast,
      base.workbookLast,
    ),
    practice: {
      exercises: identified(
        local.practice.exercises,
        cloud.practice.exercises,
        base.practice.exercises,
      ),
      sets: identified(
        local.practice.sets,
        cloud.practice.sets,
        base.practice.sets,
      ),
      history: mergeEntries(
        local.practice.history,
        cloud.practice.history,
        [],
        historyKey,
      ).sort((a, b) => b.date - a.date),
    },
    gameResults: identified(local.gameResults, cloud.gameResults, []),
    deletedRounds: union(local.deletedRounds, cloud.deletedRounds),
  });
}
