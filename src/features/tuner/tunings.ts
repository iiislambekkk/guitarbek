export type Tuning = { id: string; name: string; notes: number[] };
export type TunerPreferences = {
  precision?: "simple" | "pro";
  selected: string;
  favorites: string[];
  custom: Tuning[];
};
export const chromatic = "chromatic";

const pitchNames = [
  "C",
  "C♯",
  "D",
  "D♯",
  "E",
  "F",
  "F♯",
  "G",
  "G♯",
  "A",
  "A♯",
  "B",
];
const naturalNotes: Record<string, number> = {
  C: 0,
  D: 2,
  E: 4,
  F: 5,
  G: 7,
  A: 9,
  B: 11,
};

export const noteName = (note: number) =>
  `${pitchNames[((note % 12) + 12) % 12]}${Math.floor(note / 12) - 1}`;
export const frequency = (note: number) => 440 * 2 ** ((note - 69) / 12);
export const midiNote = (hz: number) => 69 + 12 * Math.log2(hz / 440);

export function parseNotes(input: string) {
  const notes = input
    .trim()
    .split(/[\s,]+/)
    .map((token) => {
      const match = /^([A-G])([#♯b♭]?)([0-6])$/i.exec(token);
      if (!match) return NaN;
      const [, letter, accidental, octave] = match;
      const shift = accidental === "" ? 0 : /[b♭]/i.test(accidental) ? -1 : 1;
      return (
        (Number(octave) + 1) * 12 + naturalNotes[letter.toUpperCase()] + shift
      );
    });
  return validNotes(notes) ? notes : null;
}

export function validNotes(notes: unknown): notes is number[] {
  return (
    Array.isArray(notes) &&
    notes.length >= 4 &&
    notes.length <= 8 &&
    notes.every((note) => Number.isInteger(note) && note >= 16 && note <= 95)
  );
}

function preset(id: string, name: string, notes: string): Tuning {
  const parsed = parseNotes(notes);
  if (!parsed) throw new Error(`Invalid tuning: ${id}`);
  return { id, name, notes: parsed };
}

export const presetGroups = [
  {
    name: "Standard",
    tunings: [
      preset("standard", "Standard E", "E2 A2 D3 G3 B3 E4"),
      preset("eb", "E♭ standard", "Eb2 Ab2 Db3 Gb3 Bb3 Eb4"),
      preset("d", "D standard", "D2 G2 C3 F3 A3 D4"),
      preset("db", "C♯ standard", "C#2 F#2 B2 E3 G#3 C#4"),
      preset("c", "C standard", "C2 F2 Bb2 Eb3 G3 C4"),
      preset("b", "B standard", "B1 E2 A2 D3 F#3 B3"),
    ],
  },
  {
    name: "Drop",
    tunings: [
      preset("drop-d", "Drop D", "D2 A2 D3 G3 B3 E4"),
      preset("drop-db", "Drop C♯", "Db2 Ab2 Db3 Gb3 Bb3 Eb4"),
      preset("drop-c", "Drop C", "C2 G2 C3 F3 A3 D4"),
      preset("drop-b", "Drop B", "B1 F#2 B2 E3 G#3 C#4"),
      preset("drop-bb", "Drop B♭", "Bb1 F2 Bb2 Eb3 G3 C4"),
      preset("drop-a", "Drop A", "A1 E2 A2 D3 F#3 B3"),
    ],
  },
  {
    name: "Open & alternate",
    tunings: [
      preset("open-d", "Open D", "D2 A2 D3 F#3 A3 D4"),
      preset("open-e", "Open E", "E2 B2 E3 G#3 B3 E4"),
      preset("open-g", "Open G", "D2 G2 D3 G3 B3 D4"),
      preset("open-a", "Open A", "E2 A2 E3 A3 C#4 E4"),
      preset("open-c", "Open C", "C2 G2 C3 G3 C4 E4"),
      preset("open-dm", "Open D minor", "D2 A2 D3 F3 A3 D4"),
      preset("open-gm", "Open G minor", "D2 G2 D3 G3 Bb3 D4"),
      preset("dadgad", "DADGAD", "D2 A2 D3 G3 A3 D4"),
      preset("double-drop-d", "Double Drop D", "D2 A2 D3 G3 B3 D4"),
      preset("modal-g", "G modal", "D2 G2 D3 G3 C4 D4"),
      preset("all-fourths", "All fourths", "E2 A2 D3 G3 C4 F4"),
      preset("nashville", "Nashville", "E3 A3 D4 G4 B3 E4"),
    ],
  },
  {
    name: "Extended range & bass",
    tunings: [
      preset("7-standard", "7-string standard", "B1 E2 A2 D3 G3 B3 E4"),
      preset("7-drop-a", "7-string Drop A", "A1 E2 A2 D3 G3 B3 E4"),
      preset("8-standard", "8-string standard", "F#1 B1 E2 A2 D3 G3 B3 E4"),
      preset("8-drop-e", "8-string Drop E", "E1 B1 E2 A2 D3 G3 B3 E4"),
      preset("bass-4", "4-string bass", "E1 A1 D2 G2"),
      preset("bass-drop-d", "Bass Drop D", "D1 A1 D2 G2"),
      preset("bass-5", "5-string bass", "B0 E1 A1 D2 G2"),
      preset("bass-6", "6-string bass", "B0 E1 A1 D2 G2 C3"),
    ],
  },
];

export const presetTunings = presetGroups.flatMap((group) => group.tunings);
export const customTuningsKey = "guitarbek.custom-tunings";

export function readCustomTunings(): Tuning[] {
  try {
    const stored: unknown = JSON.parse(
      localStorage.getItem(customTuningsKey) ?? "[]",
    );
    if (!Array.isArray(stored)) return [];
    return stored.filter(
      (entry) =>
        entry &&
        typeof entry.id === "string" &&
        entry.id.startsWith("custom-") &&
        typeof entry.name === "string" &&
        validNotes(entry.notes),
    );
  } catch {
    return [];
  }
}
