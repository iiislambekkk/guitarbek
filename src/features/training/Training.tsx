import { useEffect, useRef, useState } from "react";
import {
  Activity,
  ChevronDown,
  ChevronUp,
  CircleCheck,
  Clock3,
  Dumbbell,
  ListOrdered,
  Plus,
  X,
} from "lucide-react";
import { LocalNotifications } from "@capacitor/local-notifications";
import { android } from "../../infrastructure/fullscreen";
import "./training.css";

type Exercise = {
  id: string;
  name: string;
  description: string;
  seconds: number;
};
type SetTemplate = { id: string; name: string; exerciseIds: string[] };
type Session = {
  name: string;
  exercises: Exercise[];
  index: number;
  remaining: number;
  deadline: number | null;
  practiced: number;
};
type Result = {
  name: string;
  date: number;
  practiced: number;
  completed: number;
  total: number;
};
type TrainingData = {
  exercises: Exercise[];
  sets: SetTemplate[];
  session: Session | null;
  history: Result[];
};

const storageKey = "guitarbek.practice.v1";
const notificationId = 401;
function load(): TrainingData {
  try {
    const saved = localStorage.getItem(storageKey);
    if (saved) return JSON.parse(saved) as TrainingData;
  } catch {
    // Open an empty library if saved data cannot be read.
  }
  return { exercises: [], sets: [], session: null, history: [] };
}

const time = (milliseconds: number) => {
  const seconds = Math.ceil(milliseconds / 1000);
  return Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
};

