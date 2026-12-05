import {
  ArrowLeft,
  ArrowRight,
  CircleCheck,
  Check,
  Expand,
  Guitar,
  Minimize,
  Type,
} from "lucide-react";
import { useRef, useState } from "react";
import { recordGameResult, useStore } from "../../app/store";
import type { useFullscreen } from "../../infrastructure/fullscreen";
import { coordinates, pitchClass, positions } from "../../shared/music";
import { Fretboard } from "./Fretboard";
import { FretboardSettings } from "./FretboardSettings";
import { configSchema, type Settings } from "./model";
import { naturals, notes } from "./note-names";
import { useTrainerOrientation } from "./trainer-hooks";
import "./note-finder.css";
import "./name-note.css";

function startQuestion(settings: Settings, previous?: number) {
  const config = configSchema.parse(settings);
  const accidentals = settings.nameNoteAccidentals;
  const options = accidentals ? notes.map((_, pitch) => pitch) : naturals;
  const eligible = positions(config.frets, config.open).filter(
    (key) => key !== previous && options.includes(pitchClass(key)),
  );
  const source = eligible[Math.floor(Math.random() * eligible.length)];
  return { id: crypto.randomUUID(), config, accidentals, options, source };
}

export function NameNote({
  fullscreen,
}: {
  fullscreen: ReturnType<typeof useFullscreen>;
}) {
  const { data } = useStore();
  return data && <Quiz settings={data.settings} fullscreen={fullscreen} />;
}

