import { useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowLeft, ArrowRight, Check, ChevronRight } from "lucide-react";
import Markdown from "react-markdown";
import { recordGameResult, useStore } from "../../app/store";
import { chapters } from "./chapters";
import { Diagram, KeyboardExample, RootExplorer } from "./Diagrams";
import { ExerciseCard } from "./Exercises";
import type { Block, Exercise, Section } from "./model";
import {
  finishExercise,
  finishStep,
  useWorkbookProgress,
  visitStep,
} from "./progress";
import "./workbook.css";

const course = "#/workbook";
type Step = {
  path: string;
  section: Section;
} & (
  | { kind: "reading" | "play"; blocks: Block[] }
  | {
      kind: "exercise";
      exercise: Exercise;
      exerciseId: string;
      number: number;
      total: number;
    }
);

function sectionSteps(chapter: string, section: Section): Step[] {
  const path = `${chapter}/${section.id}`;
  const exercises = section.exercises ?? [];
  const isPlay = (block: Block) =>
    block.kind === "practice" && block.mode === "Play";
  const reading = section.blocks.filter(
    (block) => !exercises.length || !isPlay(block),
  );
  const play = exercises.length ? section.blocks.filter(isPlay) : [];
  return [
    ...(reading.length
      ? [{ kind: "reading" as const, path, section, blocks: reading }]
      : []),
    ...exercises.map((exercise, index) => ({
      kind: "exercise" as const,
      path: `${path}--${exercise.id}`,
      section,
      exercise,
      exerciseId: `${path}/${exercise.id}`,
      number: index + 1,
      total: exercises.length,
    })),
    ...(play.length
      ? [
          {
            kind: "play" as const,
            path: `${path}--play`,
            section,
            blocks: play,
          },
        ]
      : []),
  ];
}

const units = chapters.map((chapter) => ({
  ...chapter,
  steps: chapter.sections.flatMap((section) =>
    sectionSteps(chapter.id, section),
  ),
}));
type Unit = (typeof units)[number];

const href = (path: string) => `${course}/${path}`;
const pageTitle = (step: Step) =>
  step.kind === "play" ? "Play on your guitar" : step.section.title;

function Meter({ value, label }: { value: number; label: string }) {
  return (
    <div className="wb-meter">
      <progress aria-label={label} value={value} max={100} />
      <span>{value}%</span>
    </div>
  );
}

function StudyBlock({
  block,
  standalone,
}: {
  block: Block;
  standalone?: boolean;
}) {
  if (block.kind === "practice") {
    return (
      <section className="wb-reading">
        {!standalone && <h3>{block.mode}</h3>}
        <div className="wb-markdown">
          <Markdown>{block.text}</Markdown>
        </div>
      </section>
    );
  }
  let content: ReactNode;
  switch (block.kind) {
    case "text":
      content = (
        <div className="wb-markdown">
          <Markdown>{block.markdown}</Markdown>
        </div>
      );
      break;
    case "diagram":
      content = (
        <Diagram
          board={block.board}
          labels={block.marks}
          explore={block.explore}
          mirror={block.mirror}
        />
      );
      break;
    case "roots":
      content = <RootExplorer pattern={block.pattern} />;
      break;
    case "piano":
      content = <KeyboardExample />;
      break;
    case "steps":
      content = <KeyboardExample linked />;
      break;
  }
  return (
    <section className={block.kind === "text" ? "wb-reading" : "wb-example"}>
      <h3>{block.title}</h3>
      {content}
    </section>
  );
}

