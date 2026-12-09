import { Settings2, X } from "lucide-react";
import { useRef } from "react";
import type { PointerEvent } from "react";
import { useStore } from "../../app/store";
import { android } from "../../infrastructure/fullscreen";
import type { Settings } from "./model";

const toggles = [
  ["simpleDesign", "Simple fretboard design"],
  ["playSelectedNote", "Play note when selected"],
  ["numbers", "Fret numbers"],
  ["labels", "String names"],
  ["inlays", "Fretboard inlays"],
  ["open", "Include open strings"],
] as const;

export function FretboardSettings({
  noteExercise,
  noteSteps,
}: {
  noteExercise?: {
    frets: number;
    open: boolean;
    accidentals: boolean;
    setting: "noteFinderAccidentals" | "nameNoteAccidentals";
  };
  noteSteps?: Pick<
    Settings,
    "frets" | "open" | "noteStepsDirection" | "noteStepsDistance"
  >;
} = {}) {
  const { data, busy, update } = useStore();
  const dialog = useRef<HTMLDialogElement>(null);
  const startY = useRef<number | null>(null);
  const backdropPressed = useRef(false);
  if (!data) return null;
  const { settings } = data;
  const config = noteExercise ?? noteSteps ?? data.current?.config;
  const pending =
    config &&
    (config.frets !== settings.frets ||
      config.open !== settings.open ||
      (noteExercise &&
        noteExercise.accidentals !== settings[noteExercise.setting]) ||
      (noteSteps &&
        (noteSteps.noteStepsDirection !== settings.noteStepsDirection ||
          noteSteps.noteStepsDistance !== settings.noteStepsDistance)));
  const change = (values: Partial<Settings>) =>
    void update((s) => ({ ...s, settings: { ...s.settings, ...values } }));
  function outside(event: { clientX: number; clientY: number }) {
    const bounds = dialog.current?.getBoundingClientRect();
    return Boolean(
      bounds &&
        (event.clientX < bounds.left ||
          event.clientX >= bounds.right ||
          event.clientY < bounds.top ||
          event.clientY >= bounds.bottom),
    );
  }
  function endSwipe(event: PointerEvent<HTMLElement>, cancelled = false) {
    const start = startY.current;
    startY.current = null;
    dialog.current?.style.removeProperty("translate");
    if (!cancelled && start !== null && event.clientY - start >= 64)
      dialog.current?.close();
  }
  return (
    <>
      <button
        type="button"
        className="icon-button"
        aria-label="Training settings"
        aria-haspopup="dialog"
        onClick={() => dialog.current?.showModal()}
      >
        <Settings2 size={20} />
      </button>
      <dialog
        id="fretboard-settings"
        className={`fretboard-settings ${android ? "settings-drawer" : ""}`}
        aria-labelledby="fretboard-settings-title"
        ref={dialog}
        onPointerDown={(event) => {
          backdropPressed.current =
            event.target === event.currentTarget && outside(event);
        }}
        onClick={(event) => {
          if (
            backdropPressed.current &&
            event.target === event.currentTarget &&
            outside(event)
          )
            event.currentTarget.close();
          backdropPressed.current = false;
        }}
      >
        <header
          onPointerDown={(event) => {
            if (
              !event.isPrimary ||
              event.button !== 0 ||
              (event.target as Element).closest("button") ||
              getComputedStyle(event.currentTarget).touchAction !== "none"
            )
              return;
            startY.current = event.clientY;
            event.currentTarget.setPointerCapture(event.pointerId);
          }}
          onPointerMove={(event) => {
            if (
              !event.currentTarget.hasPointerCapture(event.pointerId) ||
              startY.current === null
            )
              return;
            const offset = Math.max(0, event.clientY - startY.current);
            dialog.current?.style.setProperty("translate", `0 ${offset}px`);
          }}
          onPointerUp={(event) => endSwipe(event)}
          onLostPointerCapture={(event) => endSwipe(event, true)}
        >
          <span className="drawer-grip" aria-hidden="true" />
          <h2 id="fretboard-settings-title">Fretboard settings</h2>
          <button
            type="button"
            className="icon-button"
            aria-label="Close training settings"
            onClick={() => dialog.current?.close()}
          >
            <X size={20} />
          </button>
        </header>
        <fieldset disabled={busy}>
          {noteSteps && (
            <>
              <label className="setting-row">
                Direction
                <select
                  value={settings.noteStepsDirection}
                  onChange={(e) =>
                    change({
                      noteStepsDirection: e.target
                        .value as Settings["noteStepsDirection"],
                    })
                  }
                >
                  <option value="mostly-down">Mostly down (75%)</option>
                  <option value="mixed">Up and down (50/50)</option>
                  <option value="down">Down only</option>
                  <option value="up">Up only</option>
                </select>
              </label>
              <label className="setting-row">
                Maximum steps
                <select
                  value={settings.noteStepsDistance}
                  onChange={(e) =>
                    change({ noteStepsDistance: Number(e.target.value) })
                  }
                >
                  {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((distance) => (
                    <option key={distance}>{distance}</option>
                  ))}
                </select>
              </label>
            </>
          )}
          {android && noteExercise?.setting !== "noteFinderAccidentals" && (
            <label className="setting-row">
              Screen orientation
              <select
                value={settings.trainerOrientation}
                onChange={(e) =>
                  change({
                    trainerOrientation:
                      e.target.value === "portrait" ? "portrait" : "landscape",
                  })
                }
              >
                <option value="landscape">Landscape</option>
                <option value="portrait">Portrait</option>
              </select>
            </label>
          )}
          <label className="setting-row">
            Fret count
            <select
              value={settings.frets}
              onChange={(e) =>
                change({ frets: Number(e.target.value) as Settings["frets"] })
              }
            >
              {[12, 15, 19, 22, 24].map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </label>
          {noteExercise && (
            <label className="setting-row">
              Include accidentals (sharps and flats)
              <input
                type="checkbox"
                checked={settings[noteExercise.setting]}
                onChange={(e) =>
                  change({ [noteExercise.setting]: e.target.checked })
                }
              />
            </label>
          )}
          {toggles.map(([key, label]) => (
            <label className="setting-row" key={key}>
              {label}
              <input
                type="checkbox"
                checked={settings[key]}
                onChange={(e) => change({ [key]: e.target.checked })}
              />
            </label>
          ))}
        </fieldset>
        {pending && (
          <p role="status">
            {noteSteps
              ? "Direction, distance, fret count and open strings apply next question."
              : noteExercise
                ? "Fret count, open strings and accidentals apply next round."
                : "Fret count and open strings apply next round."}
          </p>
        )}
      </dialog>
    </>
  );
}