function Quiz({
  fullscreen,
  settings,
}: {
  fullscreen: ReturnType<typeof useFullscreen>;
  settings: Settings;
}) {
  const { busy, update, data } = useStore();
  const history =
    data?.gameResults?.filter(({ game }) => game === "name-note") ?? [];
  const [question, setQuestion] = useState(() => startQuestion(settings));
  const [selection, setSelection] = useState(0);
  const wheel = useRef<HTMLDivElement>(null);
  const [answer, setAnswer] = useState<number | null>(null);
  const [number, setNumber] = useState(1);
  const [score, setScore] = useState({ correct: 0, answered: 0 });
  const checked = answer !== null;
  const { string, fret } = coordinates(question.source);
  const correct = pitchClass(question.source);
  const mode = settings.nameNoteMode;
  const isCorrect = answer === correct;
  useTrainerOrientation(settings.trainerOrientation);

  function selectIndex(index: number) {
    const next = Math.max(0, Math.min(question.options.length - 1, index));
    const view = wheel.current;
    const rowHeight =
      view?.firstElementChild?.getBoundingClientRect().height ?? 1;
    view?.scrollTo({ top: next * rowHeight, behavior: "instant" });
    setSelection(next);
  }

  return (
    <section className="trainer name-note" aria-label="Name the Note">
      <header className="trainer-head">
        <a
          className="icon-button exit"
          href="#/home"
          aria-label="Exit training"
        >
          <ArrowLeft size={20} />
        </a>
        <span className="trainer-title">Name the Note</span>
        {history.length > 0 && (
          <span title="All-time score">
            {history.filter(({ correct }) => correct).length}/{history.length}{" "}
            all time
          </span>
        )}
        <div className="trainer-tools">
          <FretboardSettings
            noteExercise={{
              ...question.config,
              accidentals: question.accidentals,
              setting: "nameNoteAccidentals",
            }}
          />
          <button
            className="icon-button"
            aria-label={
              fullscreen.focused ? "Exit fullscreen" : "Enter fullscreen"
            }
            onClick={() => void fullscreen.toggle()}
          >
            {fullscreen.focused ? <Minimize size={20} /> : <Expand size={20} />}
          </button>
        </div>
      </header>
      <div className="name-note-form" data-mode={mode}>
        <div className="trainer-board name-note-stage">
          <div className="finder-prompt name-note-prompt">
            <h1>Which note is this?</h1>
            <fieldset
              className="finder-mode"
              aria-label="Question mode"
              disabled={busy}
            >
              {(["board", "text"] as const).map((option) => (
                <label key={option}>
                  <input
                    type="radio"
                    name="question-mode"
                    checked={mode === option}
                    onChange={() => {
                      void update((state) => ({
                        ...state,
                        settings: { ...state.settings, nameNoteMode: option },
                      }));
                    }}
                  />
                  {option === "board" ? (
                    <>
                      <Guitar size={16} aria-hidden="true" /> Fretboard
                    </>
                  ) : (
                    <>
                      <Type size={16} aria-hidden="true" /> Text
                    </>
                  )}
                </label>
              ))}
            </fieldset>
          </div>
          <div className="name-note-progress">
            <span>Question {number}</span>
            <span
              aria-label={`${score.correct} correct out of ${score.answered} answered`}
            >
              <CircleCheck size={16} aria-hidden="true" />
              {score.correct}/{score.answered}
            </span>
          </div>
          {mode === "board" ? (
            <Fretboard
              round={{
                ...question,
                selected: [],
                expected: [],
                status: "active",
              }}
              settings={settings}
              readOnly
            />
          ) : (
            <div className="note-question-position">
              <span>
                String <strong>{string + 1}</strong>
              </span>
              <span>
                Fret <strong>{fret}</strong>
              </span>
            </div>
          )}
        </div>
        <footer className="name-note-controls">
          <div className="name-note-picker">
            <div
              className="name-note-wheel"
              key={question.id}
              ref={wheel}
              role="listbox"
              aria-label="Choose a note"
              aria-activedescendant={`note-option-${selection}`}
              aria-disabled={checked}
              tabIndex={0}
              onScroll={(event) => {
                if (checked) return;
                const view = event.currentTarget;
                const rowHeight =
                  view.firstElementChild?.getBoundingClientRect().height ?? 1;
                setSelection(
                  Math.max(
                    0,
                    Math.min(
                      question.options.length - 1,
                      Math.round(view.scrollTop / rowHeight),
                    ),
                  ),
                );
              }}
              onKeyDown={(event) => {
                if (checked) return;
                const next = {
                  ArrowDown: selection + 1,
                  ArrowUp: selection - 1,
                  Home: 0,
                  End: question.options.length - 1,
                }[event.key];
                if (next === undefined) return;
                event.preventDefault();
                selectIndex(next);
              }}
            >
              {question.options.map((pitch, index) => (
                <div
                  key={pitch}
                  id={`note-option-${index}`}
                  role="option"
                  aria-selected={selection === index}
                  onClick={() => {
                    if (!checked) selectIndex(index);
                  }}
                >
                  {notes[pitch]}
                </div>
              ))}
            </div>
          </div>
          <div
            className="name-note-result"
            role="status"
            data-result={
              checked ? (isCorrect ? "correct" : "incorrect") : undefined
            }
          >
            {fullscreen.notice ||
              (checked
                ? isCorrect
                  ? "Correct!"
                  : `Answer: ${notes[correct]}`
                : "")}
          </div>
          <div className="name-note-actions">
            {!checked && (
              <button
                type="button"
                className="primary"
                disabled={busy}
                onClick={() => {
                  const pitch = question.options[selection];
                  void recordGameResult({
                    id: question.id,
                    game: "name-note",
                    correct: pitch === correct,
                  });
                  setAnswer(pitch);
                  setScore((previous) => ({
                    correct: previous.correct + Number(pitch === correct),
                    answered: previous.answered + 1,
                  }));
                }}
              >
                <Check size={18} /> Check
              </button>
            )}
            <button
              type="button"
              className={checked ? "primary" : "secondary"}
              disabled={busy}
              onClick={() => {
                setQuestion(startQuestion(settings, question.source));
                setNumber((value) => value + 1);
                setSelection(0);
                setAnswer(null);
              }}
            >
              {checked ? "Next" : "Skip"} <ArrowRight size={18} />
            </button>
          </div>
        </footer>
      </div>
    </section>
  );
}
