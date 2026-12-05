import { describe, expect, it } from "vitest";
import { coordinates, pitchClass, position } from "../../shared/music";
import { chapters } from "./chapters";
import {
  checkDrawing,
  namesAt,
  naturalPositions,
  rootChain,
  rootLocations,
} from "./model";

describe("workbook music", () => {
  it("uses the original C pattern numbers and shared roots", () => {
    const shapes = rootChain(0, 0, 13).filter(({ fret }) => fret >= 0);
    expect(
      shapes
        .filter(({ end }) => end <= 13)
        .map(({ pattern, fret, end }) => [pattern, fret, end]),
    ).toEqual([
      [1, 1, 3],
      [2, 3, 5],
      [3, 5, 8],
      [4, 8, 10],
      [5, 10, 13],
    ]);
    expect(
      shapes[2].keys.filter((key) => shapes[3].keys.includes(key)),
    ).toEqual([position(0, 8), position(5, 8)]);
  });

  it("covers exactly the roots and cycles in order for every transposition", () => {
    for (let root = 0; root < 12; root++) {
      const shapes = rootChain(root, 0, 24);
      expect(new Set(shapes.flatMap((shape) => shape.keys))).toEqual(
        new Set(rootLocations(root, 24)),
      );
      shapes.slice(1).forEach((shape, i) => {
        const preceding = shapes[i];
        expect(shape.pattern).toBe((preceding.pattern % 5) + 1);
        expect(shape.fret).toBe(preceding.end);
        expect(shape.keys.some((key) => preceding.keys.includes(key))).toBe(
          true,
        );
      });
    }
    expect(
      rootChain(7, 0, 12)
        .filter(({ fret, end }) => fret >= 0 && end <= 12)
        .map((shape) => shape.pattern),
    ).toEqual([3, 4, 5, 1, 2]);
  });

  it("places natural half steps and octave repeats on each string", () => {
    for (let string = 0; string < 6; string++) {
      const keys = naturalPositions(string, 12);
      expect(keys.at(-1)).toBe(position(string, 12));
      expect(namesAt(keys[0])).toEqual(namesAt(keys.at(-1)!));
      keys.slice(1).forEach((key, i) => {
        const previous = keys[i];
        expect(coordinates(key).fret - coordinates(previous).fret).toBe(
          [4, 11].includes(pitchClass(previous)) ? 1 : 2,
        );
      });
    }
    expect(namesAt(position(4, 4))).toEqual(["C♯", "D♭"]);
  });

  it("accepts only reachable answers and flags missing positions and wrong labels", () => {
    expect(checkDrawing({ 0: "E", 1: "F" }, { 0: "D", 4: "G" })).toEqual({
      missing: [1],
      wrong: [0, 4],
    });
    for (const chapter of chapters)
      for (const lesson of chapter.sections) {
        const exercises = lesson.exercises ?? [];
        expect(new Set(exercises.map((exercise) => exercise.id)).size).toBe(
          exercises.length,
        );
        for (const exercise of exercises) {
          if (exercise.kind === "choice")
            expect(exercise.options).toContain(exercise.answer);
          if (exercise.kind === "spell") {
            expect(exercise.keys).toHaveLength(exercise.answers.length);
            for (const answer of exercise.answers.flat())
              expect(exercise.options).toContain(answer);
          }
          if (!exercise.board) continue;
          const keys = [
            ...Object.keys(exercise.given ?? {}).map(Number),
            ...(exercise.kind === "draw"
              ? Object.keys(exercise.answer).map(Number)
              : []),
            ...(exercise.kind === "spell" ? exercise.keys : []),
          ];
          for (const key of keys) {
            const { string, fret } = coordinates(key);
            expect(fret).toBeGreaterThanOrEqual(exercise.board.first);
            expect(fret).toBeLessThanOrEqual(exercise.board.last);
            if (exercise.board.strings)
              expect(exercise.board.strings).toContain(string);
          }
        }
      }
  });
});
