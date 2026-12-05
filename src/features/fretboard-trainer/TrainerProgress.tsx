import { useRef, useState } from "react";
import { Activity, ChevronRight, Trash2, ArrowLeft, X } from "lucide-react";
import { useStore } from "../../app/store";
import { describePosition, Fretboard } from "./Fretboard";
import { statistics } from "./statistics";
const time = (ms: number) => {
  const s = Math.round(ms / 1000);
  return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${s % 60}s`;
};
const percent = (n: number) => `${Math.round(n * 100)}%`;
export function TrainerProgress({ iconOnly = false }: { iconOnly?: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        className={iconOnly ? "icon-button" : "secondary"}
        aria-label="Progress"
        aria-haspopup="dialog"
        title="Progress"
        onClick={() => {
          dialog.current?.showModal();
          setOpen(true);
        }}
      >
        <Activity size={20} />
        {!iconOnly && "Progress"}
      </button>
      <dialog
        ref={dialog}
        className="confirm trainer-progress"
        aria-label="Fretboard trainer progress"
        onClose={() => setOpen(false)}
      >
        <button
          className="icon-button progress-close"
          aria-label="Close progress"
          onClick={() => dialog.current?.close()}
        >
          <X size={20} />
        </button>
        {open && <Progress />}
      </dialog>
    </>
  );
}

function Progress() {
  const [id, setId] = useState("");
  const { data, busy, update } = useStore();
  if (!data) return null;
  const { history } = data;
  const rounds = [...history].sort((a, b) => b.ended! - a.ended!);
  const detail = rounds.find((r) => r.id === id);
  const stats = statistics(history);
  function remove(id?: string) {
    if (
      !window.confirm(
        id ? "Delete this training record?" : "Clear all training history?",
      )
    )
      return;
    void update((s) => ({
      ...s,
      current:
        s.current?.status !== "active" && (!id || s.current?.id === id)
          ? null
          : s.current,
      history: id ? s.history.filter((r) => r.id !== id) : [],
      deletedRounds: [
        ...new Set([
          ...(s.deletedRounds ?? []),
          ...s.history
            .filter((round) => !id || round.id === id)
            .map((round) => round.id),
        ]),
      ],
    }));
    setId("");
  }
  if (detail)
    return (
      <section className="page detail">
        <button className="quiet" onClick={() => setId("")}>
          <ArrowLeft size={17} /> History
        </button>
        <h1>Round details</h1>
        <p>
          {new Date(detail.started).toLocaleString()} ·{" "}
          <span className="capitalize">{detail.status}</span>
        </p>
        <p>
          {describePosition(detail.source)} · {time(detail.duration)} ·{" "}
          {detail.attempts.length} checks
        </p>
        <Fretboard round={detail} settings={data.settings} readOnly />
        <h2>Answer attempts</h2>
        {detail.attempts.length === 0 && <p>No checks recorded.</p>}
        <ol>
          {detail.attempts.map((a) => (
            <li key={a.id}>
              {a.errors} errors · {a.selected.length} positions selected
            </li>
          ))}
        </ol>
        <button
          className="quiet error-text"
          disabled={busy}
          onClick={() => remove(detail.id)}
        >
          <Trash2 size={17} /> Delete record
        </button>
      </section>
    );
  return (
    <section className="page">
      <h1>Progress</h1>
      {!rounds.length ? (
        <div className="empty progress-empty">
          <Activity size={26} />
          <h2>No training history yet</h2>
          <p>Finish a round to see your results here.</p>
        </div>
      ) : (
        <>
          <dl className="stats">
            {[
              ["Finished rounds", stats.total],
              ["Successful", stats.successful],
              ["Surrendered", stats.surrendered],
              ["Success rate", percent(stats.successRate)],
              ["First-check success", percent(stats.firstRate)],
              ["Average success time", time(stats.averageTime)],
              ["Average checks", stats.averageChecks.toFixed(1)],
              ["Total training time", time(stats.totalTime)],
              ["Current streak", stats.streak],
              ["Best streak", stats.best],
            ].map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          {stats.total > 0 && (
            <>
              <h2>Recent activity</h2>
              <div className="activity" aria-label="Last 16 finished rounds">
                {rounds
                  .filter((r) => r.status !== "abandoned")
                  .slice(0, 16)
                  .reverse()
                  .map((r) => (
                    <button
                      key={r.id}
                      className={r.status}
                      aria-label={`${r.status}, ${new Date(r.started).toLocaleString()}`}
                      onClick={() => setId(r.id)}
                    >
                      {r.status === "completed" ? "✓" : "–"}
                    </button>
                  ))}
              </div>
            </>
          )}
          <div className="history-heading">
            <h2>Training history</h2>
            <button className="quiet" disabled={busy} onClick={() => remove()}>
              Clear history
            </button>
          </div>
          <ul className="history">
            {rounds.map((r) => (
              <li key={r.id}>
                <button onClick={() => setId(r.id)}>
                  <span>
                    <strong className="capitalize">{r.status}</strong>
                    <small>{new Date(r.started).toLocaleString()}</small>
                  </span>
                  <span>
                    {time(r.duration)} · {r.attempts.length} checks{" "}
                    <ChevronRight size={17} />
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