function Training({ pool, onExit }: { pool: Exercise[]; onExit: () => void }) {
  const heading = useRef<HTMLHeadingElement>(null);
  const [round, setRound] = useState(() => ({
    id: crypto.randomUUID(),
    index: Math.floor(Math.random() * pool.length),
    number: 1,
  }));
  const exercise = pool[round.index];
  const solved = useStore(
    (state) =>
      state.data?.gameResults?.filter(
        ({ game }) => game === "workbook-practice",
      ).length ?? 0,
  );
  useEffect(() => heading.current?.focus(), [round.number]);
  function next() {
    const offset = 1 + Math.floor(Math.random() * (pool.length - 1));
    setRound({
      id: crypto.randomUUID(),
      index: (round.index + offset) % pool.length,
      number: round.number + 1,
    });
  }
  return (
    <>
      <header className="wb-step-heading">
        <div>
          <p>Training · Round {round.number}</p>
          {solved > 0 && <p>{solved} solved in practice</p>}
          <h2 ref={heading} tabIndex={-1}>
            Practice
          </h2>
        </div>
        <button type="button" className="quiet" onClick={onExit}>
          <ArrowLeft size={16} /> Back to exercise
        </button>
      </header>
      <div className="wb-exercise">
        <ExerciseCard
          key={round.number}
          exercise={exercise}
          onPass={() =>
            void recordGameResult({
              id: round.id,
              game: "workbook-practice",
              correct: true,
            })
          }
          onContinue={next}
          continueLabel="Next round"
          onSkip={next}
        />
      </div>
    </>
  );
}

function ChapterScreen({
  unit,
  step,
  isDone,
  go,
}: {
  unit: Unit;
  step: Step;
  isDone: (step: Step) => boolean;
  go: (path?: string) => void;
}) {
  const [pool, setPool] = useState<Exercise[]>();
  const trainButton = useRef<HTMLButtonElement>(null);
  const index = unit.steps.indexOf(step);
  const previous = unit.steps[index - 1];
  const next =
    unit.steps[index + 1] ??
    unit.steps.find((candidate) => candidate !== step && !isDone(candidate));
  const done = Math.round(
    (unit.steps.filter(isDone).length / unit.steps.length) * 100,
  );
  const training =
    step.kind === "exercise" && step.section.training?.(step.exercise);
  const outline = unit.sections.flatMap((section) => {
    const start = unit.steps.find((candidate) => candidate.section === section);
    return start ? [start] : [];
  });
  useEffect(() => visitStep(step.path), [step.path]);

  function advance() {
    if (step.kind !== "exercise") finishStep(step.path);
    go(next?.path);
  }

  return (
    <>
      <div className="wb-lesson-nav">
        <a className="wb-back" href={course} aria-label="Workbook">
          <ArrowLeft size={20} />
        </a>
        <header className="wb-chapter-header">
          <h1 tabIndex={-1}>{unit.title}</h1>
          <Meter value={done} label="Chapter progress" />
        </header>
        {!pool && (
          <details className="wb-contents">
            <summary>Contents</summary>
            <ol>
              {outline.map((entry) => (
                <li key={entry.path}>
                  <a
                    href={href(entry.path)}
                    aria-current={
                      entry.section === step.section ? "step" : undefined
                    }
                  >
                    {entry.section.title}
                  </a>
                </li>
              ))}
            </ol>
          </details>
        )}
      </div>
      <div className="wb-step-layout" hidden={Boolean(pool)}>
        <header className="wb-step-heading">
          <div>
            <p>
              {step.kind === "exercise"
                ? step.total > 1
                  ? `Exercise · ${step.number} of ${step.total}`
                  : "Exercise"
                : step.kind === "play"
                  ? "Practice"
                  : "Theory"}
            </p>
            <h2>{pageTitle(step)}</h2>
          </div>
          {training && training.length > 1 && (
            <button
              type="button"
              className="secondary"
              ref={trainButton}
              onClick={() => setPool(training)}
            >
              Train
            </button>
          )}
        </header>
        {step.kind === "exercise" ? (
          <section className="wb-exercise" aria-label="Exercise">
            <ExerciseCard
              exercise={step.exercise}
              onPass={() => finishExercise(step.exerciseId)}
              completed={isDone(step)}
              onContinue={advance}
              continueLabel={next ? "Continue" : "Finish chapter"}
              previousHref={previous ? href(previous.path) : undefined}
            />
          </section>
        ) : (
          <div
            className="wb-study"
            aria-label={step.kind === "play" ? "Guitar practice" : "Theory"}
          >
            {step.blocks.map((block, i) => (
              <StudyBlock
                key={i}
                block={block}
                standalone={step.kind === "play"}
              />
            ))}
          </div>
        )}
        {step.kind !== "exercise" && (
          <footer className="wb-dock wb-footer">
            {previous && (
              <a className="quiet" href={href(previous.path)}>
                <ArrowLeft size={16} /> Back
              </a>
            )}
            <button type="button" className="primary" onClick={advance}>
              {next ? "Continue" : "Finish chapter"} <ArrowRight size={17} />
            </button>
          </footer>
        )}
      </div>
      {pool && (
        <Training
          pool={pool}
          onExit={() => {
            setPool(undefined);
            requestAnimationFrame(() => trainButton.current?.focus());
          }}
        />
      )}
    </>
  );
}

