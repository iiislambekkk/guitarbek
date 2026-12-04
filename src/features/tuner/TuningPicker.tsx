import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Pencil,
  Plus,
  Search,
  X,
} from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  customTuningsKey,
  noteName,
  presetGroups,
  presetTunings,
  type Tuning,
} from "./tunings";
import { StringLayout } from "./StringLayout";
import type { Precision } from "./Tuner";

export const chromatic = "chromatic";
const standard = presetTunings[0];
type Draft = { id?: string; name: string; notes: number[]; active: number };

function searchKey(text: string) {
  return text.toLowerCase().replaceAll("♭", "b").replaceAll("♯", "#").trim();
}

export function TuningPicker({
  current,
  custom,
  precision,
  onPrecision,
  preview,
  onCustom,
  onSelect,
  onClose,
}: {
  current?: Tuning;
  custom: Tuning[];
  precision: Precision;
  onPrecision: (precision: Precision) => void;
  preview: (note: number) => void;
  onCustom: (tunings: Tuning[]) => void;
  onSelect: (id: string) => void;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement | null>(null);
  const [query, setQuery] = useState("");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [message, setMessage] = useState("");
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  const selected = current?.id ?? chromatic;
  const groups = [
    { name: "My tunings", tunings: custom },
    {
      name: "Chromatic",
      tunings: [{ id: chromatic, name: "Chromatic", notes: [] }],
    },
    ...presetGroups,
  ]
    .map(({ name, tunings }) => ({
      name,
      tunings: tunings.filter((item) =>
        searchKey(
          `${item.name} ${name} ${item.notes.map(noteName).join(" ")}`,
        ).includes(searchKey(query)),
      ),
    }))
    .filter(({ tunings }) => tunings.length);

  function choose(id: string) {
    onSelect(id);
    dialog.current?.close();
  }

  function edit(item?: Tuning) {
    setMessage("");
    setDraft({
      id: item?.id,
      name: item?.name ?? "",
      notes: (item ?? current ?? standard).notes,
      active: 0,
    });
    dialog.current?.scrollTo(0, 0);
  }

  function resize(count: number) {
    if (!draft) return;
    const notes = Array.from(
      { length: count },
      (_, index) =>
        draft.notes[index] ??
        Math.min(
          95,
          draft.notes.at(-1)! + (index - draft.notes.length + 1) * 5,
        ),
    );
    setDraft({ ...draft, notes, active: Math.min(draft.active, count - 1) });
  }

  function transpose(step: number) {
    if (!draft) return;
    const note = draft.notes[draft.active] + step;
    setDraft({
      ...draft,
      notes: draft.notes.map((value, index) =>
        index === draft.active ? note : value,
      ),
    });
    preview(note);
  }

  function persist(next: Tuning[]) {
    try {
      localStorage.setItem(customTuningsKey, JSON.stringify(next));
      onCustom(next);
      return true;
    } catch {
      setMessage("Could not save custom tunings on this device.");
      return false;
    }
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft) return;
    const name = draft.name.trim();
    if (!name) {
      setMessage("Enter a name for your tuning.");
      return;
    }
    const entry = {
      id: draft.id ?? `custom-${crypto.randomUUID()}`,
      name,
      notes: draft.notes,
    };
    const next = draft.id
      ? custom.map((item) => (item.id === draft.id ? entry : item))
      : [...custom, entry];
    if (persist(next)) choose(entry.id);
  }

  return (
    <dialog
      id="tuning-picker"
      className="tuning-picker"
      aria-labelledby="tuning-picker-title"
      ref={dialog}
      onClose={onClose}
    >
      <header className="tuning-picker-head">
        <div className="tuning-picker-bar">
          <h2 id="tuning-picker-title">
            {draft
              ? draft.id
                ? "Edit tuning"
                : "Custom tuning"
              : "Select tuning"}
          </h2>
          <button
            type="button"
            className="icon-button"
            aria-label="Close tuning picker"
            onClick={() => dialog.current?.close()}
            autoFocus
          >
            <X size={22} />
          </button>
        </div>
        {!draft && (
          <div className="tuning-picker-tools">
            <label className="tuning-search">
              <Search size={18} aria-hidden="true" />
              <input
                type="search"
                aria-label="Search tunings"
                placeholder="Search tunings"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
            </label>
            <button className="secondary" onClick={() => edit()}>
              <Plus size={18} /> Custom tuning
            </button>
          </div>
        )}
      </header>
      <div className="tuning-picker-content">
        {!draft && (
          <fieldset className="tuner-precision">
            <legend>Precision</legend>
            <label className="precision-switch">
              <span>Simple</span>
              <input
                type="checkbox"
                role="switch"
                aria-label="Professional precision"
                checked={precision === "pro"}
                onChange={(event) =>
                  onPrecision(event.target.checked ? "pro" : "simple")
                }
              />
              <span className="precision-track" aria-hidden="true" />
              <span>Professional</span>
            </label>
            <p>
              {precision === "simple"
                ? "One step equals 10 cents."
                : "One step equals 1 cent."}
            </p>
          </fieldset>
        )}
        {draft ? (
          <form className="tuner-editor" onSubmit={save}>
            <label>
              Name
              <input
                required
                maxLength={50}
                value={draft.name}
                onChange={(event) =>
                  setDraft({ ...draft, name: event.target.value })
                }
              />
            </label>
            <label>
              Number of strings
              <select
                value={draft.notes.length}
                onChange={(event) => resize(Number(event.target.value))}
              >
                {[4, 5, 6, 7, 8].map((count) => (
                  <option key={count}>{count}</option>
                ))}
              </select>
            </label>
            <div
              className="tuning-note-stepper"
              role="group"
              aria-label="Change selected string note"
            >
              <button
                type="button"
                className="secondary"
                aria-label="Lower by one semitone"
                disabled={draft.notes[draft.active] <= 16}
                onClick={() => transpose(-1)}
              >
                <ChevronLeft size={18} />{" "}
                {noteName(draft.notes[draft.active] - 1)}
              </button>
              <output aria-live="polite">
                {noteName(draft.notes[draft.active])}
              </output>
              <button
                type="button"
                className="secondary"
                aria-label="Raise by one semitone"
                disabled={draft.notes[draft.active] >= 95}
                onClick={() => transpose(1)}
              >
                {noteName(draft.notes[draft.active] + 1)}{" "}
                <ChevronRight size={18} />
              </button>
            </div>
            <StringLayout
              notes={draft.notes}
              selected={draft.active}
              onSelect={(active) => {
                setDraft({ ...draft, active });
                preview(draft.notes[active]);
              }}
            />
            {message && (
              <p className="error-text" role="alert">
                {message}
              </p>
            )}
            <div className="tuner-custom-actions">
              <button className="primary">Save tuning</button>
              <button
                type="button"
                className="secondary"
                onClick={() => {
                  setDraft(null);
                  setMessage("");
                }}
              >
                Cancel
              </button>
              {draft.id && (
                <button
                  type="button"
                  className="quiet error-text"
                  onClick={() => {
                    if (!persist(custom.filter(({ id }) => id !== draft.id)))
                      return;
                    if (draft.id === selected) onSelect(standard.id);
                    setDraft(null);
                    setMessage("");
                    setQuery("");
                  }}
                >
                  Delete tuning
                </button>
              )}
            </div>
          </form>
        ) : groups.length ? (
          groups.map(({ name, tunings }) => (
            <details
              key={`${name}-${Boolean(query.trim())}`}
              className="tuning-group"
              open={query.trim() ? true : undefined}
            >
              <summary>
                {name}
                <span>
                  {tunings.length} <ChevronDown size={16} />
                </span>
              </summary>
              {tunings.map((item) => (
                <div className="tuning-option" key={item.id}>
                  <button
                    className="tuning-choice"
                    aria-label={item.name}
                    aria-pressed={selected === item.id}
                    onClick={() => choose(item.id)}
                  >
                    <span>
                      <strong>{item.name}</strong>
                      <span className="tuning-notes" aria-hidden="true">
                        {item.notes.map((note, index) => (
                          <span key={index}>{noteName(note)}</span>
                        ))}
                      </span>
                    </span>
                    {selected === item.id && <Check size={22} />}
                  </button>
                  {item.id.startsWith("custom-") && (
                    <button
                      type="button"
                      className="icon-button"
                      aria-label={`Edit ${item.name}`}
                      onClick={() => edit(item)}
                    >
                      <Pencil size={17} />
                    </button>
                  )}
                </div>
              ))}
            </details>
          ))
        ) : (
          <p role="status">No tunings found.</p>
        )}
      </div>
    </dialog>
  );
}
