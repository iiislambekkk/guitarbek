import {
  coordinates,
  pitchClass,
  position,
  positions,
} from "../../shared/music";
import { naturals, notes } from "../fretboard-trainer/note-names";

export { naturals, notes };
export const letters = ["A", "B", "C", "D", "E", "F", "G"];
export const stringOrder = [5, 4, 3, 2, 1, 0];
export const roman = [
  "0",
  "I",
  "II",
  "III",
  "IV",
  "V",
  "VI",
  "VII",
  "VIII",
  "IX",
  "X",
  "XI",
  "XII",
];
export const openName = (string: number) =>
  notes[pitchClass(position(string, 0))];
export const cellName = (key: number) => {
  const { string, fret } = coordinates(key);
  return `String ${string + 1}, ${fret ? `fret ${fret}` : "open"}`;
};

export type Board = {
  first: number;
  last: number;
  strings?: readonly number[];
  vertical?: boolean;
  roman?: boolean;
  showOpen?: boolean;
};

export type Labels = Record<number, string>;
type Question = { id: string; prompt: string; hint: string };
export type Exercise = Question &
  (
    | {
        kind: "choice";
        options: readonly string[];
        answer: string;
        board?: Board;
        given?: Labels;
      }
    | {
        kind: "draw";
        board: Board;
        given?: Labels;
        answer: Labels;
        palette?: readonly string[];
      }
    | {
        kind: "spell";
        board: Board;
        keys: readonly number[];
        locate?: boolean;
        answers: readonly (readonly string[])[];
        options: readonly string[];
        given?: Labels;
      }
  );
export type Block =
  | { kind: "text"; title: string; markdown: string }
  | {
      kind: "diagram";
      title: string;
      board: Board;
      marks: Labels;
      explore?: boolean;
      mirror?: boolean;
    }
  | { kind: "roots"; title: string; pattern?: number }
  | { kind: "piano"; title: string }
  | { kind: "steps"; title: string }
  | { kind: "practice"; mode: "Describe" | "Play"; text: string };
export type Section = {
  id: string;
  title: string;
  blocks: Block[];
  exercises?: Exercise[];
  training?: (exercise: Exercise) => Exercise[];
};
export type Chapter = {
  id: string;
  title: string;
  description: string;
  sections: Section[];
};

export const dot = "●";
export const marks = (
  keys: readonly number[],
  label: string | ((key: number) => string) = dot,
): Labels =>
  Object.fromEntries(
    keys.map((key) => [key, typeof label === "string" ? label : label(key)]),
  );

// Each tuple is [string index, offset from the lower fret]. Order matches the workbook.
export const rootShapes = [
  [
    [1, 0],
    [4, 2],
  ],
  [
    [4, 0],
    [2, 2],
  ],
  [
    [2, 0],
    [0, 3],
    [5, 3],
  ],
  [
    [0, 0],
    [5, 0],
    [3, 2],
  ],
  [
    [3, 0],
    [1, 3],
  ],
] as const;

export const patternStart = (pattern: number, root: number) => {
  const [string] = rootShapes[pattern - 1][0];
  return (root - pitchClass(position(string, 0)) + 12) % 12;
};
export const shapeAt = (pattern: number, start: number) =>
  rootShapes[pattern - 1].map(([string, offset]) =>
    position(string, start + offset),
  );

export function rootChain(root: number, first: number, last: number) {
  return rootShapes
    .flatMap((_, index) => {
      const pattern = index + 1;
      const start = patternStart(pattern, root);
      return [start - 12, start, start + 12, start + 24].flatMap((fret) => {
        const end = fret + rootShapes[index].at(-1)![1];
        if (end < first || fret > last) return [];
        const keys = rootShapes[index].flatMap(([string, offset]) =>
          fret + offset >= first && fret + offset <= last
            ? [position(string, fret + offset)]
            : [],
        );
        return [{ pattern, fret, end, keys }];
      });
    })
    .sort((a, b) => a.fret - b.fret);
}

export const rootLocations = (root: number, last: number) =>
  positions(last, true).filter((key) => pitchClass(key) === root);
export const stringPositions = (string: number, last: number) =>
  Array.from({ length: last + 1 }, (_, fret) => position(string, fret));
export const naturalPositions = (string: number, last: number) =>
  stringPositions(string, last).filter((key) =>
    naturals.includes(pitchClass(key)),
  );
export const namesAt = (key: number) => notes[pitchClass(key)].split(" / ");
export const fretDistance = (a: number, b: number) =>
  Math.abs(coordinates(a).fret - coordinates(b).fret);

export function checkDrawing(answer: Labels, selected: Labels) {
  return {
    missing: Object.keys(answer)
      .map(Number)
      .filter((key) => !(key in selected)),
    wrong: Object.keys(selected)
      .map(Number)
      .filter((key) => answer[key] !== selected[key]),
  };
}