export function Training({ visible }: { visible: boolean }) {
  const [data, setData] = useState(load);
  const [tab, setTab] = useState<"sets" | "exercises" | "history">("sets");
  const [exerciseDraft, setExerciseDraft] = useState<Exercise | null>(null);
  const [setDraft, setSetDraft] = useState<SetTemplate | null>(null);
  const [setup, setSetup] = useState<{
    name: string;
    exercises: Exercise[];
  } | null>(null);
  const [remaining, setRemaining] = useState(0);
  const [notice, setNotice] = useState("");
  const audio = useRef<AudioContext | null>(null);
  const notificationQueue = useRef(Promise.resolve());
  const session = data.session;
  const exercise = session?.exercises[session.index];

  function update(next: TrainingData) {
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
      setData(next);
      return true;
    } catch {
      setNotice(
        "Training data could not be saved. Free up storage and try again.",
      );
      return false;
    }
  }

  function notify(deadline?: number, name?: string) {
    if (!android) return;
    notificationQueue.current = notificationQueue.current
      .then(async () => {
        await LocalNotifications.cancel({
          notifications: [{ id: notificationId }],
        });
        if (deadline === undefined || !name) return;
        let permission = await LocalNotifications.checkPermissions();
        if (
          permission.display === "prompt" ||
          permission.display === "prompt-with-rationale"
        ) {
          permission = await LocalNotifications.requestPermissions();
        }
        if (permission.display !== "granted") {
          setNotice(
            "Enable notifications in Android settings for background timer alerts.",
          );
          return;
        }
        if (deadline > Date.now()) {
          await LocalNotifications.schedule({
            notifications: [
              {
                id: notificationId,
                title: "Time is up",
                body: name,
                schedule: { at: new Date(deadline), allowWhileIdle: true },
              },
            ],
          });
        }
      })
      .catch(() =>
        setNotice("Android could not schedule the timer notification."),
      );
  }

  useEffect(() => {
    if (!session?.deadline) return;
    let failed = false;
    function tick() {
      if (!session?.deadline || failed) return;
      const left = Math.max(0, session.deadline - Date.now());
      setRemaining(left);
      if (left > 0) return;
      const next = {
        ...data,
        session: {
          ...session,
          deadline: null,
          remaining: 0,
          practiced: session.practiced + session.remaining,
        },
      };
      if (!update(next)) {
        failed = true;
        return;
      }
      const context = audio.current;
      if (!document.hidden && context?.state === "running") {
        const tone = context.createOscillator();
        const volume = context.createGain();
        tone.frequency.value = 740;
        volume.gain.setValueAtTime(0.16, context.currentTime);
        volume.gain.exponentialRampToValueAtTime(
          0.001,
          context.currentTime + 0.4,
        );
        tone.connect(volume).connect(context.destination);
        tone.start();
        tone.stop(context.currentTime + 0.4);
      }
    }
    tick();
    const interval = window.setInterval(tick, 125);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [data, session]);

  function startTimer() {
    if (!session || !exercise || session.deadline || !session.remaining) return;
    const deadline = Date.now() + session.remaining;
    if (!update({ ...data, session: { ...session, deadline } })) return;
    setRemaining(session.remaining);
    try {
      audio.current ??= new AudioContext();
      void audio.current.resume().catch(() => {});
    } catch {
      // The on-screen completion message is always available.
    }
    notify(deadline, exercise.name);
  }

  function pauseTimer() {
    if (!session?.deadline) return;
    const left = Math.max(0, session.deadline - Date.now());
    if (left === 0) return;
    if (
      update({
        ...data,
        session: {
          ...session,
          deadline: null,
          remaining: left,
          practiced: session.practiced + session.remaining - left,
        },
      })
    )
      notify();
  }

  function finish() {
    if (!session) return;
    const left = session.deadline
      ? Math.max(0, session.deadline - Date.now())
      : session.remaining;
    const practiced = session.practiced + session.remaining - left;
    const completed = session.index + (left === 0 ? 1 : 0);
    const history =
      practiced || completed
        ? [
            {
              name: session.name,
              date: Date.now(),
              practiced,
              completed,
              total: session.exercises.length,
            },
            ...data.history,
          ]
        : data.history;
    if (update({ ...data, session: null, history })) {
      if (session.deadline) notify();
      setTab("history");
    }
  }

  function move(index: number, direction: number) {
    if (!setDraft) return;
    const ids = [...setDraft.exerciseIds];
    [ids[index], ids[index + direction]] = [ids[index + direction], ids[index]];
    setSetDraft({ ...setDraft, exerciseIds: ids });
  }

  const totalPractice = data.history.reduce(
    (sum, result) => sum + result.practiced,
    0,
  );
  const totalCompleted = data.history.reduce(
    (sum, result) => sum + result.completed,
    0,
  );
  const left = session?.deadline ? remaining : (session?.remaining ?? 0);

  return (
    <section className="page practice" hidden={!visible}>
      <header className="practice-hero">
        <Dumbbell aria-hidden="true" />
        <h1>Training</h1>
        <p>Build a routine and practice one exercise at a time.</p>
      </header>
      {notice && <p role="status">{notice}</p>}
      {session && exercise ? (
        <article className="practice-card practice-timer">
          <p>
            {session.name} · Exercise {session.index + 1} of{" "}
            {session.exercises.length}
          </p>
          <h2>{exercise.name}</h2>
          {exercise.description && (
            <p className="practice-description">{exercise.description}</p>
          )}
          <div className="practice-clock" role="timer">
            {time(left)}
          </div>
          <progress
            aria-label="Exercise progress"
            max={exercise.seconds * 1000}
            value={exercise.seconds * 1000 - left}
          />
          {session.remaining === 0 ? (
            <>
              <p className="practice-complete" role="status">
                <CircleCheck size={20} /> Time is up
              </p>
              <button
                className="primary"
                onClick={() => {
                  const index = session.index + 1;
                  const next = session.exercises[index];
                  if (next)
                    update({
                      ...data,
                      session: {
                        ...session,
                        index,
                        remaining: next.seconds * 1000,
                      },
                    });
                  else finish();
                }}
              >
                {session.index + 1 < session.exercises.length
                  ? "Next exercise"
                  : "Finish workout"}
              </button>
            </>
          ) : session.deadline ? (
            <button className="primary" onClick={pauseTimer}>
              Pause timer
            </button>
          ) : (
            <button className="primary" onClick={startTimer}>
              {left < exercise.seconds * 1000 ? "Resume timer" : "Start timer"}
            </button>
          )}
          {(session.remaining !== 0 ||
            session.index + 1 < session.exercises.length) && (
            <button className="secondary" onClick={finish}>
              End workout
            </button>
          )}
        </article>
      ) : setup ? (
        <form
          className="practice-card practice-form"
          onSubmit={(event) => {
            event.preventDefault();
            if (
              update({
                ...data,
                session: {
                  ...setup,
                  index: 0,
                  remaining: setup.exercises[0].seconds * 1000,
                  deadline: null,
                  practiced: 0,
                },
              })
            )
              setSetup(null);
          }}
        >
          <h2>{setup.name}</h2>
          <p>Adjust durations for this workout.</p>
          {setup.exercises.map((item, index) => (
            <label key={index}>
              {index + 1}. {item.name} (seconds)
              <input
                required
                type="number"
                min="1"
                max="86400"
                defaultValue={item.seconds}
                onChange={(event) => {
                  setSetup({
                    ...setup,
                    exercises: setup.exercises.map((entry, position) =>
                      position === index
                        ? { ...entry, seconds: event.target.valueAsNumber }
                        : entry,
                    ),
                  });
                }}
              />
            </label>
          ))}
          <div className="practice-actions">
            <button className="primary">Prepare workout</button>
            <button
              className="secondary"
              type="button"
              onClick={() => setSetup(null)}
            >
              Back
            </button>
          </div>
        </form>
      ) : (
        <>
          <nav className="practice-tabs" aria-label="Training">
            <button
              aria-pressed={tab === "sets"}
              onClick={() => setTab("sets")}
            >
              <ListOrdered size={18} /> Sets
            </button>
            <button
              aria-pressed={tab === "exercises"}
              onClick={() => setTab("exercises")}
            >
              <Dumbbell size={18} /> Exercises
            </button>
            <button
              aria-pressed={tab === "history"}
              onClick={() => setTab("history")}
            >
              <Activity size={18} /> History
            </button>
          </nav>
          {tab === "exercises" && (
            <div className="practice-grid">
              <div className="practice-heading">
                <h2>Exercise library</h2>
                <button
                  className="secondary"
                  onClick={() =>
                    setExerciseDraft({
                      id: crypto.randomUUID(),
                      name: "",
                      description: "",
                      seconds: 60,
                    })
                  }
                >
                  <Plus size={17} /> New exercise
                </button>
              </div>
              {exerciseDraft && (
                <form
                  className="practice-card practice-form"
                  onSubmit={(event) => {
                    event.preventDefault();
                    if (!exerciseDraft.name.trim()) return;
                    const item = {
                      ...exerciseDraft,
                      name: exerciseDraft.name.trim(),
                    };
                    const exercises = data.exercises.some(
                      ({ id }) => id === item.id,
                    )
                      ? data.exercises.map((entry) =>
                          entry.id === item.id ? item : entry,
                        )
                      : [...data.exercises, item];
                    if (update({ ...data, exercises })) setExerciseDraft(null);
                  }}
                >
                  <label>
                    Name
                    <input
                      required
                      value={exerciseDraft.name}
                      onChange={(event) =>
                        setExerciseDraft({
                          ...exerciseDraft,
                          name: event.target.value,
                        })
                      }
                    />
                  </label>
                  <label>
                    Description
                    <textarea
                      rows={3}
                      value={exerciseDraft.description}
                      onChange={(event) =>
                        setExerciseDraft({
                          ...exerciseDraft,
                          description: event.target.value,
                        })
                      }
                    />
                  </label>
                  <label>
                    Duration (seconds)
                    <input
                      required
                      type="number"
                      min="1"
                      max="86400"
                      value={
                        Number.isNaN(exerciseDraft.seconds)
                          ? ""
                          : exerciseDraft.seconds
                      }
                      onChange={(event) =>
                        setExerciseDraft({
                          ...exerciseDraft,
                          seconds: event.target.valueAsNumber,
                        })
                      }
                    />
                  </label>
                  <div className="practice-actions">
                    <button className="primary">Save exercise</button>
                    <button
                      type="button"
                      className="secondary"
                      onClick={() => setExerciseDraft(null)}
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              )}
              {!data.exercises.length && !exerciseDraft && (
                <p className="practice-card">
                  Create your first exercise to start building sets.
                </p>
              )}
              {data.exercises.map((item) => (
                <article className="practice-card practice-row" key={item.id}>
                  <div>
                    <h3>{item.name}</h3>
                    {item.description && (
                      <p className="practice-description">{item.description}</p>
                    )}
                    <small>{time(item.seconds * 1000)}</small>
                  </div>
                  <button
                    className="secondary"
                    onClick={() => setExerciseDraft(item)}
                  >
                    Edit
                  </button>
                </article>
              ))}
            </div>
          )}
          {tab === "sets" && (
            <div className="practice-grid">
              <div className="practice-heading">
                <h2>Saved sets</h2>
                <button
                  className="secondary"
                  disabled={!data.exercises.length}
                  onClick={() =>
                    setSetDraft({
                      id: crypto.randomUUID(),
                      name: "",
                      exerciseIds: [],
                    })
                  }
                >
                  <Plus size={17} /> New set
                </button>
              </div>
              {setDraft && (
                <form
                  className="practice-card practice-form"
                  onSubmit={(event) => {
                    event.preventDefault();
                    if (!setDraft.name.trim() || !setDraft.exerciseIds.length)
                      return;
                    const item = { ...setDraft, name: setDraft.name.trim() };
                    const sets = data.sets.some(({ id }) => id === item.id)
                      ? data.sets.map((entry) =>
                          entry.id === item.id ? item : entry,
                        )
                      : [...data.sets, item];
                    if (update({ ...data, sets })) setSetDraft(null);
                  }}
                >
                  <label>
                    Set name
                    <input
                      required
                      value={setDraft.name}
                      onChange={(event) =>
                        setSetDraft({ ...setDraft, name: event.target.value })
                      }
                    />
                  </label>
                  <label>
                    Add exercise
                    <select
                      value=""
                      onChange={(event) =>
                        setSetDraft({
                          ...setDraft,
                          exerciseIds: [
                            ...setDraft.exerciseIds,
                            event.target.value,
                          ],
                        })
                      }
                    >
                      <option value="" disabled>
                        Choose an exercise
                      </option>
                      {data.exercises.map((item) => (
                        <option value={item.id} key={item.id}>
                          {item.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <ol className="practice-order">
                    {setDraft.exerciseIds.map((id, index) => (
                      <li key={index}>
                        <span>
                          {index + 1}.{" "}
                          {data.exercises.find((item) => item.id === id)?.name}
                        </span>
                        <button
                          type="button"
                          aria-label={"Move exercise " + (index + 1) + " up"}
                          disabled={index === 0}
                          onClick={() => move(index, -1)}
                        >
                          <ChevronUp size={16} />
                        </button>
                        <button
                          type="button"
                          aria-label={"Move exercise " + (index + 1) + " down"}
                          disabled={index === setDraft.exerciseIds.length - 1}
                          onClick={() => move(index, 1)}
                        >
                          <ChevronDown size={16} />
                        </button>
                        <button
                          type="button"
                          aria-label={"Remove exercise " + (index + 1)}
                          onClick={() =>
                            setSetDraft({
                              ...setDraft,
                              exerciseIds: setDraft.exerciseIds.filter(
                                (_, position) => position !== index,
                              ),
                            })
                          }
                        >
                          <X size={16} />
                        </button>
                      </li>
                    ))}
                  </ol>
                  <div className="practice-actions">
                    <button
                      className="primary"
                      disabled={!setDraft.exerciseIds.length}
                    >
                      Save set
                    </button>
                    <button
                      type="button"
                      className="secondary"
                      onClick={() => setSetDraft(null)}
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              )}
              {!data.sets.length && !setDraft && (
                <div className="practice-card">
                  <p>
                    {data.exercises.length
                      ? "Group exercises into a routine you can repeat."
                      : "Add an exercise before building a set."}
                  </p>
                  {!data.exercises.length && (
                    <button
                      className="primary"
                      onClick={() => setTab("exercises")}
                    >
                      Open exercise library
                    </button>
                  )}
                </div>
              )}
              {data.sets.map((item) => {
                const exercises = item.exerciseIds.flatMap(
                  (id) => data.exercises.find((entry) => entry.id === id) ?? [],
                );
                return (
                  <article className="practice-card practice-row" key={item.id}>
                    <div>
                      <h3>{item.name}</h3>
                      <small>
                        {exercises.length} exercises ·{" "}
                        {time(
                          exercises.reduce(
                            (sum, entry) => sum + entry.seconds * 1000,
                            0,
                          ),
                        )}
                      </small>
                    </div>
                    <div className="practice-actions">
                      <button
                        className="secondary"
                        onClick={() => setSetDraft(item)}
                      >
                        Edit
                      </button>
                      <button
                        className="primary"
                        onClick={() => setSetup({ name: item.name, exercises })}
                      >
                        Start workout
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
          {tab === "history" && (
            <div className="practice-grid">
              <h2>Workout history</h2>
              <div className="practice-stats">
                <div>
                  <Activity size={18} />
                  <strong>{data.history.length}</strong>
                  <small>Workouts</small>
                </div>
                <div>
                  <Clock3 size={18} />
                  <strong>{time(totalPractice)}</strong>
                  <small>Practice time</small>
                </div>
                <div>
                  <CircleCheck size={18} />
                  <strong>{totalCompleted}</strong>
                  <small>Exercises done</small>
                </div>
              </div>
              {!data.history.length && (
                <p className="practice-card">
                  Your workouts will appear here after you finish.
                </p>
              )}
              {data.history.map((result, index) => (
                <article className="practice-card practice-row" key={index}>
                  <div>
                    <h3>{result.name}</h3>
                    <small>{new Date(result.date).toLocaleString()}</small>
                  </div>
                  <div>
                    <strong>{time(result.practiced)}</strong>
                    <br />
                    <small>
                      {result.completed}/{result.total} completed
                    </small>
                  </div>
                </article>
              ))}
            </div>
          )}
        </>
      )}
    </section>
  );
}
