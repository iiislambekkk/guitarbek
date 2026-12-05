import { coordinates, pitchClass, position } from "../../shared/music";
import {
  type Block,
  type Board,
  type Chapter,
  type Exercise,
  type Labels,
  type Section,
  roman,
  fretDistance,
  letters,
  marks,
  namesAt,
  naturalPositions,
  openName,
  patternStart,
  rootChain,
  rootLocations,
  shapeAt,
  stringOrder,
  stringPositions,
} from "./model";

const text = (title: string, ...paragraphs: string[]): Block => ({
  kind: "text",
  title,
  markdown: paragraphs.join("\n\n"),
});
const describe = (text: string): Block => ({
  kind: "practice",
  mode: "Describe",
  text,
});
const play = (text: string): Block => ({
  kind: "practice",
  mode: "Play",
  text,
});
const choices = ["1", "2", "3", "4", "5"];
const openStrings = marks(
  stringOrder.map((s) => position(s, 0)),
  (key) => openName(coordinates(key).string),
);
const openExercise = (vertical: boolean, given: Labels): Exercise => ({
  id: vertical ? "vertical" : "horizontal",
  kind: "draw",
  prompt:
    "Label the open strings from memory. **Choose a letter**, then tap a string.",
  board: { first: 0, last: 0, vertical },
  given,
  palette: letters,
  answer: Object.fromEntries(
    Object.entries(openStrings).filter(([key]) => !(Number(key) in given)),
  ),
  hint: "Recall the open strings from the thickest to the thinnest. Both outside strings have the same letter.",
});
const stringQuestions = [
  ["Name the open 3rd string.", "G"],
  ["Which string is B?", "2"],
  ["Name the open 5th string.", "A"],
  ["Which string is G?", "3"],
  ["Name the open 6th string.", "E"],
  ["Which string is A?", "5"],
  ["Name the open 2nd string.", "B"],
  ["Which strings are E?", "1 and 6"],
  ["Name the open 1st string.", "E"],
  ["Which string is D?", "4"],
];
const recallExercises = stringQuestions.map(
  ([prompt, answer], i): Exercise => ({
    id: `recall-${i}`,
    kind: "choice",
    prompt,
    answer,
    options:
      answer === "1 and 6"
        ? ["1 only", "6 only", "1 and 6", "2 and 5"]
        : letters.includes(answer)
          ? letters
          : [...choices, "6"],
    hint: "Count from the thickest string, number 6, and recall the standard tuning order.",
  }),
);
const distanceQuestion = (
  id: string,
  a: number,
  b: number,
  board: Board,
): Exercise => ({
  id,
  kind: "choice",
  prompt: "How many frets apart are these positions?",
  options: ["0", "1", "2", "3"],
  answer: String(fretDistance(a, b)),
  board,
  given: { [a]: "A", [b]: "B" },
  hint: "Compare the fret numbers. The distance measured in frets is independent of the strings.",
});
const distances = [
  [2, 2],
  [2, 3],
  [1, 3],
].map(([left, right], i) =>
  distanceQuestion(`distance-${i}`, position(1, left), position(4, right), {
    first: 1,
    last: 4,
  }),
);
const distanceTraining = () =>
  [1, 4, 7, 10].flatMap((first) =>
    stringOrder.flatMap((string) =>
      [0, 1, 2, 3].map((gap) =>
        distanceQuestion(
          `distance-${first}-${string}-${gap}`,
          position(string, first),
          position((string + 2) % 6, first + gap),
          { first, last: first + 4 },
        ),
      ),
    ),
  );
