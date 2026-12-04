import { describe, expect, it } from "vitest";
import {
  advance,
  beatSeconds,
  clickLevel,
  defaultConfig,
  firstClick,
  groupAccents,
  measure,
  subdivisionPhase,
  tapTempo,
} from "./metronome-model";

describe("metronome rhythm", () => {
  it("uses the selected reference and denominator for beat length", () => {
    expect(beatSeconds(120, "quarter", 4) * 4).toBe(2);
    expect(beatSeconds(120, "dottedQuarter", 8) * 6).toBe(1);
    expect(beatSeconds(120, "half", 8) * 7).toBe(0.875);
    expect(beatSeconds(120, "eighth", 8)).toBe(0.5);
    expect(beatSeconds(120, "sixteenth", 32)).toBe(0.25);
  });

  it("accents arbitrary valid groups and rejects invalid group sizes", () => {
    expect(groupAccents("2 + 2 + 3", 7)).toEqual([3, 1, 2, 1, 2, 1, 1]);
    expect(groupAccents("3+2", 5)).toEqual([3, 1, 1, 2, 1]);
    expect(groupAccents("3+3+3", 9)).toEqual([3, 1, 1, 2, 1, 1, 2, 1, 1]);
    expect(groupAccents("3+0+2", 5)).toBeUndefined();
    expect(groupAccents("2+3", 7)).toBeUndefined();
  });

  it("places straight, odd and swung subdivisions within a beat", () => {
    expect([0, 1, 2, 3, 4].map((i) => subdivisionPhase(i, 4, 60))).toEqual([
      0, 0.3, 0.5, 0.8, 1,
    ]);
    expect(subdivisionPhase(2, 7, 63)).toBe(2 / 7);
    expect(subdivisionPhase(3, 8, 50) * beatSeconds(120, "quarter", 8)).toBe(
      0.09375,
    );
  });

  it("separates accent volumes and mutes the entire beat without moving the cursor", () => {
    const bar = { ...measure(), accents: [3, 2, 1, 0] as [3, 2, 1, 0] };
    const mainLevels = bar.accents.map((_, beat) =>
      clickLevel(defaultConfig, bar, { ...firstClick, beat }),
    );
    expect(mainLevels).toEqual([0.7125, 0.585, 0.465, 0]);
    const muted = { ...firstClick, beat: 3 };
    const subdivision = advance(muted, [bar], 2);
    expect(subdivision.part).toBe(1);
    expect(clickLevel(defaultConfig, bar, subdivision)).toBe(0);
    expect(clickLevel(defaultConfig, bar, { ...firstClick, part: 1 })).toBe(
      0.27,
    );
  });

  it("advances through repetitions and loops across mixed meters", () => {
    const measures = [
      measure(5, 8),
      measure(6, 8),
      { ...measure(7, 8), repeats: 2 },
    ];
    let cursor = firstClick;
    const boundaries = [];
    for (let i = 0; i <= (5 + 6 + 7 + 7) * 3; i++) {
      if (!cursor.beat && !cursor.part)
        boundaries.push([i, cursor.measureIndex, cursor.repeat]);
      cursor = advance(cursor, measures, 3);
    }
    expect(boundaries).toEqual([
      [0, 0, 0],
      [15, 1, 0],
      [33, 2, 0],
      [54, 2, 1],
      [75, 0, 0],
    ]);
  });

  it("averages recent taps, ignores accidental doubles and resets after inactivity", () => {
    expect(tapTempo([0, 500, 1000], 1520).bpm).toBe(118);
    expect(tapTempo([0, 500], 515).timestamps).toEqual([0, 500]);
    expect(tapTempo([0, 500, 1000], 5000)).toEqual({
      timestamps: [5000],
      bpm: undefined,
    });
    expect(tapTempo([0, 500, 1000, 1500, 2000, 2500], 3000).timestamps).toEqual(
      [500, 1000, 1500, 2000, 2500, 3000],
    );
  });
});
