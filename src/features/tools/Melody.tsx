import { useEffect, useRef, useState } from "react";
import { Play, RotateCw, Undo2 } from "lucide-react";
import { generateMelody, majorKeys, melodyLengths } from "./melody-model";
import "./melody.css";

const historyKey = "guitarbek:melody-history";

type HistoryEntry = ReturnType<typeof generateMelody> & {
  completedAt: number;
  key: number;
  answer?: (number | null)[];
  checked?: boolean | number[];
  result?: "solved" | "revealed";
};

type Archive = { active: number; entries: HistoryEntry[] };

function readArchive(): Archive {
  try {
    const entries = JSON.parse(localStorage.getItem(historyKey) ?? "[]");
    if (Array.isArray(entries) && entries.length) {
      return { active: entries[0].completedAt, entries };
    }
    if (
      entries?.entries?.some(
        (entry: HistoryEntry) => entry.completedAt === entries.active,
      )
    ) {
      return entries;
    }
  } catch {
    // The exercise is still available when local storage is unavailable.
  }
  const entry = { ...generateMelody(), completedAt: Date.now(), key: 0 };
  return { active: entry.completedAt, entries: [entry] };
}

export function Melody() {
  const [archive, setArchive] = useState(readArchive);
  const [cursor, setCursor] = useState(0);
  const [editingSlot, setEditingSlot] = useState(false);
  const [audioError, setAudioError] = useState(false);
  const [historyError, setHistoryError] = useState(false);
  const audio = useRef<AudioContext | null>(null);
  const output = useRef<GainNode | null>(null);
  const exercise = useRef<HTMLElement | null>(null);
  const melody = archive.entries.find(
    (entry) => entry.completedAt === archive.active,
  )!;
  const { key } = melody;
  const answer =
    melody.answer ?? (melody.result === "solved" ? melody.degrees : []);
  const checked =
    melody.checked === true || melody.result === "solved"
      ? melody.degrees.map((_, index) => index)
      : melody.checked || [];
  const revealed = melody.result === "revealed";
  const correct = melody.result === "solved";
  const finished = revealed || correct;
  const notes = majorKeys[key].notes;
  const length = melody.degrees.length;
  const complete = melody.degrees.every((_, index) => answer[index] != null);
  const hasErrors = checked.some(
    (index) => answer[index] !== melody.degrees[index],
  );

  useEffect(() => {
    try {
      localStorage.setItem(historyKey, JSON.stringify(archive));
      setHistoryError(false);
    } catch {
      setHistoryError(true);
    }
  }, [archive]);

  useEffect(
    () => () => {
      output.current?.disconnect();
      output.current = null;
      if (audio.current) void audio.current.close();
      audio.current = null;
    },
    [],
  );

  async function play(
    degrees: number[],
    beats: number[],
    secondsPerBeat: number,
    playbackKey = key,
  ) {
    output.current?.disconnect();
    setAudioError(false);
    try {
      const context = (audio.current ??= new AudioContext());
      const channel = context.createGain();
      output.current = channel;
      channel.connect(context.destination);
      if (context.state !== "running") await context.resume();
      if (output.current !== channel) return;
      let start = context.currentTime + 0.025;
      degrees.forEach((degree, index) => {
        const duration = beats[index] * secondsPerBeat;
        const end = start + duration * 0.95;
        const voice = context.createOscillator();
        const envelope = context.createGain();
        voice.type = "triangle";
        const { midi } = majorKeys[playbackKey].notes[degree];
        voice.frequency.value = 440 * 2 ** ((midi - 69) / 12);
        envelope.gain.setValueAtTime(0, start);
        envelope.gain.linearRampToValueAtTime(0.18, start + 0.014);
        envelope.gain.exponentialRampToValueAtTime(0.065, end - 0.035);
        envelope.gain.linearRampToValueAtTime(0, end);
        voice.connect(envelope).connect(channel);
        voice.start(start);
        voice.stop(end);
        voice.onended = () => {
          envelope.disconnect();
          if (index === degrees.length - 1 && output.current === channel) {
            channel.disconnect();
            output.current = null;
          }
        };
        start += duration;
      });
    } catch {
      if (audio.current?.state !== "closed") setAudioError(true);
    }
  }

  function selectRound(entry: HistoryEntry, isNew = false, retry = false) {
    output.current?.disconnect();
    output.current = null;
    setArchive({
      active: entry.completedAt,
      entries: isNew
        ? [entry, ...archive.entries]
        : retry
          ? archive.entries.map((saved) =>
              saved === entry
                ? { ...saved, answer: [], checked: false, result: undefined }
                : saved,
            )
          : archive.entries,
    });
    const firstEmpty = entry.degrees.findIndex(
      (_, index) => entry.answer?.[index] == null,
    );
    setCursor(retry ? 0 : Math.max(0, firstEmpty));
    setEditingSlot(false);
    setAudioError(false);
    if (!isNew) exercise.current?.scrollIntoView({ block: "start" });
  }

  function newRound(key: number, count = length) {
    selectRound(
      {
        ...generateMelody(melody, count),
        completedAt: Math.max(Date.now(), archive.entries[0].completedAt + 1),
        key,
      },
      true,
    );
  }

  function updateRound(changes: Partial<HistoryEntry>) {
    setArchive({
      ...archive,
      entries: archive.entries.map((entry) =>
        entry === melody ? { ...entry, ...changes } : entry,
      ),
    });
  }

  function enterNote(degree: number) {
    const next = melody.degrees.map((_, index) =>
      index === cursor ? degree : (answer[index] ?? null),
    );
    updateRound({
      answer: next,
      checked: checked.filter((index) => index !== cursor),
    });
    if (!editingSlot) {
      const nextEmpty = next.findIndex(
        (value, index) => index > cursor && value === null,
      );
      const firstEmpty = next.indexOf(null);
      setCursor(
        nextEmpty >= 0 ? nextEmpty : firstEmpty >= 0 ? firstEmpty : cursor,
      );
    }
    void play([degree], [1], 0.28);
  }

  function undo() {
    updateRound({
      answer: answer.map((degree, index) => (index === cursor ? null : degree)),
      checked: checked.filter((index) => index !== cursor),
    });
  }

  function check() {
    const firstError = answer.findIndex(
      (degree, index) => degree !== melody.degrees[index],
    );
    if (firstError >= 0) setCursor(firstError);
    updateRound({
      checked: true,
      result: firstError < 0 ? "solved" : undefined,
    });
  }

  function checkNote() {
    const next = [...new Set([...checked, cursor])];
    const solved =
      next.length === length &&
      melody.degrees.every((degree, index) => answer[index] === degree);
    updateRound({ checked: next, result: solved ? "solved" : undefined });
  }

  return (
    <div className="tool-stack melody">
      <section className="tool-card tool-stack" ref={exercise}>
        <div className="tool-controls">
          <label>
            Key
            <select
              value={key}
              onChange={(event) => newRound(Number(event.target.value))}
            >
              {majorKeys.map(({ name }, index) => (
                <option key={name} value={index}>
                  {name} major
                </option>
              ))}
            </select>
          </label>
          <label>
            Number of notes
            <select
              value={length}
              onChange={(event) => newRound(key, Number(event.target.value))}
            >
              {melodyLengths.map((count) => (
                <option key={count} value={count}>
                  {count}
                </option>
              ))}
            </select>
          </label>
          <button onClick={() => newRound(key)}>
            <RotateCw size={17} /> New melody
          </button>
        </div>
        <div className="tool-actions">
          <button
            className="melody-primary"
            onClick={() => void play(melody.degrees, melody.beats, 0.55)}
          >
            <Play size={17} /> Play melody
          </button>
          <button onClick={() => void play(melody.degrees, melody.beats, 0.78)}>
            Play slowly
          </button>
          <button onClick={() => void play([0], [1], 0.45)}>Hear tonic</button>
        </div>
        {audioError && (
          <p role="alert">Audio could not start. Try playing again.</p>
        )}
      </section>
      <section className="tool-card tool-stack" aria-label="Melody answer">
        <div>
          <h2>{revealed ? "Solution" : "Your answer"}</h2>
          {!finished && (
            <p>
              Select any slot, then choose a note. Check it separately or check
              the whole answer.
            </p>
          )}
        </div>
        <div className="melody-grid">
          {melody.degrees.map((degree, index) => {
            const entered = answer[index];
            const result = checked.includes(index)
              ? entered === degree
                ? "correct"
                : "incorrect"
              : "";
            const name = revealed
              ? notes[degree].name
              : entered == null
                ? "—"
                : notes[entered].name;
            return (
              <button
                key={index}
                className="melody-slot"
                aria-label={`Slot ${index + 1}, ${name === "—" ? "empty" : name}${result ? ", " + result : ""}`}
                aria-pressed={!finished && cursor === index}
                disabled={finished}
                onClick={() => {
                  setCursor(index);
                  setEditingSlot(true);
                }}
              >
                <small>{index + 1}</small>
                <strong>{name}</strong>
                {!revealed && result && (
                  <span aria-hidden="true">
                    {result === "correct" ? "✓" : "×"}
                  </span>
                )}
              </button>
            );
          })}
        </div>
        {!finished && (
          <>
            <div className="melody-grid" aria-label="Notes in the selected key">
              {notes.map((note, degree) => (
                <button
                  key={note.midi}
                  className="melody-note"
                  onClick={() => enterNote(degree)}
                >
                  {note.name}
                </button>
              ))}
            </div>
            <div className="tool-actions">
              <button
                className="melody-primary"
                disabled={!complete}
                onClick={check}
              >
                Check answer
              </button>
              <button disabled={answer[cursor] == null} onClick={checkNote}>
                Check note {cursor + 1}
              </button>
              <button disabled={answer[cursor] == null} onClick={undo}>
                <Undo2 size={17} /> Clear note {cursor + 1}
              </button>
              <button onClick={() => updateRound({ result: "revealed" })}>
                Give up
              </button>
            </div>
          </>
        )}
        <div role="status">
          {revealed
            ? "Solution revealed."
            : correct
              ? "All notes are correct!"
              : hasErrors
                ? "Revisit the notes marked × and try again."
                : checked.length > 0
                  ? "Checked notes are correct."
                  : null}
        </div>
      </section>
      <section className="tool-card" aria-labelledby="melody-history">
        <h2 id="melody-history">History</h2>
        {historyError && (
          <p role="alert">History could not be saved on this device.</p>
        )}
        <ol className="melody-history-list">
          {archive.entries.map((entry) => {
            const scale = majorKeys[entry.key];
            const date = new Date(entry.completedAt);
            return (
              <li key={entry.completedAt}>
                <div>
                  <strong>
                    {scale.name} major ·{" "}
                    {entry.result === "solved"
                      ? "Solved"
                      : entry.result === "revealed"
                        ? "Revealed"
                        : "Unfinished"}
                  </strong>
                  <span>{entry.degrees.length} notes</span>
                  <time dateTime={date.toISOString()}>
                    {date.toLocaleString(undefined, {
                      dateStyle: "medium",
                      timeStyle: "short",
                    })}
                  </time>
                </div>
                <button
                  disabled={entry === melody && !entry.result}
                  onClick={() =>
                    selectRound(entry, false, Boolean(entry.result))
                  }
                >
                  {entry.result
                    ? "Try again"
                    : entry === melody
                      ? "Current"
                      : "Resume"}
                </button>
              </li>
            );
          })}
        </ol>
      </section>
    </div>
  );
}