const fretReading = (
  string: number,
  fret: number,
  first: number,
): Exercise => ({
  id: `fret-${string}-${fret}-${first}`,
  kind: "draw",
  prompt: `Place a finger on **string ${string + 1}** at **fret ${roman[fret]}**.`,
  board: { first, last: first + 3, vertical: true, roman: true },
  answer: marks([position(string, fret)]),
  hint: "Use the Roman numeral to find the row, then follow the numbered string.",
});
const patternDetails = [
  [
    "Strings 2 and 5, two frets apart.",
    "Pick C on string 2 with your index finger and C on string 5 with your ring finger.",
  ],
  [
    "Strings 5 and 3, two frets apart.",
    "Move your index to the C your ring finger just played. Place your ring finger two frets higher on string 3.",
  ],
  [
    "String 3 to both outside strings, three frets apart.",
    "Play string 3 with your index, then reach each outside string in turn with your little finger. Move your hand as needed.",
  ],
  [
    "Both outside strings to string 4, two frets apart.",
    "Use your index on either outside string and your ring finger on string 4. The two outside roots are shared with Pattern 3.",
  ],
  [
    "Strings 4 and 2, three frets apart.",
    "Use your index on string 4 and your little finger on string 2. That second-string root starts Pattern 1 again.",
  ],
];
function patternNumber(
  id: string,
  pattern: number,
  start: number,
  board: Board,
): Exercise {
  return {
    id,
    kind: "choice",
    prompt: "Which pattern number matches the marked shape?",
    options: choices,
    answer: String(pattern),
    board,
    given: marks(shapeAt(pattern, start)),
    hint: "Start at the lower fret. Compare the strings at each end and count the gap between frets.",
  };
}
function sharedPair(pattern: number, start: number, i: number): Exercise[] {
  const previous = pattern === 1 ? 5 : pattern - 1;
  const previousStart = start - (previous === 3 || previous === 5 ? 3 : 2);
  const lower = shapeAt(previous, previousStart);
  const upper = shapeAt(pattern, start);
  const board = { first: previousStart, last: coordinates(upper.at(-1)!).fret };
  const source = upper[0];
  return [
    {
      id: `pair-${i}`,
      kind: "draw",
      prompt: `Pair ${i + 1} · Complete both shapes that share the given root.`,
      board,
      given: marks([source], "R"),
      answer: marks([...lower, ...upper].filter((key) => key !== source)),
      hint: "The marked root **ends one shape** and **begins the next**. When the overlap is on the outside strings, both outside roots are shared.",
    },
    patternNumber(`lower-${i}`, previous, previousStart, board),
    patternNumber(`upper-${i}`, pattern, start, board),
  ];
}
const sharedExercises = [
  [1, 5],
  [2, 7],
  [3, 6],
  [4, 5],
  [5, 7],
  [2, 6],
  [4, 6],
  [3, 5],
  [1, 8],
].flatMap(([pattern, start], i) => sharedPair(pattern, start, i));
function cycle(string: number, fret: number, i: number): Exercise[] {
  const seed = position(string, fret),
    root = pitchClass(seed);
  const board = { first: 1, last: 19 };
  const roots = rootLocations(root, board.last).filter(
    (key) => coordinates(key).fret >= board.first,
  );
  const chain = rootChain(root, board.first, board.last).filter(
    (shape) => shape.fret >= board.first && shape.end <= board.last,
  );
  return [
    {
      id: `chain-${i}`,
      kind: "draw",
      prompt: `Neck ${i + 1} · Work in both directions from the given root. Mark every occurrence within the diagram.`,
      board,
      given: marks([seed], "R"),
      answer: marks(roots.filter((key) => key !== seed)),
      hint: "Use the shared roots to move to the shapes on either side. Continue the 1–5 cycle to the ends of the diagram.",
    },
    {
      id: `number-chain-${i}`,
      kind: "spell",
      prompt:
        "Label the full shapes from low fret to high fret. The highlighted root begins the shape that extends toward the body.",
      board,
      keys: chain.map((shape) => shape.keys[0]),
      answers: chain.map((shape) => [String(shape.pattern)]),
      options: choices,
      given: marks(roots),
      hint: "Use the next root to the right. The strings and the fret gap identify the shape. The cycle repeats after Pattern 5.",
    },
  ];
}
const cycleExercises = [
  [4, 3],
  [0, 6],
  [4, 6],
  [0, 7],
  [3, 4],
  [2, 8],
  [4, 2],
  [2, 5],
  [1, 6],
].flatMap(([string, fret], i) => cycle(string, fret, i));
function buildPattern(pattern: number, root: number): Exercise {
  const start = patternStart(pattern, root);
  const roots = shapeAt(pattern, start);
  return {
    id: "build",
    kind: "draw",
    prompt: `Build **Pattern ${pattern}**. Start from the given root and add the remaining roots.`,
    board: {
      first: Math.max(0, start - 1),
      last: coordinates(roots.at(-1)!).fret + 1,
    },
    given: marks([roots[0]], "R"),
    answer: marks(roots.slice(1)),
    hint: "Use the same string numbers and fret gap you found in the example.",
  };
}
const naturalExercise = (string: number, last = 15): Exercise => ({
  id: `string-${string + 1}`,
  kind: "draw",
  prompt: `String ${string + 1} · Place the **natural letters** from the open string toward fret ${last}.`,
  board: { first: 0, last, strings: [string], showOpen: true },
  given: marks([position(string, 0)], openName(string)),
  answer: marks(
    naturalPositions(string, last).slice(1),
    (key) => namesAt(key)[0],
  ),
  palette: letters,
  hint: "Wrap from G back to A. Move one fret at B–C and E–F, and two at all other natural neighbors.",
});
const accidentalOptions = [
  ...new Set(
    stringPositions(5, 11)
      .flatMap(namesAt)
      .filter((name) => name.length > 1),
  ),
].sort();
const accidentalsExercise = (string: number, last = 15): Exercise => {
  const keys = stringPositions(string, last).filter(
    (key) => namesAt(key).length === 2,
  );
  return {
    id: `string-${string + 1}`,
    kind: "spell",
    prompt: `String ${string + 1} · Name each highlighted pitch, **sharp first**, then **flat**.`,
    board: { first: 0, last, strings: [string], showOpen: true },
    given: marks(naturalPositions(string, last), (key) => namesAt(key)[0]),
    keys,
    answers: keys.map(namesAt),
    options: accidentalOptions,
    hint: "Use the **lower natural** for the sharp and the **higher natural** for the flat.",
  };
};
const reverseExercise = (string: number): Exercise => {
  const keys = naturalPositions(string, 12).reverse();
  return {
    id: `string-${string + 1}`,
    kind: "spell",
    locate: true,
    prompt: `String ${string + 1} · Name the note at XII, then tap and label each natural position on the way back to the nut.`,
    board: {
      first: 0,
      last: 12,
      strings: [string],
      roman: true,
      showOpen: true,
    },
    keys,
    answers: keys.map(namesAt),
    options: letters,
    hint: "Fret XII repeats the open letter. In reverse, move one fret at C–B and F–E, and two between other natural neighbors.",
  };
};
const enharmonicTraining = stringPositions(5, 11)
  .map(namesAt)
  .filter((spellings) => spellings.length === 2)
  .flatMap((spellings) =>
    spellings.map(
      (answer, index): Exercise => ({
        id: `enharmonic-${answer}`,
        kind: "choice",
        prompt: `What is the **${index === 0 ? "sharp" : "flat"}** name for the pitch **${spellings[1 - index]}**?`,
        answer,
        options: accidentalOptions.filter((name) =>
          name.endsWith(answer.at(-1)!),
        ),
        hint: "Find the same key on a mental piano keyboard and name it from the natural on the other side.",
      }),
    ),
  );
