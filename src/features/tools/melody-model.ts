const intervals = [0, 2, 4, 5, 7, 9, 11, 12];
const letters = ["C", "D", "E", "F", "G", "A", "B"];
const natural = [0, 2, 4, 5, 7, 9, 11];
const roots = ["C", "D♭", "D", "E♭", "E", "F", "F♯", "G", "A♭", "A", "B♭", "B"];

export const majorKeys = roots.map((name, pitch) => {
  const firstLetter = letters.indexOf(name[0]);
  const tonic = 60 + (pitch > 6 ? pitch - 12 : pitch);
  return {
    name,
    notes: intervals.map((interval, degree) => {
      const letter = (firstLetter + degree) % letters.length;
      const midi = tonic + interval;
      const accidental = (midi - natural[letter] + 12) % 12;
      return {
        midi,
        name:
          letters[letter] +
          (accidental === 1 ? "♯" : accidental === 11 ? "♭" : "") +
          (Math.floor(midi / 12) - 1),
      };
    }),
  };
});

// Each opening and its answers share a contour and harmonic direction.
// Degrees are written as musicians count them, with 8 as the upper tonic.
const phrases = [
  {
    openings: [
      [1, 3, 5, 3],
      [3, 2, 1, 3],
      [1, 2, 3, 5],
    ],
    answers: [
      [4, 3, 2, 1],
      [6, 5, 2, 1],
      [4, 2, 3, 1],
    ],
  },
  {
    openings: [
      [5, 6, 8, 5],
      [3, 5, 6, 8],
      [5, 8, 7, 6],
    ],
    answers: [
      [5, 4, 2, 1],
      [5, 3, 2, 1],
      [5, 6, 7, 8],
    ],
  },
  {
    openings: [
      [1, 3, 2, 4],
      [3, 5, 4, 6],
      [1, 2, 4, 6],
    ],
    answers: [
      [5, 4, 3, 1],
      [5, 3, 2, 1],
      [5, 4, 7, 8],
    ],
  },
];

const rhythms = [
  [1, 0.5, 0.5, 2, 1, 0.5, 0.5, 2],
  [0.5, 0.5, 1, 2, 0.5, 0.5, 1, 2],
  [1, 1, 1, 1, 0.5, 0.5, 1, 2],
];

const melodies = phrases.flatMap(({ openings, answers }) =>
  openings.flatMap((opening) =>
    answers.flatMap((answer) =>
      rhythms.map((beats) => ({
        degrees: [...opening, ...answer].map((degree) => degree - 1),
        beats,
      })),
    ),
  ),
);

export const melodyLengths = [4, 8, 12];

export function generateMelody(
  previous?: (typeof melodies)[number],
  length = 8,
) {
  const variants = melodies.map(({ degrees, beats }) => {
    if (length === 4)
      return { degrees: degrees.slice(4), beats: beats.slice(4) };
    if (length === 12) {
      const motif = degrees.slice(0, 4);
      return {
        degrees: [
          ...motif,
          ...motif.slice(0, 3),
          degrees[4],
          ...degrees.slice(4),
        ],
        beats: [...beats.slice(0, 4), ...beats],
      };
    }
    return { degrees, beats };
  });
  const choices = variants.filter(
    ({ degrees }) =>
      !previous ||
      degrees.length !== previous.degrees.length ||
      degrees.some((degree, index) => degree !== previous.degrees[index]),
  );
  return choices[Math.floor(Math.random() * choices.length)];
}