export function Workbook({
  chapterId,
  stepId,
}: {
  chapterId?: string;
  stepId?: string;
}) {
  const { progress, writeError } = useWorkbookProgress();
  const page = useRef<HTMLElement>(null);
  const unit = units.find((item) => item.id === chapterId);
  const isDone = (step: Step) =>
    step.kind === "exercise"
      ? progress.exercises.includes(step.exerciseId)
      : progress.steps.includes(step.path);
  const firstOpen = (unit: Unit) => unit.steps.find((item) => !isDone(item));
  const step =
    unit?.steps.find((item) => item.path === `${chapterId}/${stepId}`) ??
    (unit &&
      (unit.steps.find((item) => item.path === progress.last) ??
        firstOpen(unit) ??
        unit.steps[0]));
  const done = units.filter((item) => item.steps.every(isDone)).length;
  const total = Math.round(
    (units.reduce(
      (sum, item) => sum + item.steps.filter(isDone).length / item.steps.length,
      0,
    ) /
      units.length) *
      100,
  );
  const lastUnit = units.find((item) =>
    item.steps.some((candidate) => candidate.path === progress.last),
  );
  const lastStep = lastUnit?.steps.find(
    (candidate) => candidate.path === progress.last,
  );
  const nextUnfinished = units.map(firstOpen).find(Boolean);
  const finishedLastChapter =
    lastUnit &&
    lastStep === lastUnit.steps.at(-1) &&
    lastUnit.steps.every(isDone);
  const resume =
    (finishedLastChapter ? (nextUnfinished ?? lastStep) : lastStep) ??
    nextUnfinished ??
    units[0].steps[0];

  useEffect(() => {
    window.scrollTo(0, 0);
    page.current?.querySelector("h1")?.focus({ preventScroll: true });
  }, [chapterId, stepId]);

  return (
    <section ref={page} className="page wb">
      {writeError && (
        <p role="alert">
          Progress is available for this session. Local storage could not save
          it.
        </p>
      )}
      {unit && step ? (
        <ChapterScreen
          key={step.path}
          unit={unit}
          step={step}
          isDone={isDone}
          go={(path) => {
            location.hash = path ? href(path) : course;
          }}
        />
      ) : (
        <>
          <a className="wb-back" href="#/home">
            <ArrowLeft size={17} /> Home
          </a>
          <header className="wb-overview">
            <h1 tabIndex={-1}>Fretboard Workbook</h1>
            <div className="wb-course-progress">
              <p>
                {done} of {units.length} chapters completed
              </p>
              <Meter value={total} label="Course progress" />
            </div>
            <a className="primary" href={href(resume.path)}>
              {done === units.length
                ? "Review course"
                : progress.last
                  ? "Continue learning"
                  : "Start course"}{" "}
              <ArrowRight size={17} />
            </a>
          </header>
          <nav className="wb-chapters" aria-label="Course chapters">
            {units.map((item) => {
              const value = Math.round(
                (item.steps.filter(isDone).length / item.steps.length) * 100,
              );
              const target = firstOpen(item) ?? item.steps[0];
              return (
                <a
                  className="wb-chapter-row"
                  key={item.id}
                  href={href(target.path)}
                >
                  <span className="wb-chapter-index">{item.id}</span>
                  <span className="wb-chapter-copy">
                    <strong>{item.title}</strong>
                    <span className="wb-description">{item.description}</span>
                    <Meter
                      value={value}
                      label={`Chapter ${item.id} progress`}
                    />
                  </span>
                  {value === 100 ? (
                    <Check size={18} aria-label="Completed" />
                  ) : (
                    <ChevronRight size={18} aria-hidden="true" />
                  )}
                </a>
              );
            })}
          </nav>
        </>
      )}
    </section>
  );
}
