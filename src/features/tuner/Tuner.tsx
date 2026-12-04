import { ChevronDown, Mic, MicOff } from "lucide-react";
import { useState } from "react";
import {
  frequency,
  midiNote,
  noteName,
  presetTunings,
  readCustomTunings,
} from "./tunings";
import { TuningPicker } from "./TuningPicker";
import { useMicrophone } from "./useMicrophone";
import "./tuner.css";

const headstock = new URL("./walnut-headstock.png", import.meta.url).href;

export function Tuner() {
  const mic = useMicrophone();
  const [custom, setCustom] = useState(readCustomTunings);
  const [selected, setSelected] = useState(presetTunings[0].id);
  const [string, setString] = useState<number | null>(null);
  const [picker, setPicker] = useState(false);
  const tuning = [...presetTunings, ...custom].find(
    ({ id }) => id === selected,
  );
  const notes = tuning?.notes ?? [];
  const pitch = mic.hz === null ? null : midiNote(mic.hz);
  const detectedString =
    pitch === null || !notes.length
      ? null
      : notes.reduce(
          (best, note, index) =>
            Math.abs(note - pitch) < Math.abs(notes[best] - pitch)
              ? index
              : best,
          0,
        );
  const activeString = string ?? detectedString;
  const target =
    activeString === null
      ? pitch === null
        ? null
        : Math.round(pitch)
      : notes[activeString];
  const cents =
    pitch === null || target === null ? null : (pitch - target) * 100;
  const roundedCents = cents === null ? null : Math.round(cents);
  const inTune = cents !== null && Math.abs(cents) <= 5;
  const direction = inTune
    ? "In tune"
    : cents !== null && cents < 0
      ? "Flat · tune up"
      : "Sharp · tune down";
  const split = Math.ceil(notes.length / 2);

  function stringKey(note: number, index: number) {
    return (
      <button
        type="button"
        className="tuner-string-key"
        key={index}
        aria-label={`String ${notes.length - index}, ${noteName(note)}`}
        aria-pressed={string === index}
        data-matched={activeString === index || undefined}
        onClick={() => setString(index)}
      >
        {noteName(note)}
      </button>
    );
  }

  return (
    <section className="page tuner">
      <div className="tuner-header">
        <h1>Tuner</h1>
        <button
          type="button"
          className={mic.status === "off" ? "primary" : "secondary"}
          onClick={mic.status === "off" ? () => void mic.start() : mic.stop}
        >
          {mic.status === "off" ? (
            <>
              <Mic size={18} /> Start microphone
            </>
          ) : (
            <>
              <MicOff size={18} />{" "}
              {mic.status === "starting" ? "Cancel" : "Stop microphone"}
            </>
          )}
        </button>
      </div>
      {mic.error && (
        <p role="alert" className="error-text">
          {mic.error}
        </p>
      )}
      <div className="tuner-controls">
        <button
          type="button"
          className="tuning-trigger"
          aria-haspopup="dialog"
          aria-label={`Select tuning, ${tuning?.name ?? "Chromatic"}`}
          onClick={() => setPicker(true)}
        >
          <span>{tuning?.name ?? "Chromatic"}</span>
          <ChevronDown size={18} />
        </button>
        {tuning && (
          <button
            type="button"
            className="tuner-auto"
            aria-pressed={string === null}
            onClick={() =>
              setString((index) =>
                index === null ? (detectedString ?? 0) : null,
              )
            }
          >
            Auto <span aria-hidden="true" />
          </button>
        )}
      </div>
      <div className="pitch-panel">
        <div className="pitch-track">
          {roundedCents !== null && (
            <output
              className="pitch-marker"
              aria-label="Pitch offset in cents"
              aria-live="off"
              data-in-tune={inTune || undefined}
              style={{
                left: `${50 + Math.max(-50, Math.min(50, roundedCents))}%`,
              }}
            >
              {roundedCents > 0 ? `+${roundedCents}` : String(roundedCents)}
            </output>
          )}
        </div>
        <div className="pitch-reading">
          <strong>{target === null ? "—" : noteName(target)}</strong>
          <span>
            {mic.hz !== null
              ? `${mic.hz.toFixed(1)} Hz`
              : target !== null
                ? `${frequency(target).toFixed(1)} Hz target`
                : "—"}
          </span>
        </div>
        <div className="pitch-scale" aria-hidden="true">
          <span>−50</span>
          <span>0</span>
          <span>+50</span>
        </div>
        <p className="pitch-status" data-in-tune={inTune || undefined}>
          {cents === null
            ? mic.status === "off"
              ? "Start the microphone to tune."
              : mic.status === "starting"
                ? "Waiting for microphone…"
                : "Pluck one string."
            : direction}
        </p>
      </div>
      {tuning && (
        <div
          className="tuner-strings"
          data-headstock={notes.length === 6 || undefined}
          role="group"
          aria-label="Target string"
        >
          <div className="tuner-string-bank">
            {notes.slice(0, split).map(stringKey).reverse()}
          </div>
          {notes.length === 6 && (
            <img
              className="tuner-headstock"
              src={headstock}
              alt=""
              width="480"
              height="720"
            />
          )}
          <div className="tuner-string-bank">
            {notes.slice(split).map((note, i) => stringKey(note, i + split))}
          </div>
        </div>
      )}
      {picker && (
        <TuningPicker
          current={tuning}
          custom={custom}
          onCustom={setCustom}
          onSelect={(id) => {
            setSelected(id);
            setString(null);
          }}
          onClose={() => setPicker(false)}
        />
      )}
    </section>
  );
}
