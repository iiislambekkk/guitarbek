export const tuning = [4, 11, 7, 2, 9, 4] as const;
export const strings = ["High E", "B", "G", "D", "A", "Low E"] as const;
export const position = (string: number, fret: number) => string * 25 + fret;
export const coordinates = (key: number) => ({
  string: Math.floor(key / 25),
  fret: key % 25,
});
export const pitchClass = (key: number) => {
  const { string, fret } = coordinates(key);
  return (tuning[string] + fret) % 12;
};
export function positions(frets: number, open: boolean) {
  return tuning.flatMap((_, string) =>
    Array.from({ length: frets + (open ? 1 : 0) }, (_, i) =>
      position(string, i + (open ? 0 : 1)),
    ),
  );
}
export const solution = (source: number, frets: number, open: boolean) =>
  positions(frets, open).filter(
    (key) => key !== source && pitchClass(key) === pitchClass(source),
  );
export function evaluate(
  source: number,
  expected: number[],
  selected: number[],
) {
  const answers = new Set(selected);
  const falsePositive = [...answers].filter(
    (key) => key !== source && !expected.includes(key),
  ).length;
  const falseNegative = expected.filter((key) => !answers.has(key)).length;
  return {
    falsePositive,
    falseNegative,
    errors: falsePositive + falseNegative,
  };
}
