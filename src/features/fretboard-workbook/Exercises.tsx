import { useState } from "react";
import { ArrowLeft, Check, Eraser, RotateCcw } from "lucide-react";
import Markdown from "react-markdown";
import { WorkbookBoard } from "./Diagrams";
import {
  type Exercise,
  type Labels,
  cellName,
  checkDrawing,
  dot,
} from "./model";

function Options({
  options,
  selected,
  onSelect,
}: {
  options: readonly string[];
  selected?: string;
  onSelect: (value: string) => void;
}) {
  return (
    <div className="wb-options">
      {options.map((value) => (
        <button
          type="button"
          className="secondary"
          key={value}
          aria-pressed={selected === value}
          onClick={() => onSelect(value)}
        >
          {value}
        </button>
      ))}
    </div>
  );
}
export function ExerciseCard({
  exercise,
  onPass,
  completed = false,
  onContinue,
  continueLabel = "Continue",
  onSkip,
  previousHref,
}: {
  exercise: Exercise;
  onPass: () => void;
  completed?: boolean;
  onContinue: () => void;
  continueLabel?: string;
  onSkip?: () => void;
  previousHref?: string;
}) {
  const [selected, setSelected] = useState<string>();
  const [tool, setTool] = useState(
    exercise.kind === "draw" ? (exercise.palette?.[0] ?? dot) : "",
  );
  const [drawing, setDrawing] = useState<Labels>({});
  const [spelled, setSpelled] = useState<string[]>([]);
  const [location, setLocation] = useState<number>();
  const [slot, setSlot] = useState(0);
  const [message, setMessage] = useState(completed ? "Exercise complete." : "");
  const [wrong, setWrong] = useState<number[]>([]);
  const [passed, setPassed] = useState(completed);
  const key =
    exercise.kind === "spell" && !passed
      ? exercise.keys[spelled.length]
      : undefined;
  const locate =
    exercise.kind === "spell" &&
    exercise.locate &&
    spelled.length > 0 &&
    key !== undefined;
  const fixed = exercise.given;
  const labels = { ...fixed, ...drawing };
  function clearFeedback() {
    setMessage("");
    setWrong([]);
  }
  function reset() {
    setSelected(undefined);
    setDrawing({});
    setSpelled([]);
    setLocation(undefined);
    setSlot(0);
    setPassed(false);
    setTool(exercise.kind === "draw" ? (exercise.palette?.[0] ?? dot) : "");
    clearFeedback();
  }
  function toggle(position: number) {
    clearFeedback();
    const current = { ...drawing };
    if (tool === "" || current[position] === tool) delete current[position];
    else current[position] = tool;
    setDrawing(current);
  }
  function pass() {
    setPassed(true);
    setMessage("Correct. Exercise complete.");
    onPass();
  }
  function check() {
    if (exercise.kind === "draw") {
      const { missing, wrong } = checkDrawing(exercise.answer, drawing);
      if (!missing.length && !wrong.length) return pass();
      setWrong(wrong);
      setMessage(
        `${wrong.length ? `${wrong.length} marked ${wrong.length === 1 ? "position needs" : "positions need"} correction. ` : ""}${missing.length ? `${missing.length} ${missing.length === 1 ? "position is" : "positions are"} still missing. ` : ""}${exercise.hint}`,
      );
    } else if (exercise.kind === "choice") {
      if (selected === exercise.answer) return pass();
      setMessage(`Try again. ${exercise.hint}`);
    } else if (key !== undefined) {
      if (locate && location !== key) {
        setWrong(location === undefined ? [] : [location]);
        setMessage(`Check your fret position. ${exercise.hint}`);
        return;
      }
      const expected = exercise.answers[spelled.length];
      if (selected !== expected[slot]) {
        setMessage(`Try again. ${exercise.hint}`);
        return;
      }
      setSelected(undefined);
      if (slot + 1 < expected.length) {
        setDrawing({ ...drawing, [key]: selected });
        setSlot(slot + 1);
        setMessage(
          "Sharp name is correct. Now choose the flat name for this pitch.",
        );
        return;
      }
      const label = slot ? `${drawing[key]} / ${selected}` : selected;
      setDrawing({ ...drawing, [key]: label });
      setSpelled([...spelled, label]);
      setLocation(undefined);
      setSlot(0);
      if (spelled.length + 1 === exercise.keys.length) pass();
      else
        setMessage(
          exercise.locate
            ? "Correct. Find the next natural position toward the nut."
            : "Correct. Continue to the next highlighted position.",
        );
    }
  }

  return (
    <>
      <div className="wb-markdown wb-prompt">
        <Markdown>{exercise.prompt}</Markdown>
      </div>
      {exercise.kind === "draw" && exercise.palette && (
        <div className="wb-palette">
          <Options
            options={exercise.palette}
            selected={tool}
            onSelect={setTool}
          />
          <button
            type="button"
            className="secondary"
            aria-label="Erase"
            aria-pressed={tool === ""}
            onClick={() => setTool("")}
          >
            <Eraser size={16} />
          </button>
        </div>
      )}
      {exercise.board && (
        <WorkbookBoard
          board={exercise.board}
          labels={labels}
          fixed={fixed}
          active={locate ? location : key}
          highlighted={
            exercise.kind === "draw"
              ? Object.keys(fixed ?? {}).map(Number)
              : undefined
          }
          wideNotes={
            exercise.kind === "spell" && exercise.answers[0]?.length > 1
          }
          wrong={wrong}
          onTap={
            exercise.kind === "draw" && !passed
              ? toggle
              : locate
                ? (position) => {
                    setLocation(position);
                    clearFeedback();
                  }
                : undefined
          }
        />
      )}
      {exercise.kind === "spell" && key !== undefined && (
        <p className="wb-target">
          {spelled.length + 1} / {exercise.keys.length} ·{" "}
          {locate
            ? location === undefined
              ? "Tap the next natural position"
              : cellName(location)
            : cellName(key)}
          {exercise.answers[spelled.length].length > 1 &&
            (slot ? " · Flat name" : " · Sharp name")}
        </p>
      )}
      {exercise.kind !== "draw" && !passed && (
        <Options
          options={exercise.options}
          selected={selected}
          onSelect={(value) => {
            setSelected(value);
            clearFeedback();
          }}
        />
      )}
      <div className="wb-dock">
        <div
          className="wb-feedback"
          role="status"
          data-correct={passed || undefined}
        >
          {passed && <Check size={17} aria-hidden="true" />}
          {message && (
            <div className="wb-markdown">
              <Markdown>{message}</Markdown>
            </div>
          )}
        </div>
        <div className="wb-actions">
          {previousHref && (
            <a
              className="quiet wb-step-back"
              href={previousHref}
              aria-label="Previous step"
            >
              <ArrowLeft size={18} />
            </a>
          )}
          <button
            type="button"
            className="primary"
            onClick={passed ? onContinue : check}
            disabled={
              !passed &&
              (exercise.kind === "draw"
                ? !Object.keys(drawing).length
                : selected === undefined || (locate && location === undefined))
            }
          >
            {passed ? continueLabel : "Check answer"}
          </button>
          <button type="button" className="secondary" onClick={reset}>
            <RotateCcw size={15} /> {passed ? "Repeat" : "Reset"}
          </button>
          {onSkip && !passed && (
            <button type="button" className="quiet" onClick={onSkip}>
              Skip round
            </button>
          )}
        </div>
      </div>
    </>
  );
}
