export type Accent = 0 | 1 | 2 | 3;
export type Measure = {
  beats: number;
  unit: number;
  grouping: string;
  accents: Accent[];
  repeats: number;
};
export const tempoUnits = {
  half: 2,
  quarter: 1,
  dottedQuarter: 1.5,
  eighth: 0.5,
  sixteenth: 0.25,
};
export const sounds = [
  "Classic",
  "Woodblock",
  "Rimshot",
  "Mechanical",
  "Digital beep",
] as const;
export type Config = {
  bpm: number;
  reference: keyof typeof tempoUnits;
  measure: Measure;
  sequence: Measure[];
  mixed: boolean;
  subdivisions: number;
  swing: number;
  sound: (typeof sounds)[number];
  volume: {
    master: number;
    strong: number;
    medium: number;
    regular: number;
    subdivision: number;
  };
};
export type Preset = { id: string; name: string; config: Config };
export type MetronomeData = { last: Config; presets: Preset[] };

export function groupAccents(
  text: string,
  beats: number,
): Accent[] | undefined {
  if (!/^\s*\d+(\s*\+\s*\d+)*\s*$/.test(text)) return;
  const groups = text.split("+").map(Number);
  if (
    groups.some((n) => n < 1) ||
    groups.reduce((sum, n) => sum + n, 0) !== beats
  )
    return;
  return groups.flatMap((length, group) =>
    Array.from({ length }, (_, i): Accent => (i ? 1 : group ? 2 : 3)),
  );
}

export function measure(
  beats = 4,
  unit = 4,
  grouping = String(beats),
): Measure {
  return {
    beats,
    unit,
    grouping,
    accents: groupAccents(grouping, beats)!,
    repeats: 1,
  };
}

export const defaultConfig: Config = {
  bpm: 100,
  reference: "quarter",
  measure: measure(),
  sequence: [measure()],
  mixed: false,
  subdivisions: 1,
  swing: 50,
  sound: "Classic",
  volume: { master: 75, strong: 95, medium: 78, regular: 62, subdivision: 36 },
};

export const clampBpm = (bpm: number) =>
  Math.min(400, Math.max(20, Math.round(bpm)));
export const beatSeconds = (
  bpm: number,
  reference: Config["reference"],
  denominator: number,
) => ((60 / bpm) * (4 / denominator)) / tempoUnits[reference];

export function subdivisionPhase(part: number, count: number, swing: number) {
  return (
    (part + (count % 2 === 0 && part % 2 === 1 ? swing / 50 - 1 : 0)) / count
  );
}

export type Cursor = {
  measureIndex: number;
  repeat: number;
  beat: number;
  part: number;
};
export const firstClick: Cursor = {
  measureIndex: 0,
  repeat: 0,
  beat: 0,
  part: 0,
};

export function advance(
  cursor: Cursor,
  measures: Measure[],
  subdivisions: number,
): Cursor {
  const { measureIndex, repeat, beat, part } = cursor;
  const current = measures[measureIndex];
  if (part + 1 < subdivisions) return { ...cursor, part: part + 1 };
  if (beat + 1 < current.beats) return { ...cursor, beat: beat + 1, part: 0 };
  if (repeat + 1 < current.repeats)
    return { ...firstClick, measureIndex, repeat: repeat + 1 };
  return { ...firstClick, measureIndex: (measureIndex + 1) % measures.length };
}

export function clickLevel(
  config: Config,
  current: Measure,
  cursor: Cursor,
  master = config.volume.master,
) {
  const accent = current.accents[cursor.beat];
  if (!accent) return 0;
  const level = cursor.part
    ? "subdivision"
    : (["regular", "regular", "medium", "strong"] as const)[accent];
  return (master * config.volume[level]) / 10000;
}

export const measuresFor = (config: Config) =>
  config.mixed ? config.sequence : [config.measure];

export function sameMeter(a: Measure[], b: Measure[]) {
  return (
    a.length === b.length &&
    a.every((bar, index) => {
      const next = b[index];
      return (
        bar.beats === next.beats &&
        bar.unit === next.unit &&
        bar.repeats === next.repeats
      );
    })
  );
}

export function tapTempo(previous: number[], now: number) {
  const last = previous.at(-1);
  const gap = last === undefined ? Infinity : now - last;
  if (gap < 100) return { timestamps: previous };
  const timestamps = gap > 3500 ? [now] : [...previous, now].slice(-6);
  return {
    timestamps,
    bpm:
      timestamps.length > 1
        ? clampBpm((60000 * (timestamps.length - 1)) / (now - timestamps[0]))
        : undefined,
  };
}
