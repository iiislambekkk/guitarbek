import {
  ArrowRight,
  Check,
  Expand,
  Minimize,
  RotateCcw,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import { recordGameResult, useStore } from "../../app/store";
import {
  android,
  isMobileBrowser,
  type useFullscreen,
} from "../../infrastructure/fullscreen";
import {
  coordinates,
  pitchClass,
  position,
  positions,
  strings,
} from "../../shared/music";
import { Fretboard } from "./Fretboard";
import { FretboardSettings } from "./FretboardSettings";
import type { Settings } from "./model";
import { useSelectionSound, useTrainerOrientation } from "./trainer-hooks";
import { notes, naturals } from "./note-names";
import "./note-finder.css";

const emptyAnswers = () => strings.map(() => "");

function startRound(settings: Settings, previous?: number) {
  const { frets, open, noteFinderAccidentals: accidentals } = settings;
  const pitches = (
    accidentals ? notes.map((_, pitch) => pitch) : naturals
  ).filter((pitch) => pitch !== previous);
  const pitch = pitches[Math.floor(Math.random() * pitches.length)];
  return {
    id: crypto.randomUUID(),
    pitch,
    config: {
      frets,
      open,
      numbers: settings.numbers,
      labels: settings.labels,
      inlays: settings.inlays,
    },
    accidentals,
    expected: positions(frets, open).filter((key) => pitchClass(key) === pitch),
  };
}

function parseAnswer(
  value: string,
  string: number,
  frets: number,
  open: boolean,
) {
  const tokens = value
    .trim()
    .split(/[\s,]+/)
    .filter(Boolean);
  const validTokens = tokens.filter(
    (token) =>
      /^\d+$/.test(token) &&
      Number(token) >= (open ? 0 : 1) &&
      Number(token) <= frets,
  );
  return {
    keys: [
      ...new Set(validTokens.map((token) => position(string, Number(token)))),
    ],
    valid: validTokens.length === tokens.length,
  };
}

function formatFrets(keys: number[]) {
  return keys
    .map((key) => coordinates(key).fret)
    .sort((a, b) => a - b)
    .join(", ");
}

export function NoteFinder({
  fullscreen,
}: {
  fullscreen: ReturnType<typeof useFullscreen>;
}) {
  const { data } = useStore();
  return data && <Game settings={data.settings} fullscreen={fullscreen} />;
}

function Game({
  settings,
  fullscreen,
}: {
  settings: Settings;
  fullscreen: ReturnType<typeof useFullscreen>;
}) {
  const { busy, update, data } = useStore();
  const solved =
    data?.gameResults?.filter(({ game }) => game === "note-finder").length ?? 0;
  const [round, setRound] = useState(() => startRound(settings));
  const [answers, setAnswers] = useState(emptyAnswers);
  const [checked, setChecked] = useState(false);
  const mode = settings.noteFinderMode;
  const { frets, open } = round.config;
  const parsed = answers.map((value, string) =>
    parseAnswer(value, string, frets, open),
  );
  const selected = parsed.flatMap(({ keys }) => keys);
  const invalid = parsed.some(({ valid }) => !valid);
  const missed = round.expected.filter((key) => !selected.includes(key)).length;
  const wrong = selected.filter((key) => !round.expected.includes(key)).length;
  const completed = checked && !invalid && missed === 0 && wrong === 0;
  useTrainerOrientation(android ? "landscape" : undefined);
  useEffect(() => {
    if (android) return;
    return () => screen.orientation?.unlock?.();
  }, []);
  const playSelection = useSelectionSound(settings.playSelectedNote);

  function toggle(key: number) {
    const { string } = coordinates(key);
    const keys = parsed[string].keys;
    const next = keys.includes(key)
      ? keys.filter((value) => value !== key)
      : [...keys, key];
    if (!keys.includes(key)) playSelection(key);
    setChecked(false);
    setAnswers(
      answers.map((value, index) =>
        index === string ? formatFrets(next) : value,
      ),
    );
  }

  function clear() {
    setAnswers(emptyAnswers());
    setChecked(false);
  }

  return (
    <section className="trainer note-finder" aria-label="Note Finder">
      <header className="trainer-head">
        <a
          className="icon-button exit"
          href="#/home"
          aria-label="Exit training"
        >
          <X size={20} />
        </a>
        <span className="trainer-title">Note Finder</span>
        {solved > 0 && <span>{solved} solved</span>}
        <div className="trainer-tools">
          <FretboardSettings
            noteExercise={{
              frets,
              open,
              accidentals: round.accidentals,
              setting: "noteFinderAccidentals",
            }}
          />
          <button
            className="icon-button"
            aria-label={
              fullscreen.focused ? "Exit fullscreen" : "Enter fullscreen"
            }
            onClick={() => void fullscreen.toggle(isMobileBrowser())}
          >
            {fullscreen.focused ? <Minimize size={20} /> : <Expand size={20} />}
          </button>
        </div>
      </header>
      <form
        className="finder-form"
        onSubmit={(event) => {
          event.preventDefault();
          if (completed || busy) return;
          setChecked(true);
          if (!invalid && missed === 0 && wrong === 0) {
            void recordGameResult({
              id: round.id,
              game: "note-finder",
              correct: true,
            });
          }
        }}
      >
        <div className="trainer-board">
          <div className="finder-prompt">
            <h1>
              Find every <strong>{notes[round.pitch]}</strong>
            </h1>
            <fieldset
              className="finder-mode"
              aria-label="Answer mode"
              disabled={busy}
            >
              {(["board", "input"] as const).map((option) => (
                <label key={option}>
                  <input
                    type="radio"
                    name="answer-mode"
                    checked={mode === option}
                    onChange={() => {
                      if (option === "board" && invalid) {
                        setAnswers(
                          answers.map((answer, index) =>
                            parsed[index].valid
                              ? answer
                              : formatFrets(parsed[index].keys),
                          ),
                        );
                        setChecked(false);
                      }
                      void update((s) => ({
                        ...s,
                        settings: { ...s.settings, noteFinderMode: option },
                      }));
                    }}
                  />
                  {option === "board" ? "Fretboard" : "Fret input"}
                </label>
              ))}
            </fieldset>
          </div>
          {mode === "board" ? (
            <>
              <div className="board-caption">
                <span>Select every matching position</span>
                <span>{frets} frets</span>
              </div>
              <Fretboard
                round={{
                  ...round,
                  source: null,
                  selected,
                  status: completed ? "completed" : "active",
                }}
                settings={settings}
                onToggle={toggle}
              />
            </>
          ) : (
            <>
              <p className="finder-hint" id="finder-hint">
                Enter frets {open ? 0 : 1}–{frets} separated by spaces or
                commas.{open ? " Use 0 for an open string." : ""}
              </p>
              <div className="finder-inputs">
                {strings.map((name, string) => (
                  <label key={name}>
                    <span>
                      <small>String {string + 1}</small>
                      {name}
                    </span>
                    <input
                      type="text"
                      autoComplete="off"
                      spellCheck={false}
                      value={answers[string]}
                      readOnly={completed}
                      aria-describedby="finder-hint"
                      aria-invalid={checked && !parsed[string].valid}
                      onChange={(event) => {
                        const value = event.target.value;
                        setAnswers(
                          answers.map((answer, index) =>
                            index === string ? value : answer,
                          ),
                        );
                        setChecked(false);
                      }}
                    />
                  </label>
                ))}
              </div>
            </>
          )}
        </div>
        <footer className="train-actions">
          <div
            role="status"
            className={checked && !completed ? "error-text" : "feedback"}
          >
            {fullscreen.notice ||
              (completed
                ? "Round complete"
                : checked
                  ? invalid
                    ? `Enter fret numbers from ${open ? 0 : 1} to ${frets}.`
                    : `${missed} missed · ${wrong} incorrect`
                  : "")}
          </div>
          <div className="action-buttons">
            {completed ? (
              <button
                type="button"
                className="primary"
                disabled={busy}
                onClick={() => {
                  setRound(startRound(settings, round.pitch));
                  clear();
                }}
              >
                Next <ArrowRight size={18} />
              </button>
            ) : (
              <>
                <button
                  type="button"
                  className="secondary"
                  disabled={answers.every((value) => !value)}
                  onClick={clear}
                >
                  <RotateCcw size={16} /> Clear
                </button>
                <button type="submit" className="primary" disabled={busy}>
                  <Check size={18} /> Check
                </button>
              </>
            )}
          </div>
        </footer>
      </form>
    </section>
  );
}
