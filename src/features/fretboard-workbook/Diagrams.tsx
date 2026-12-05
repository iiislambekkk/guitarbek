import { useEffect, useRef, useState, type CSSProperties } from "react";
import { position, pitchClass, coordinates } from "../../shared/music";
import { useSelectionSound } from "../fretboard-trainer/trainer-hooks";
import {
  type Board,
  type Labels,
  cellName,
  marks,
  namesAt,
  naturalPositions,
  naturals,
  notes,
  openName,
  roman,
  rootChain,
  rootLocations,
  patternStart,
} from "./model";

type DiagramProps = {
  board: Board;
  labels: Labels;
  onTap?: (key: number) => void;
  fixed?: Labels;
  active?: number;
  highlighted?: readonly number[];
  shared?: readonly number[];
  wrong?: readonly number[];
  mirrored?: boolean;
  wideNotes?: boolean;
};

export function WorkbookBoard({
  board,
  labels,
  onTap,
  fixed,
  active,
  highlighted,
  shared,
  wrong,
  mirrored,
  wideNotes,
}: DiagramProps) {
  const view = useRef<HTMLDivElement>(null);
  const { first, last, vertical, showOpen } = board;
  const focus = active ?? highlighted?.[0];
  const focusEnd = active ?? highlighted?.at(-1);
  useEffect(() => {
    const scroller = view.current;
    const target = scroller?.querySelector<HTMLElement>(
      `[data-workbook-position="${focus}"]`,
    );
    if (!scroller || !target) return;
    const bounds = scroller.getBoundingClientRect();
    const cell = target.getBoundingClientRect();
    const end =
      scroller
        .querySelector<HTMLElement>(`[data-workbook-position="${focusEnd}"]`)
        ?.getBoundingClientRect() ?? cell;
    const axisWidth =
      scroller.querySelector(".wb-axis-leading")?.getBoundingClientRect()
        .width ?? 0;
    const left = Math.min(cell.left, end.left);
    const right = Math.max(cell.right, end.right);
    if (left < bounds.left + axisWidth || right > bounds.right) {
      scroller.scrollLeft +=
        left -
        bounds.left -
        axisWidth -
        Math.max(0, bounds.width - axisWidth - (right - left)) / 2;
    }
  }, [focus, focusEnd, first, last]);
  const available = board.strings ?? [0, 1, 2, 3, 4, 5];
  const strings =
    Boolean(vertical) !== Boolean(mirrored)
      ? [...available].reverse()
      : available;
  const frets = Array.from({ length: last - first + 1 }, (_, i) => first + i);
  function cell(string: number, fret: number) {
    const key = position(string, fret);
    const label = labels[key];
    const content = (
      <span>
        {label?.includes(" / ")
          ? label.split(" / ").map((name) => <small key={name}>{name}</small>)
          : label}
      </span>
    );
    const state = [
      fret === 1 && first === 0 ? "nut" : "",
      fret === 0 ? "open" : "",
      label ? "marked" : "",
      highlighted?.includes(key) ? "highlight" : "",
      shared?.includes(key) ? "shared" : "",
      key === active ? "target" : "",
      wrong?.includes(key) ? "wrong" : "",
    ].join(" ");
    const props = {
      "data-workbook-position": key,
      className: `wb-cell ${state}`,
      "aria-label": `${cellName(key)}${label ? `, ${label}` : ""}${key === active ? ", current target" : ""}`,
    };
    return onTap && !(fixed && key in fixed) ? (
      <button
        key={key}
        type="button"
        {...props}
        aria-pressed={label ? true : undefined}
        onClick={() => onTap(key)}
      >
        {content}
      </button>
    ) : (
      <span key={key} {...props}>
        {content}
      </span>
    );
  }
  const fretLabel = (fret: number) => (
    <span key={fret} className="wb-axis">
      {fret === 0 ? "Open" : board.roman ? (roman[fret] ?? fret) : fret}
    </span>
  );
  const stringLabel = (string: number) => (
    <span
      key={string}
      className={`wb-axis${vertical ? "" : " wb-axis-leading"}`}
    >
      {string + 1}
      {showOpen ? ` · ${openName(string)}` : ""}
    </span>
  );
  return (
    <div
      className="wb-board-scroll"
      ref={view}
      role="group"
      aria-label={
        vertical ? "Vertical fretboard diagram" : "Horizontal fretboard diagram"
      }
      tabIndex={vertical ? undefined : 0}
    >
      <div
        className={`wb-board ${vertical ? "vertical" : ""} ${wideNotes ? "wide-notes" : ""}`}
        style={
          {
            "--wb-cols": vertical ? strings.length : frets.length,
          } as CSSProperties
        }
      >
        <span />
        {vertical ? strings.map(stringLabel) : frets.map(fretLabel)}
        {vertical
          ? frets.flatMap((fret) => [
              fretLabel(fret),
              ...strings.map((string) => cell(string, fret)),
            ])
          : strings.flatMap((string) => [
              stringLabel(string),
              ...frets.map((fret) => cell(string, fret)),
            ])}
      </div>
    </div>
  );
}

