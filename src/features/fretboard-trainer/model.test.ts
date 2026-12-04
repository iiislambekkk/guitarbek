import { describe, expect, it } from "vitest";
import {
  coordinates,
  evaluate,
  pitchClass,
  position,
  positions,
  solution,
  tuning,
} from "../../shared/music";
import { defaults, roundSchema, start, transition } from "./model";
import { statistics } from "../progress/statistics";
describe("pitch classes", () => {
  it("orders standard tuning high to low and wraps at the octave", () => {
    expect(tuning).toEqual([4, 11, 7, 2, 9, 4]);
    expect(pitchClass(position(4, 3))).toBe(0);
    expect(pitchClass(position(4, 15))).toBe(0);
  });
  it.each([12, 15, 19, 22, 24])(
    "generates every valid matching position for %i frets",
    (frets) => {
      for (const open of [true, false]) {
        const source = position(0, 12);
        const matches = solution(source, frets, open);
        for (const key of positions(frets, true))
          expect(matches.includes(key)).toBe(
            key !== source &&
              (open || coordinates(key).fret > 0) &&
              pitchClass(key) === 4,
          );
      }
    },
  );
  it("counts extra and missing positions, ignoring the source and duplicate selections", () => {
    expect(evaluate(0, [12, 125], [0, 12, 9, 9])).toEqual({
      falsePositive: 1,
      falseNegative: 1,
      errors: 2,
    });
  });
});
it("preserves selections after checks, completes once, and locks the result", () => {
  const active = start(defaults, () => 0);
  expect(transition(active, { type: "toggle", key: active.source })).toBe(
    active,
  );
  const failed = transition(active, { type: "check" });
  expect(failed.status).toBe("active");
  const completed = transition(
    { ...failed, selected: active.expected },
    { type: "check" },
  );
  expect(completed.status).toBe("completed");
  expect(completed.attempts).toHaveLength(2);
  expect(roundSchema.safeParse(completed).success).toBe(true);
  expect(transition(completed, { type: "check" })).toBe(completed);
});
it("computes results from persisted rounds and breaks streaks on surrender", () => {
  const a = start(defaults),
    b = start(defaults),
    c = start(defaults);
  const win = transition({ ...a, selected: a.expected }, { type: "check" });
  const loss = transition(b, { type: "surrender" });
  const abandon = transition(c, { type: "abandon" });
  expect(roundSchema.safeParse(loss).success).toBe(true);
  expect(statistics([win, loss, abandon])).toMatchObject({
    total: 2,
    successful: 1,
    surrendered: 1,
    streak: 0,
    best: 1,
    firstRate: 0.5,
    successRate: 0.5,
  });
});
