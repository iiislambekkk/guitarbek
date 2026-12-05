import {
  Expand,
  Minimize,
  RotateCcw,
  X,
  ArrowRight,
  Check,
} from "lucide-react";
import { useState } from "react";
import type { useFullscreen } from "../../infrastructure/fullscreen";
import { useSelectionSound, useTrainerOrientation } from "./trainer-hooks";
import { nextRound, play, useStore } from "../../app/store";
import { Fretboard } from "./Fretboard";
import { FretboardSettings } from "./FretboardSettings";
import { TrainerProgress } from "./TrainerProgress";
import type { Action } from "./model";

export function Trainer({
  fullscreen,
}: {
  fullscreen: ReturnType<typeof useFullscreen>;
}) {
  const { data, busy, update } = useStore();
  const [confirm, setConfirm] = useState(false);
  const [showVictory, setShowVictory] = useState(false);
  const [feedback, setFeedback] = useState(true);
  useTrainerOrientation(data?.settings.trainerOrientation);
  const playSelection = useSelectionSound(data?.settings.playSelectedNote);
  if (!data) return null;
  const round = data.current;
  if (!round)
    return (
      <section className="empty">
        <h1>Fretboard trainer</h1>
        <p>Find every position that matches the red note.</p>
        <FretboardSettings />
        <button
          className="primary"
          disabled={busy}
          onClick={() => void update(nextRound)}
        >
          Start round <ArrowRight size={18} />
        </button>
        <TrainerProgress />
      </section>
    );
  const active = round.status === "active";
  const errors = round.attempts.at(-1)?.errors;
  function dispatch(action: Action) {
    if (action.type === "check") setShowVictory(true);
    if (action.type === "toggle" && !round?.selected.includes(action.key))
      playSelection(action.key);
    setFeedback(action.type === "check");
    void update((s) => play(s, action));
  }
  return (
    <section className="trainer" aria-label="Fretboard trainer">
      <header className="trainer-head">
        <a
          className="icon-button exit"
          href="#/home"
          aria-label="Exit training"
        >
          <X size={20} />
        </a>
        <span className="trainer-title">Fretboard trainer</span>
        <div className="trainer-tools">
          <TrainerProgress iconOnly />
          <FretboardSettings />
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
      <div className="trainer-board">
        <div className="board-caption">
          <span>
            <i /> Source note
          </span>
          <span>{round.config.frets} frets</span>
        </div>
        <Fretboard
          round={round}
          settings={data.settings}
          busy={busy}
          onToggle={(key) => dispatch({ type: "toggle", key })}
        />
      </div>
      <footer className="train-actions">
        <div
          role="status"
          aria-live="polite"
          className={active && feedback && errors ? "error-text" : "feedback"}
        >
          {fullscreen.notice ||
            (!active
              ? round.status === "completed"
                ? "Round complete"
                : "Solution revealed"
              : feedback && errors
                ? `${errors} ${errors === 1 ? "error" : "errors"}`
                : "")}
        </div>
        <div className="action-buttons">
          {active ? (
            <>
              <button
                className="quiet"
                disabled={busy}
                onClick={() => setConfirm(true)}
              >
                Give up
              </button>
              <button
                className="secondary"
                disabled={busy || round.selected.length === 0}
                onClick={() => dispatch({ type: "clear" })}
              >
                <RotateCcw size={16} /> Clear
              </button>
              <button
                className="primary"
                disabled={busy}
                onClick={() => dispatch({ type: "check" })}
              >
                <Check size={18} /> Check
              </button>
            </>
          ) : (
            <button
              className="primary"
              disabled={busy}
              onClick={() => {
                setFeedback(true);
                void update(nextRound);
              }}
            >
              Next <ArrowRight size={18} />
            </button>
          )}
        </div>
      </footer>
      {showVictory && round.status === "completed" && (
        <dialog
          ref={(dialog) => {
            if (dialog && !dialog.open) dialog.showModal();
          }}
          className="confirm victory"
          aria-labelledby="victory-title"
          onClose={() => setShowVictory(false)}
        >
          <div className="victory-mark" aria-hidden="true">
            <Check size={30} strokeWidth={2.5} />
          </div>
          <h2 id="victory-title">Round complete!</h2>
          <p>You found every matching position. Play again?</p>
          <div className="action-buttons">
            <a className="secondary" href="#/home">
              Exit trainer
            </a>
            <button
              className="primary"
              autoFocus
              disabled={busy}
              onClick={() => {
                setShowVictory(false);
                setFeedback(true);
                void update(nextRound);
              }}
            >
              Play again <ArrowRight size={18} />
            </button>
          </div>
        </dialog>
      )}
      {confirm && (
        <dialog
          ref={(dialog) => {
            if (dialog && !dialog.open) dialog.showModal();
          }}
          onCancel={() => setConfirm(false)}
          className="confirm"
          aria-label="Reveal solution"
        >
          <h2>Reveal the solution?</h2>
          <p>This round will be recorded as surrendered.</p>
          <div className="action-buttons">
            <button
              className="secondary"
              autoFocus
              onClick={() => setConfirm(false)}
            >
              Keep playing
            </button>
            <button
              className="primary"
              onClick={() => {
                setConfirm(false);
                dispatch({ type: "surrender" });
              }}
            >
              Reveal
            </button>
          </div>
        </dialog>
      )}
    </section>
  );
}