export function Diagram({
  board,
  labels,
  explore,
  mirror,
}: {
  board: Board;
  labels: Labels;
  explore?: boolean;
  mirror?: boolean;
}) {
  const [mirrored, setMirrored] = useState(false);
  const [active, setActive] = useState<number>();
  const sound = useSelectionSound(explore);
  return (
    <>
      {mirror && (
        <button
          type="button"
          className="secondary"
          aria-pressed={mirrored}
          onClick={() => setMirrored(!mirrored)}
        >
          Mirror for left-handed view
        </button>
      )}
      <WorkbookBoard
        board={board}
        labels={labels}
        mirrored={mirrored}
        active={active}
        wideNotes={Object.values(labels).some((label) => label.includes(" / "))}
        onTap={
          explore
            ? (key) => {
                setActive(key);
                sound(key);
              }
            : undefined
        }
      />
      {explore && (
        <p role="status">
          {active === undefined
            ? "Tap a position to hear it and read its coordinates."
            : cellName(active)}
        </p>
      )}
    </>
  );
}

export function RootExplorer({ pattern }: { pattern?: number }) {
  const [root, setRoot] = useState(0);
  const [selected, setSelected] = useState<number>();
  const sound = useSelectionSound(true);
  const last = 24;
  const chain = rootChain(root, 0, last).filter(
    (item) => item.fret >= 0 && item.end <= last,
  );
  const shape = pattern
    ? chain.find(
        (item) =>
          item.pattern === pattern && item.fret === patternStart(pattern, root),
      )
    : chain.find((item) => item.fret === selected);
  const index = shape ? chain.indexOf(shape) : -1;
  const shared = shape?.keys.filter(
    (key) =>
      chain[index - 1]?.keys.includes(key) ||
      chain[index + 1]?.keys.includes(key),
  );
  const first = pattern && shape ? Math.max(0, shape.fret - 3) : 0;
  const end = pattern && shape ? Math.min(last, shape.end + 3) : last;
  const adjacent = [chain[index - 1], chain[index + 1]].filter(
    (item) => item && index >= 0,
  );
  const roots = rootLocations(root, last).filter((key) => {
    const fret = coordinates(key).fret;
    return (
      fret >= first &&
      fret <= end &&
      (!pattern ||
        shape?.keys.includes(key) ||
        adjacent.some((item) => item.keys.includes(key)))
    );
  });
  return (
    <>
      <label className="wb-select">
        Root note
        <select
          value={root}
          onChange={(event) => {
            setRoot(Number(event.target.value));
            setSelected(undefined);
          }}
        >
          {notes.map((name, i) => (
            <option key={name} value={i}>
              {name}
            </option>
          ))}
        </select>
      </label>
      <WorkbookBoard
        board={{ first, last: end }}
        labels={marks(roots, "R")}
        highlighted={shape?.keys}
        shared={shared}
        onTap={sound}
      />
      {!pattern && (
        <div className="wb-patterns" aria-label="Patterns from nut to body">
          {chain.map((item) => (
            <button
              type="button"
              key={item.fret}
              className="secondary"
              aria-pressed={shape === item}
              onClick={() =>
                setSelected(shape === item ? undefined : item.fret)
              }
            >
              <strong>{item.pattern}</strong>
              <small>
                {Math.max(item.fret, 0)}–{Math.min(item.end, last)}
              </small>
            </button>
          ))}
        </div>
      )}
      <p aria-live="polite">
        {shape
          ? `Pattern ${shape.pattern} · ${shape.keys.map(cellName).join(" · ")}. Outlined roots are shared with neighboring patterns.`
          : "Scroll the neck to see frets 0–24. Select a pattern number to trace it and see which roots it shares."}
      </p>
    </>
  );
}

