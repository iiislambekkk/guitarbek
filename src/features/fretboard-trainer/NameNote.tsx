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
import { stepQuestion } from "./note-steps";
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

export function NoteSteps({
  fullscreen,
}: {
  fullscreen: ReturnType<typeof useFullscreen>;
}) {
  const { data } = useStore();
  return (
    data && <Quiz settings={data.settings} fullscreen={fullscreen} steps />
  );
}

function Quiz({
  fullscreen,
  settings,
  steps = false,
}: {
  fullscreen: ReturnType<typeof useFullscreen>;
  settings: Settings;
  steps?: boolean;
}) {
  const { busy, update, data } = useStore();
  const game = steps ? "note-steps" : "name-note";
  const title = steps ? "Note Steps" : "Name the Note";
  const mistakes = useRef(new Map<string, number>());
  const history =
    data?.gameResults?.filter((result) => result.game === game) ?? [];
  function nextQuestion(previous?: number) {
    if (!steps) return { ...startQuestion(settings, previous), step: null };
    const step = stepQuestion(settings, mistakes.current, previous);
    return {
      id: crypto.randomUUID(),
      config: step.config,
      source: step.source,
      accidentals: true,
      options: notes.map((_, pitch) => pitch),
      step,
    };
  }
  const [question, setQuestion] = useState(() => nextQuestion());
  const [selection, setSelection] = useState(steps ? -1 : 0);
  const wheel = useRef<HTMLDivElement>(null);
  const [answer, setAnswer] = useState<number | null>(null);
  const [number, setNumber] = useState(1);
  const [score, setScore] = useState({ correct: 0, answered: 0 });
  const checked = answer !== null;
  const { string, fret } = coordinates(question.source);
  const step = question.step;
  const correct = pitchClass(question.source + (step?.offset ?? 0));
  const modeSetting = steps ? "noteStepsMode" : "nameNoteMode";
  const mode = settings[modeSetting];
  const isCorrect = answer === correct;
  const direction = (step?.offset ?? 0) < 0 ? "down" : "up";
  const distance = Math.abs(step?.offset ?? 0);
  const path =
    step && checked
      ? Array.from({ length: distance + 1 }, (_, index) => {
          const spellings =
            notes[
              pitchClass(step.source + Math.sign(step.offset) * index)
            ].split(" / ");
          return direction === "down" ? spellings.at(-1) : spellings[0];
        }).join(" → ")
      : null;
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
    <section className="trainer name-note" aria-label={title}>
      <header className="trainer-head">
        <a
          className="icon-button exit"
          href="#/home"
          aria-label="Exit training"
        >
          <ArrowLeft size={20} />
        </a>
        <span className="trainer-title">{title}</span>
        {history.length > 0 && (
          <span title="All-time score">
            {history.filter(({ correct }) => correct).length}/{history.length}{" "}
            all time
          </span>
        )}
        <div className="trainer-tools">
          {step ? (
            <FretboardSettings
              noteSteps={{
                ...step.config,
                noteStepsDirection: step.direction,
                noteStepsDistance: step.distance,
              }}
            />
          ) : (
            <FretboardSettings
              noteExercise={{
                ...question.config,
                accidentals: question.accidentals,
                setting: "nameNoteAccidentals",
              }}
            />
          )}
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
            <h1>
              {step ? (
                <>
                  From {notes[pitchClass(step.source)]}, go {direction}{" "}
                  {distance} {distance === 1 ? "fret" : "frets"}
                </>
              ) : (
                "Which note is this?"
              )}
            </h1>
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
                        settings: { ...state.settings, [modeSetting]: option },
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
          {step && (
            <p className="finder-hint">Name the note on the same string.</p>
          )}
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
          {steps ? (
            <div
              className="note-steps-options"
              role="group"
              aria-label="Choose a note"
            >
              {question.options.map((pitch, index) => (
                <button
                  key={pitch}
                  type="button"
                  className="secondary"
                  aria-pressed={selection === index}
                  disabled={checked}
                  data-correct={(checked && pitch === correct) || undefined}
                  onClick={() => setSelection(index)}
                >
                  {notes[pitch]}
                </button>
              ))}
            </div>
          ) : (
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
          )}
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
          {path && (
            <p className="note-steps-path" aria-label="Note sequence">
              {path}
            </p>
          )}
          <div className="name-note-actions">
            {!checked && (
              <button
                type="button"
                className="primary"
                disabled={busy || selection < 0}
                onClick={() => {
                  const pitch = question.options[selection];
                  void recordGameResult({
                    id: question.id,
                    game,
                    correct: pitch === correct,
                  });
                  if (step) {
                    const count = mistakes.current.get(step.transition) ?? 0;
                    mistakes.current.set(
                      step.transition,
                      Math.max(0, count + (pitch === correct ? -1 : 1)),
                    );
                  }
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
                setQuestion(nextQuestion(question.source));
                setNumber((value) => value + 1);
                setSelection(steps ? -1 : 0);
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
