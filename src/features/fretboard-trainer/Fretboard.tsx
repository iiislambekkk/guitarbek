import {
  useEffect,
  useRef,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import { coordinates, position, strings } from "../../shared/music";
import type { Round, Settings } from "./model";

export function Fretboard({
  round,
  settings,
  onToggle,
  readOnly = false,
  busy = false,
}: {
  round: Pick<Round, "id" | "config" | "status" | "selected" | "expected"> & { source: number | null };
  settings: Settings;
  onToggle?: (key: number) => void;
  readOnly?: boolean;
  busy?: boolean;
}) {
  const scroll = useRef<HTMLDivElement>(null);
  const gesture = useRef<{
    x: number;
    y: number;
    left: number;
    key: number;
  } | null>(null);
  const { frets, open } = round.config;
  const columns = frets + (open ? 1 : 0);
  const revealed = round.status === "surrendered";
  const locked = readOnly || round.status !== "active";
  useEffect(() => {
    const view = scroll.current;
    if (!view) return;
    const target = view.querySelector<HTMLElement>(".source");
    if (target) {
      const bounds = view.getBoundingClientRect();
      const spot = target.getBoundingClientRect();
      view.scrollLeft +=
        spot.left - bounds.left - (bounds.width - spot.width) / 2;
    }
  }, [round.id]);
  function keyboard(
    event: KeyboardEvent<HTMLButtonElement>,
    string: number,
    fret: number,
  ) {
    const step = {
      ArrowUp: [-1, 0],
      ArrowDown: [1, 0],
      ArrowLeft: [0, -1],
      ArrowRight: [0, 1],
    }[event.key];
    if (!step) return;
    event.preventDefault();
    scroll.current
      ?.querySelector<HTMLButtonElement>(
        `[data-position="${position(Math.min(5, Math.max(0, string + step[0])), Math.min(frets, Math.max(open ? 0 : 1, fret + step[1])))}"]`,
      )
      ?.focus();
  }
  function release(event: PointerEvent<HTMLButtonElement>, key: number) {
    const start = gesture.current;
    gesture.current = null;
    if (
      start?.key === key &&
      Math.hypot(event.clientX - start.x, event.clientY - start.y) < 10 &&
      Math.abs((scroll.current?.scrollLeft ?? 0) - start.left) < 5 &&
      !locked &&
      !busy
    )
      onToggle?.(key);
  }
  return (
    <div
      className={`board-frame${settings.simpleDesign ? " simple-board" : ""}`}
    >
      {settings.labels && (
        <div className="string-labels" aria-hidden="true">
          <span />
          {strings.map((name, i) => (
            <span key={name}>
              {name.endsWith("E") ? (i === 0 ? "e" : "E") : name}
            </span>
          ))}
        </div>
      )}
      <div className="board-scroll" ref={scroll} aria-label="Guitar fretboard">
        <div
          className="board"
          data-open={open || undefined}
          style={{
            gridTemplateColumns: `repeat(${columns}, minmax(0,1fr))`,
            minWidth: `calc(${columns} * var(--cell-width))`,
          }}
        >
          {Array.from({ length: columns }, (_, i) => {
            const fret = i + (open ? 0 : 1);
            return (
              <span className="fret-number" key={fret}>
                {settings.numbers ? fret : ""}
              </span>
            );
          })}
          <svg
            className="fret-lines"
            viewBox="0 50 1000 500"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            {Array.from({ length: columns }, (_, i) => (
              <line
                key={i}
                x1={(1000 * i) / columns}
                x2={(1000 * i) / columns}
                y1="50"
                y2="550"
                className={i === (open ? 1 : 0) ? "nut" : "fret"}
              />
            ))}
            {strings.map((name, i) => (
              <line
                key={name}
                x1="0"
                x2="1000"
                y1={50 + 100 * i}
                y2={50 + 100 * i}
                className="string"
              />
            ))}
            {settings.inlays &&
              Array.from({ length: columns }, (_, i) => {
                const fret = i + (open ? 0 : 1);
                const octave = fret > 0 && fret % 12 === 0;
                const ys = octave
                  ? [200, 400]
                  : [3, 5, 7, 9].includes(fret % 12)
                    ? [300]
                    : [];
                return ys.map((y) => (
                  <line
                    key={`${fret}-${y}`}
                    x1={(1000 * (i + 0.5)) / columns}
                    x2={(1000 * (i + 0.5)) / columns}
                    y1={y}
                    y2={y}
                    className="inlay"
                  />
                ));
              })}
          </svg>
          {strings.flatMap((name, string) =>
            Array.from({ length: columns }, (_, i) => {
              const fret = i + (open ? 0 : 1),
                key = position(string, fret);
              const source = key === round.source,
                selected = round.selected.includes(key),
                correct = round.expected.includes(key);
              const state = source
                ? "source"
                : revealed
                  ? correct
                    ? selected
                      ? "correct"
                      : "missing"
                    : selected
                      ? "wrong"
                      : ""
                  : selected
                    ? "selected"
                    : "";
              const description = {
                source: "source note",
                correct: "correct selection",
                missing: "missed answer",
                wrong: "incorrect selection",
                selected: "selected",
                "": "",
              }[state];
              return (
                <button
                  type="button"
                  key={key}
                  className={`spot ${state}`}
                  data-position={key}
                  aria-label={`${name}, fret ${fret}${description ? ", " + description : ""}`}
                  aria-pressed={source ? undefined : selected}
                  aria-disabled={locked || source || busy}
                  tabIndex={locked ? -1 : 0}
                  onKeyDown={(e) => keyboard(e, string, fret)}
                  onPointerDown={(e) => {
                    gesture.current = {
                      x: e.clientX,
                      y: e.clientY,
                      left: scroll.current?.scrollLeft ?? 0,
                      key,
                    };
                  }}
                  onPointerCancel={() => {
                    gesture.current = null;
                  }}
                  onPointerUp={(e) => {
                    if (!source) release(e, key);
                  }}
                  onClick={(e) => {
                    if (e.detail === 0 && !locked && !busy && !source)
                      onToggle?.(key);
                  }}
                >
                  {state && (
                    <span aria-hidden="true">
                      {state === "correct"
                        ? "✓"
                        : state === "missing"
                          ? "+"
                          : state === "wrong"
                            ? "×"
                            : ""}
                    </span>
                  )}
                </button>
              );
            }),
          )}
        </div>
      </div>
    </div>
  );
}
export function describePosition(key: number) {
  const { string, fret } = coordinates(key);
  return `${strings[string]}, fret ${fret}`;
}