const halfStepTraining: Exercise[] = ["B–C", "E–F", "C–B", "F–E"].map(
  (answer) => ({
    id: `half-${answer}`,
    kind: "choice",
    prompt: "Which pair of natural notes is **one half step** apart?",
    answer,
    options: [
      answer,
      ...(/^[BC]/.test(answer) ? ["F–G", "D–E", "A–B"] : ["A–G", "D–C", "B–A"]),
    ],
    hint: "On the piano, look for two neighboring white keys with no black key in between.",
  }),
);
const stepTraining = () =>
  stringOrder.flatMap((string) =>
    [3, 6, 9].flatMap((fret) =>
      [-2, -1, 1, 2].map(
        (step): Exercise => ({
          id: `step-${string}-${fret}-${step}`,
          kind: "draw",
          prompt: `Move **${step > 0 ? "up" : "down"} one ${Math.abs(step) === 1 ? "half step" : "whole step"}** from the given position.`,
          board: { first: fret - 2, last: fret + 2, strings: [string] },
          given: marks([position(string, fret)], "R"),
          answer: marks([position(string, fret + step)]),
          hint: "A half step moves one fret. A whole step moves two frets. Higher pitches are toward the body.",
        }),
      ),
    ),
  );

export const chapters: Chapter[] = [
  {
    id: "01",
    title: "Diagrams, Frets, and Strings",
    description: "Read diagrams, name open strings and measure distances.",
    sections: [
      {
        id: "read-the-neck",
        title: "Read the fretboard",
        blocks: [
          text(
            "Strings, nut and frets",
            "In a vertical diagram the strings run up and down, thickest on the left. The crossbars are **fret wires**. A heavy line at the headstock end represents the **nut**. An open string sounds without a fretting finger.",
            "Roman numerals identify frets toward the body. A diagram can show a small section of the neck. The first numeral tells you where it starts and often indicates the position of the index finger.",
            "Press between the wires, just behind the wire toward the body. Finger numbers\n\n1. Index\n2. Middle\n3. Ring\n4. Little finger",
          ),
          {
            kind: "diagram",
            title: "A diagram starting at fret V",
            board: { first: 5, last: 8, vertical: true, roman: true },
            marks: marks([position(3, 5)], "1"),
            explore: true,
            mirror: true,
          },
          text(
            "Left-handed diagrams",
            "Try Mirror to compare the standard diagram with a left-handed view. String and fret numbers stay the same when the drawing is flipped.",
          ),
        ],
        training: () =>
          [1, 5, 9].flatMap((first) =>
            stringOrder.flatMap((string) =>
              [0, 1, 2, 3].map((offset) =>
                fretReading(string, first + offset, first),
              ),
            ),
          ),
        exercises: [
          {
            id: "read-roman",
            kind: "draw",
            prompt: "Place your index finger on string 4 at fret VII.",
            board: { first: 5, last: 8, vertical: true, roman: true },
            answer: marks([position(3, 7)]),
            hint: "Start at V and count two spaces toward the body.",
          },
        ],
      },
      {
        id: "open-strings",
        title: "Name the open strings",
        blocks: [
          text(
            "Low E to high E",
            "The thickest, lowest-pitched string is 6. The thinnest, highest-pitched string is 1. Say E–A–D–G–B–E from 6 to 1. Moving up a string refers to pitch, even though your fretting hand moves toward the floor.",
            "A long diagram is often rotated onto its side. String 1 is at the top and fret numbers increase to the right.",
          ),
          describe(
            "Say each open string letter and number, then repeat in reverse.",
          ),
          play(
            "Pick each open string from 6 to 1, saying its letter. Repeat in reverse.",
          ),
        ],
      },
      {
        id: "label-strings",
        title: "Label the open strings",
        training: () =>
          [true, false].flatMap((vertical) =>
            stringOrder.map((string) =>
              openExercise(
                vertical,
                marks([position(string, 0)], openName(string)),
              ),
            ),
          ),
        blocks: [],
        exercises: [
          openExercise(true, marks([position(5, 0)], "E")),
          openExercise(false, marks([position(2, 0)], "G")),
        ],
      },
      {
        id: "distances",
        title: "Measure distances and recall strings",
        training: (exercise) =>
          exercise.id.startsWith("distance-")
            ? distanceTraining()
            : recallExercises,
        blocks: [
          text(
            "Count the fret spaces",
            "Two positions on the same fret are **zero frets apart**, even across different strings. Neighboring fret numbers are one fret apart. This is a physical measurement. Musical distance comes later.",
          ),
          describe("Say each answer aloud before entering it."),
        ],
        exercises: [...distances, ...recallExercises],
      },
    ],
  },
  {
    id: "02",
    title: "The Five Root Shapes",
    description: "Connect five overlapping patterns and move them to any root.",
    sections: [
      {
        id: "root-map",
        title: "Follow the roots",
        blocks: [
          text(
            "One root, many locations",
            "The root is the reference note for patterns you will build later. Neighboring occurrences of the same root form **five movable shapes**. These correspond to the CAGED system and the workbook calls them Patterns 1–5.",
          ),
          { kind: "roots", title: "Trace the whole neck" },
          describe(
            "Follow the pattern numbers from nut to body. Change from C to G, find where the cycle starts, and notice which roots the shapes share.",
          ),
        ],
      },
      ...patternDetails.map(([detail, instruction], index): Section => {
        const pattern = index + 1;
        return {
          id: `pattern-${pattern}`,
          title: `Pattern ${pattern}`,
          blocks: [
            text("Locate the root positions", detail),
            {
              kind: "roots" as const,
              title: `Explore Pattern ${pattern}`,
              pattern,
            },
            describe(
              "Name the strings from lower fret to higher fret and say how far apart the roots are.",
            ),
            play(`${instruction} Pick only the marked strings.`),
          ],
          exercises: [buildPattern(pattern, 9)],
          training: () =>
            Array.from({ length: 12 }, (_, root) =>
              buildPattern(pattern, root),
            ),
        };
      }),
      {
        id: "shared-roots",
        title: "Complete overlapping pairs",
        blocks: [
          text(
            "Exercise 4",
            "Complete the shape ending at the given root and the shape starting there, then **name them in order**.",
          ),
          {
            kind: "diagram",
            title: "Worked example · Patterns 2 and 3",
            board: { first: 3, last: 8 },
            marks: {
              ...marks([...shapeAt(2, 3), ...shapeAt(3, 5)]),
              [position(2, 5)]: "R",
            },
          },
          text(
            "Read the overlap",
            "The root on string 3 at fret V closes Pattern 2 and opens Pattern 3. From fret V, Pattern 3 reaches both outside strings at fret VIII.",
          ),
        ],
        exercises: sharedExercises,
        training: (exercise) =>
          choices.flatMap((pattern) =>
            [3, 5, 7, 9, 11, 13].flatMap((start, index) =>
              sharedPair(Number(pattern), start, index).filter(
                (item) => item.kind === exercise.kind,
              ),
            ),
          ),
      },
      {
        id: "full-cycle",
        title: "Build and play the cycle",
        blocks: [
          text(
            "Exercise 5",
            "The numbers always cycle in the same order. Depending on the root and available frets, the first complete shape may have any number. For C, Pattern 1 starts again at fret XIII.",
          ),
          {
            kind: "roots",
            title: "Worked example · follow the numbered cycle",
          },
          play(
            "After drawing each neck, work from nut to body on your guitar. Say each pattern number as you pick the roots. Focus on the shape and how it joins the next one.",
          ),
        ],
        exercises: cycleExercises,
        training: (exercise) =>
          stringOrder.flatMap((string) =>
            [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13].flatMap((fret, index) =>
              cycle(string, fret, index).filter(
                (item) => item.kind === exercise.kind,
              ),
            ),
          ),
      },
    ],
  },
  {
    id: "03",
    title: "Whole Steps and Half Steps",
    description:
      "Build the musical alphabet across the piano and all six strings.",
    sections: [
      {
        id: "alphabet",
        training: (exercise) =>
          exercise.id === "double-name" ? enharmonicTraining : [],
        title: "The musical alphabet",
        blocks: [
          text(
            "Seven letters, twelve pitches",
            "**A, B, C, D, E, F and G** repeat in order. The seven white keys in each piano octave are the natural notes. Starting on C, those keys make C major. Diatonic means belonging to the scale in use. The other pitches are non-diatonic.",
            "- A **sharp (♯)** raises a letter by one half step.\n- A **flat (♭)** lowers it by one half step.\n- A **natural (♮)** cancels an accidental and restores the unaltered letter.\n\nThe black key between C and D can be named **C♯** or **D♭**.",
          ),
          { kind: "piano", title: "Hear the twelve pitches" },
          describe(
            "Say what each accidental does. Find the key you reach by raising C or lowering D.",
          ),
        ],
        exercises: [
          {
            id: "natural",
            kind: "choice",
            prompt:
              "Which sign restores the natural letter after a sharp or flat?",
            options: ["♯", "♭", "♮"],
            answer: "♮",
            hint: "Look for the sign that cancels the previous alteration.",
          },
          {
            id: "double-name",
            kind: "choice",
            prompt: "What is the flat name for the same pitch as C♯?",
            options: ["B♭", "D♭", "E♭"],
            answer: "D♭",
            hint: "Start with the natural directly above C♯, then lower it by one half step.",
          },
        ],
      },
      {
        id: "step-sizes",
        training: (exercise) =>
          exercise.kind === "draw" ? stepTraining() : halfStepTraining,
        title: "Whole steps and half steps",
        blocks: [
          text(
            "Use one string at a time",
            "A **half step** is one fret along a string or one key along the piano, counting black keys. A **whole step** is two half steps. **B–C** and **E–F** are natural half steps. All other adjacent natural letters are a whole step apart.",
          ),
          { kind: "steps", title: "Compare the string and keyboard" },
          describe(
            "Say both natural half-step pairs aloud, then name them in reverse.",
          ),
        ],
        exercises: [
          {
            id: "natural-half",
            kind: "choice",
            prompt: "Which pair is a natural half step?",
            options: ["A–B", "D–E", "E–F", "G–A"],
            answer: "E–F",
            hint: "Look for adjacent white keys with no black key between them.",
          },
          {
            id: "whole",
            kind: "draw",
            prompt: "Move up one whole step from the marked note on string 5.",
            board: { first: 2, last: 6, strings: [4] },
            given: marks([position(4, 3)], "C"),
            answer: marks([position(4, 5)]),
            hint: "Higher means toward the body. Count two fret spaces.",
          },
        ],
      },
      {
        id: "draw-naturals",
        title: "Draw and name the natural notes",
        blocks: [
          text(
            "Exercise 6",
            "Each string is like a small keyboard starting on a different natural note. Follow the alphabet from the open note and use the two natural half-step pairs to place letters.",
          ),
          {
            kind: "diagram",
            title: "Worked example · string 6",
            board: { first: 0, last: 15, strings: [5], showOpen: true },
            marks: marks(naturalPositions(5, 15), (key) => namesAt(key)[0]),
          },
        ],
        exercises: stringOrder
          .slice(1)
          .map((string) => naturalExercise(string)),
        training: () =>
          stringOrder.flatMap((string) =>
            [8, 10, 12, 15].map((last) => naturalExercise(string, last)),
          ),
      },
      {
        id: "add-accidentals",
        title: "Fill the gaps with accidentals",
        blocks: [
          text(
            "Exercise 7",
            "Between natural notes a whole step apart, name the intervening pitch in both directions. The naturals from your previous drawing are already in place.",
          ),
          {
            kind: "diagram",
            title: "Worked example · string 6",
            board: { first: 0, last: 15, strings: [5], showOpen: true },
            marks: marks(stringPositions(5, 15), (key) =>
              namesAt(key).join(" / "),
            ),
          },
        ],
        exercises: stringOrder
          .slice(1)
          .map((string) => accidentalsExercise(string)),
        training: () =>
          stringOrder.flatMap((string) =>
            [7, 9, 12, 15].map((last) => accidentalsExercise(string, last)),
          ),
      },
      {
        id: "spell-backward",
        title: "Spell backward from fret XII",
        blocks: [
          text(
            "Exercise 8",
            "At the twelfth fret each string repeats its open note an octave higher. Start there and work toward the nut. Use F–E and C–B for descending half steps. The remaining neighboring natural letters descend by two frets.",
          ),
          {
            kind: "diagram",
            title: "Worked example · string 6",
            board: {
              first: 0,
              last: 12,
              strings: [5],
              roman: true,
              showOpen: true,
            },
            marks: marks(naturalPositions(5, 12), (key) => namesAt(key)[0]),
          },
          play(
            "On each string, play the naturals from open up to the highest comfortable fret. Say each note and fret. Listen for the half steps and notice the size of each movement.",
          ),
        ],
        exercises: stringOrder.slice(1).map(reverseExercise),
        training: () => stringOrder.map(reverseExercise),
      },
    ],
  },
];
