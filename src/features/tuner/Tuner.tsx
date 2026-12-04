import { ChevronDown, Mic } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { android } from "../../infrastructure/fullscreen";
import { useStore } from "../../app/store";
import {
  chromatic,
  frequency,
  midiNote,
  noteName,
  presetTunings,
  readCustomTunings,
  type TunerPreferences,
} from "./tunings";
import { TuningPicker } from "./TuningPicker";
import { StringLayout } from "./StringLayout";
import { useMicrophone } from "./useMicrophone";
import "./tuner.css";

export type Precision = "simple" | "pro";
const precisionKey = "guitarbek.tuner-precision";

export function Tuner() {
  const mobile = android || matchMedia("(pointer: coarse)").matches;
  const mic = useMicrophone();
  const { play } = mic;
  const [precision, setPrecision] = useState<Precision>(() => {
    try {
      return localStorage.getItem(precisionKey) === "simple" ? "simple" : "pro";
    } catch {
      return "pro";
    }
  });
  const confirmed = useRef<number | null>(null);
  const { data, busy, update } = useStore();
  const [legacyCustom] = useState(readCustomTunings);
  const preferences = data?.tuner ?? {
    selected: presetTunings[0].id,
    favorites: [],
    custom: legacyCustom,
  };
  const { selected, favorites, custom } = preferences;
  const [string, setString] = useState<number | null>(null);
  const [picker, setPicker] = useState(false);
  const tuning =
    selected === chromatic
      ? undefined
      : ([...presetTunings, ...custom].find(({ id }) => id === selected) ??
        presetTunings[0]);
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
      : (notes[activeString] ?? null);
  const cents =
    pitch === null || target === null ? null : (pitch - target) * 100;
  const step = precision === "simple" ? 10 : 1;
  const reading =
    cents === null
      ? null
      : Math.sign(cents) * Math.round(Math.abs(cents) / step);
  const inTune =
    cents !== null && Math.abs(cents) < (precision === "simple" ? 5 : 1.5);
  const direction = inTune
    ? "In tune"
    : cents !== null && cents < 0
      ? "Flat · tune up"
      : "Sharp · tune down";
  useEffect(() => {
    if (!inTune || target === null || picker) {
      confirmed.current = null;
      return;
    }
    if (confirmed.current === target) return;
    const timer = window.setTimeout(() => {
      confirmed.current = target;
      play([880, 1174.66], 0.24);
    }, 350);
    return () => window.clearTimeout(timer);
  }, [inTune, target, picker, play]);

  function changePrecision(value: Precision) {
    setPrecision(value);
    try {
      localStorage.setItem(precisionKey, value);
    } catch {
      // The selected precision still applies for the current visit.
    }
  }

  async function savePreferences(changes: Partial<TunerPreferences>) {
    const next = { ...preferences, ...changes };
    await update((snapshot) => ({ ...snapshot, tuner: next }));
    if (useStore.getState().data?.tuner !== next) return false;
    if (next.selected !== selected || changes.custom) setString(null);
    return true;
  }

  return (
    <section className="page tuner">
      <div className="tuner-header">
        <h1>Tuner</h1>
        {!mobile && (mic.status === "blocked" || mic.error) && (
          <button
            type="button"
            className="secondary"
            onClick={
              mic.status === "blocked" ? mic.resume : () => void mic.start()
            }
          >
            <Mic size={18} />{" "}
            {mic.status === "blocked" ? "Enable audio" : "Retry microphone"}
          </button>
        )}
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
          {reading !== null && (
            <output
              className="pitch-marker"
              aria-label={
                precision === "pro"
                  ? "Pitch offset in cents"
                  : "Pitch offset in ten-cent steps"
              }
              aria-live="off"
              data-in-tune={inTune || undefined}
              style={{
                left: `${50 + Math.max(-50, Math.min(50, reading * step))}%`,
              }}
            >
              {reading > 0 ? `+${reading}` : String(reading)}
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
          <span>−{50 / step}</span>
          <span>0</span>
          <span>+{50 / step}</span>
        </div>
        <p className="pitch-status" data-in-tune={inTune || undefined}>
          {cents === null
            ? mic.status === "off"
              ? mic.error
                ? "Microphone unavailable."
                : "Starting microphone…"
              : mic.status === "blocked"
                ? "Tap to enable audio."
                : mic.status === "starting"
                  ? "Waiting for microphone…"
                  : "Pluck one string."
            : direction}
        </p>
      </div>
      {tuning && (
        <StringLayout
          notes={notes}
          selected={string}
          detected={activeString}
          onSelect={(index) => {
            setString(index);
            play([frequency(notes[index])], 0.75);
          }}
        />
      )}
      {picker && (
        <TuningPicker
          current={tuning}
          custom={custom}
          favorites={favorites}
          busy={busy}
          precision={precision}
          onPrecision={changePrecision}
          preview={(note) => play([frequency(note)], 0.5)}
          onSave={savePreferences}
          onClose={() => setPicker(false)}
        />
      )}
    </section>
  );
}