const whiteKeys = [0, 2, 4, 5, 7, 9, 11, 12];
const blackKeys = [
  [1, 1],
  [3, 2],
  [6, 4],
  [8, 5],
  [10, 6],
];
export function Piano({
  active,
  onNote,
}: {
  active?: number;
  onNote: (note: number) => void;
}) {
  function key(pitch: number, black: boolean, gap?: number) {
    const name = notes[pitch % 12];
    return (
      <button
        type="button"
        key={pitch}
        className={black ? "black" : "white"}
        aria-label={pitch === 12 ? "C, next octave" : name}
        aria-pressed={active === pitch}
        style={gap === undefined ? undefined : { left: `${gap * 12.5}%` }}
        onClick={() => onNote(pitch)}
      >
        {black ? <span aria-hidden="true">•</span> : name}
      </button>
    );
  }
  return (
    <div
      className="wb-piano"
      role="group"
      aria-label="Piano keyboard from C to the next C"
    >
      {whiteKeys.map((pitch) => key(pitch, false))}
      {blackKeys.map(([pitch, gap]) => key(pitch, true, gap))}
    </div>
  );
}

export function KeyboardExample({ linked = false }: { linked?: boolean }) {
  const [active, setActive] = useState<number>();
  const [previous, setPrevious] = useState<number>();
  const [string, setString] = useState(4);
  const sound = useSelectionSound(true);
  const openPitch = pitchClass(position(string, 0));
  const start = (12 - openPitch) % 12;
  const begin = position(string, start);
  const end = start + 12;
  // Use the same guitar notes to sound both diagrams when they are linked.
  function select(pitch: number) {
    setPrevious(active);
    setActive(pitch);
    sound(linked ? begin + pitch : position(2, 5 + pitch));
  }
  const distance =
    active !== undefined && previous !== undefined
      ? Math.abs(active - previous)
      : undefined;
  return (
    <>
      {linked && (
        <label className="wb-select">
          Guitar string{" "}
          <select
            value={string}
            onChange={(event) => {
              setString(Number(event.target.value));
              setPrevious(undefined);
              setActive(undefined);
            }}
          >
            {[5, 4, 3, 2, 1, 0].map((s) => (
              <option key={s} value={s}>
                {s + 1} · {openName(s)}
              </option>
            ))}
          </select>
        </label>
      )}
      <Piano active={active} onNote={select} />
      {linked && (
        <WorkbookBoard
          board={{ first: start, last: end, strings: [string], showOpen: true }}
          labels={marks(
            naturalPositions(string, end).filter((key) => key >= begin),
            (key) => namesAt(key)[0],
          )}
          active={active === undefined ? undefined : begin + active}
          onTap={(key) => select(key - begin)}
        />
      )}
      <p role="status">
        {active === undefined
          ? linked
            ? "Tap two notes in succession to measure the distance in half steps."
            : "Tap a key to hear it and see its name."
          : `${notes[active % 12]}${linked && distance !== undefined ? ` · ${distance === 2 ? "1 whole step (2 half steps)" : distance === 1 ? "1 half step" : `${distance} half steps`}` : naturals.includes(active % 12) ? " · Natural note" : " · Two spellings for one pitch"}`}
      </p>
    </>
  );
}
