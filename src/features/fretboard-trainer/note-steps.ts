import { coordinates, pitchClass, positions } from "../../shared/music";
import { configSchema, type Settings } from "./model";

export function stepQuestion(
  settings: Settings,
  mistakes: ReadonlyMap<string, number>,
  previous?: number,
) {
  const config = configSchema.parse(settings);
  const { noteStepsDirection: direction, noteStepsDistance: distance } =
    settings;
  const down =
    direction === "down" ||
    (direction !== "up" &&
      Math.random() < (direction === "mostly-down" ? 0.75 : 0.5));
  const candidates = positions(config.frets, config.open)
    .filter((source) => source !== previous)
    .flatMap((source) => {
      const { fret } = coordinates(source);
      const available = down
        ? fret - (config.open ? 0 : 1)
        : config.frets - fret;
      return Array.from(
        { length: Math.min(available, distance) },
        (_, index) => {
          const offset = (index + 1) * (down ? -1 : 1);
          const transition = `${pitchClass(source)}:${offset}`;
          return {
            source,
            offset,
            transition,
            weight: 1 + (mistakes.get(transition) ?? 0) * 2,
          };
        },
      );
    });
  let ticket =
    Math.random() * candidates.reduce((sum, item) => sum + item.weight, 0);
  const picked =
    candidates.find(({ weight }) => (ticket -= weight) < 0) ?? candidates[0];
  return { ...picked, config, direction, distance };
}
