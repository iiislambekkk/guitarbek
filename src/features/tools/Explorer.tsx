import { useState } from "react";
import { noteName, presetGroups } from "../tuner/tunings";

const notes = ["C", "C♯", "D", "E♭", "E", "F", "F♯", "G", "A♭", "A", "B♭", "B"];
const degrees = [
  "1",
  "♭2",
  "2",
  "♭3",
  "3",
  "4",
  "♯4",
  "5",
  "♭6",
  "6",
  "♭7",
  "7",
];
const patterns: Record<"Scale" | "Chord", Record<string, number[]>> = {
  Scale: {
    "Major (Ionian)": [0, 2, 4, 5, 7, 9, 11],
    "Natural minor (Aeolian)": [0, 2, 3, 5, 7, 8, 10],
    Dorian: [0, 2, 3, 5, 7, 9, 10],
    Phrygian: [0, 1, 3, 5, 7, 8, 10],
    Lydian: [0, 2, 4, 6, 7, 9, 11],
    Mixolydian: [0, 2, 4, 5, 7, 9, 10],
    Locrian: [0, 1, 3, 5, 6, 8, 10],
    "Harmonic minor": [0, 2, 3, 5, 7, 8, 11],
    "Melodic minor (ascending)": [0, 2, 3, 5, 7, 9, 11],
    "Major pentatonic": [0, 2, 4, 7, 9],
    "Minor pentatonic": [0, 3, 5, 7, 10],
    Blues: [0, 3, 5, 6, 7, 10],
    Chromatic: Array.from({ length: 12 }, (_, index) => index),
  },
  Chord: {
    Major: [0, 4, 7],
    Minor: [0, 3, 7],
    Diminished: [0, 3, 6],
    Augmented: [0, 4, 8],
    Sus2: [0, 2, 7],
    Sus4: [0, 5, 7],
    "Power chord": [0, 7],
    Maj7: [0, 4, 7, 11],
    Min7: [0, 3, 7, 10],
    "Dominant 7": [0, 4, 7, 10],
    Min7b5: [0, 3, 6, 10],
    Dim7: [0, 3, 6, 9],
    Add9: [0, 2, 4, 7],
  },
};
const tunings = presetGroups.flatMap(({ tunings }) => tunings);

export function Explorer() {
  const [root, setRoot] = useState(0);
  const [mode, setMode] = useState<"Scale" | "Chord" | "Intervals">("Scale");
  const [scale, setScale] = useState("Major (Ionian)");
  const [chord, setChord] = useState("Major");
  const [intervals, setIntervals] = useState([0, 7]);
  const [labels, setLabels] = useState("Notes");
  const [tuning, setTuning] = useState("standard");
  const [selected, setSelected] = useState<{ open: number; fret: number }>();
  const current = tunings.find(({ id }) => id === tuning) ?? tunings[0];
  const active =
    mode === "Intervals"
      ? intervals
      : mode === "Scale"
        ? patterns.Scale[scale]
        : patterns.Chord[chord];
  const degree = (interval: number) => {
    if (mode === "Chord" && chord === "Augmented" && interval === 8)
      return "♯5";
    if (mode === "Chord" && chord === "Dim7" && interval === 9) return "𝄫7";
    if (mode === "Chord" && chord === "Add9" && interval === 2) return "9";
    if (
      ((mode === "Chord" && ["Diminished", "Dim7", "Min7b5"].includes(chord)) ||
        (mode === "Scale" && scale === "Locrian")) &&
      interval === 6
    )
      return "♭5";
    return degrees[interval];
  };
  const label = (interval: number) =>
    labels === "Notes" ? notes[(root + interval) % 12] : degree(interval);
  const frets = Array.from({ length: 25 }, (_, fret) => fret);

  return (
    <div className="tool-stack">
      <section className="tool-card">
        <div className="tool-controls">
          <label>
            Root{" "}
            <select
              value={root}
              onChange={(e) => setRoot(Number(e.target.value))}
            >
              {notes.map((note, index) => (
                <option value={index} key={note}>
                  {note}
                </option>
              ))}
            </select>
          </label>
          <label>
            Mode{" "}
            <select
              value={mode}
              onChange={(e) => setMode(e.target.value as typeof mode)}
            >
              <option>Scale</option>
              <option>Chord</option>
              <option>Intervals</option>
            </select>
          </label>
          {mode !== "Intervals" && (
            <label>
              {mode}{" "}
              <select
                value={mode === "Scale" ? scale : chord}
                onChange={(e) =>
                  (mode === "Scale" ? setScale : setChord)(e.target.value)
                }
              >
                {Object.keys(patterns[mode]).map((name) => (
                  <option key={name}>{name}</option>
                ))}
              </select>
            </label>
          )}
          <label>
            Labels{" "}
            <select value={labels} onChange={(e) => setLabels(e.target.value)}>
              <option>Notes</option>
              <option>Degrees</option>
            </select>
          </label>
          <label>
            Tuning{" "}
            <select
              value={tuning}
              onChange={(e) => {
                setTuning(e.target.value);
                setSelected(undefined);
              }}
            >
              {presetGroups.map((group) => (
                <optgroup key={group.name} label={group.name}>
                  {group.tunings.map(({ id, name }) => (
                    <option key={id} value={id}>
                      {name}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>
        </div>
        <div className="explorer-legend">
          {mode === "Intervals"
            ? degrees.map((value, interval) => (
                <button
                  key={value}
                  disabled={interval === 0}
                  aria-pressed={active.includes(interval)}
                  onClick={() =>
                    setIntervals(
                      active.includes(interval)
                        ? active.filter((i) => i !== interval)
                        : [...active, interval],
                    )
                  }
                >
                  {value}
                </button>
              ))
            : active.map((interval) => (
                <span key={interval} data-root={interval === 0}>
                  {label(interval)}
                </span>
              ))}
        </div>
      </section>
      <section className="tool-card">
        <h3>Open strings to fret 24</h3>
        <div
          className="explorer-scroll"
          tabIndex={0}
          aria-label="Scrollable guitar fretboard"
        >
          <table className="explorer-board">
            <thead>
              <tr>
                <th scope="col">String</th>
                {frets.map((fret) => (
                  <th scope="col" key={fret}>
                    {fret}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[...current.notes].reverse().map((open, string) => (
                <tr key={string}>
                  <th scope="row">{noteName(open)}</th>
                  {frets.map((fret) => {
                    const interval = (open + fret - root + 12) % 12;
                    const match = active.includes(interval);
                    return (
                      <td
                        key={fret}
                        data-marker={[
                          3, 5, 7, 9, 12, 15, 17, 19, 21, 24,
                        ].includes(fret)}
                      >
                        <button
                          aria-label={`String ${string + 1}, fret ${fret}, ${noteName(open + fret)}`}
                          data-match={match}
                          data-root={interval === 0}
                          onClick={() => setSelected({ open, fret })}
                        >
                          {match ? (
                            label(interval)
                          ) : (
                            <span aria-hidden="true">·</span>
                          )}
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p role="status">
          {selected
            ? `${noteName(selected.open + selected.fret)} · Fret ${selected.fret} · Degree ${degree((selected.open + selected.fret - root + 12) % 12)}`
            : "Select a fret to inspect its note and degree."}
        </p>
      </section>
    </div>
  );
}
