import { z } from "zod";
import { evaluate, pitchClass, positions, solution } from "../../shared/music";
const timestamp = z.number().int().nonnegative().max(8640000000000000);
const keys = z
  .array(z.number().int().min(0).max(149))
  .max(150)
  .refine((a) => new Set(a).size === a.length);
export const configSchema = z.object({
  frets: z.union([
    z.literal(12),
    z.literal(15),
    z.literal(19),
    z.literal(22),
    z.literal(24),
  ]),
  open: z.boolean(),
  numbers: z.boolean(),
  labels: z.boolean(),
  inlays: z.boolean(),
});
export const settingsSchema = configSchema.extend({
  startupPage: z
    .enum([
      "home",
      "tuner",
      "progress",
      "settings",
      "fretboard",
      "note-finder",
      "name-note",
      "note-steps",
    ])
    .default("home")
    .transform((page) => (page === "progress" ? "fretboard" : page)),
  theme: z.enum(["system", "light", "dark"]),
  haptics: z.boolean(),
  focused: z.boolean(),
  reduceMotion: z.boolean(),
  simpleDesign: z.boolean().default(false),
  playSelectedNote: z.boolean().default(false),
  nameNoteAccidentals: z.boolean().default(false),
  nameNoteMode: z.enum(["board", "text"]).default("board"),
  noteStepsMode: z.enum(["board", "text"]).default("board"),
  noteStepsDirection: z
    .enum(["mostly-down", "mixed", "down", "up"])
    .default("mostly-down"),
  noteStepsDistance: z.number().int().min(1).max(12).default(3),
  noteFinderAccidentals: z.boolean().default(false),
  noteFinderMode: z.enum(["board", "input"]).default("board"),
  trainerOrientation: z.enum(["landscape", "portrait"]).default("landscape"),
});
export type Settings = z.infer<typeof settingsSchema>;
export const defaults: Settings = {
  trainerOrientation: "landscape",
  nameNoteAccidentals: false,
  nameNoteMode: "board",
  noteStepsMode: "board",
  noteStepsDirection: "mostly-down",
  noteStepsDistance: 3,
  noteFinderAccidentals: false,
  noteFinderMode: "board",
  startupPage: "home",
  frets: 24,
  open: true,
  numbers: true,
  labels: true,
  inlays: true,
  theme: "system",
  haptics: true,
  focused: false,
  reduceMotion: false,
  simpleDesign: false,
  playSelectedNote: false,
};
const attemptSchema = z.object({
  id: z.uuid(),
  roundId: z.uuid(),
  at: timestamp,
  selected: keys,
  errors: z.number().int().nonnegative(),
  falsePositive: z.number().int().nonnegative(),
  falseNegative: z.number().int().nonnegative(),
});
export const roundSchema = z
  .object({
    id: z.uuid(),
    module: z.literal("fretboard"),
    started: timestamp,
    ended: timestamp.nullable(),
    duration: z.number().nonnegative(),
    source: z.number().int().min(0).max(149),
    pitch: z.number().int().min(0).max(11),
    config: configSchema,
    expected: keys,
    selected: keys,
    attempts: z.array(attemptSchema),
    finalErrors: z.number().int().nonnegative().nullable(),
    status: z.enum(["active", "completed", "surrendered", "abandoned"]),
  })
  .superRefine((r, ctx) => {
    const valid = positions(r.config.frets, r.config.open);
    const expected = solution(r.source, r.config.frets, r.config.open);
    const errors = evaluate(r.source, r.expected, r.selected).errors;
    const badSelection = (selected: number[]) =>
      selected.some((key) => key === r.source || !valid.includes(key));
    if (
      !valid.includes(r.source) ||
      r.pitch !== pitchClass(r.source) ||
      expected.length !== r.expected.length ||
      expected.some((key) => !r.expected.includes(key)) ||
      badSelection(r.selected) ||
      (r.status === "active"
        ? r.ended !== null || r.finalErrors !== null || r.duration !== 0
        : r.ended === null ||
          r.ended < r.started ||
          r.duration !== r.ended - r.started ||
          r.finalErrors !== errors) ||
      (r.status === "completed" &&
        (errors !== 0 || r.attempts.at(-1)?.errors !== 0)) ||
      new Set(r.attempts.map((a) => a.id)).size !== r.attempts.length ||
      r.attempts.some((a) => {
        const result = evaluate(r.source, r.expected, a.selected);
        return (
          a.roundId !== r.id ||
          a.at < r.started ||
          (r.ended !== null && a.at > r.ended) ||
          badSelection(a.selected) ||
          a.errors !== result.errors ||
          a.falsePositive !== result.falsePositive ||
          a.falseNegative !== result.falseNegative
        );
      })
    )
      ctx.addIssue({ code: "custom", message: "Inconsistent round data" });
  });
export type Round = z.infer<typeof roundSchema>;
export function start(settings: Settings, random = Math.random): Round {
  const config = configSchema.parse(settings);
  const valid = positions(config.frets, config.open);
  const source = valid[Math.floor(random() * valid.length)];
  return {
    id: crypto.randomUUID(),
    module: "fretboard",
    started: Date.now(),
    ended: null,
    duration: 0,
    source,
    pitch: pitchClass(source),
    config,
    expected: solution(source, config.frets, config.open),
    selected: [],
    attempts: [],
    finalErrors: null,
    status: "active",
  };
}
export type Action =
  | { type: "toggle"; key: number }
  | { type: "clear" | "check" | "surrender" | "abandon" };
export function transition(round: Round, action: Action): Round {
  if (round.status !== "active") return round;
  if (action.type === "toggle") {
    if (
      action.key === round.source ||
      !positions(round.config.frets, round.config.open).includes(action.key)
    )
      return round;
    return {
      ...round,
      selected: round.selected.includes(action.key)
        ? round.selected.filter((key) => key !== action.key)
        : [...round.selected, action.key],
    };
  }
  if (action.type === "clear") return { ...round, selected: [] };
  const result = evaluate(round.source, round.expected, round.selected);
  const at = Math.max(
    Date.now(),
    round.started,
    round.attempts.at(-1)?.at ?? 0,
  );
  const attempts =
    action.type === "check"
      ? [
          ...round.attempts,
          {
            id: crypto.randomUUID(),
            roundId: round.id,
            at,
            selected: round.selected,
            ...result,
          },
        ]
      : round.attempts;
  if (action.type === "check" && result.errors) return { ...round, attempts };
  return {
    ...round,
    attempts,
    ended: at,
    duration: at - round.started,
    finalErrors: result.errors,
    status:
      action.type === "check"
        ? "completed"
        : action.type === "surrender"
          ? "surrendered"
          : "abandoned",
  };
}
