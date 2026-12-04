import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Pencil,
  Plus,
  Search,
  Star,
  X,
} from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  chromatic,
  noteName,
  presetGroups,
  presetTunings,
  type Tuning,
  type TunerPreferences,
} from "./tunings";
import { StringLayout } from "./StringLayout";
import type { Precision } from "./Tuner";

const standard = presetTunings[0];
const chromaticTuning = { id: chromatic, name: "Chromatic", notes: [] };
type Draft = { id?: string; name: string; notes: number[]; active: number };

function searchKey(text: string) {
  return text.toLowerCase().replaceAll("♭", "b").replaceAll("♯", "#").trim();
}

export function TuningPicker({
  current,
  custom,
  favorites,
  busy,
  precision,
  onPrecision,
  preview,
  onSave,
  onClose,
}: {
  current?: Tuning;
  custom: Tuning[];
  favorites: string[];
  busy: boolean;
  precision: Precision;
  onPrecision: (precision: Precision) => void;
  preview: (note: number) => void;
  onSave: (changes: Partial<TunerPreferences>) => Promise<boolean>;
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
  const byId = new Map(
    [...presetTunings, ...custom].map((item) => [item.id, item]),
  );
  const matches = (item: Tuning, group = "") =>
    searchKey(
      `${item.name} ${group} ${item.notes.map(noteName).join(" ")}`,
    ).includes(searchKey(query));
  const pinned = favorites.flatMap((id) => {
    const item = byId.get(id);
    const group =
      presetGroups.find(({ tunings }) =>
        tunings.some((tuning) => tuning.id === id),
      )?.name ?? "My tunings";
    return item && matches(item, group) ? [item] : [];
  });
  const showChromatic = matches(chromaticTuning);
  const groups = [{ name: "My tunings", tunings: custom }, ...presetGroups]
    .map(({ name, tunings }) => ({
      name,
      tunings: tunings.filter(
        (item) => !favorites.includes(item.id) && matches(item, name),
      ),
    }))
    .filter(({ tunings }) => tunings.length);

  async function persist(changes: Partial<TunerPreferences>) {
    setMessage("");
    if (await onSave(changes)) return true;
    setMessage("Could not save tuner settings.");
    return false;
  }

  async function choose(id: string) {
    if (id === selected || (await persist({ selected: id })))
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

  async function save(event: FormEvent<HTMLFormElement>) {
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
    if (await persist({ custom: next, selected: entry.id }))
      dialog.current?.close();
  }

  function option(item: Tuning) {
    const favorite = favorites.includes(item.id);
    return (
      <div className="tuning-option" key={item.id}>
        <button
          className="tuning-choice"
          aria-label={item.name}
          aria-pressed={selected === item.id}
          disabled={busy}
          onClick={() => void choose(item.id)}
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
        {item.id !== chromatic && (
          <button
            type="button"
            className="icon-button tuning-favorite"
            aria-label={`Favorite ${item.name}`}
            aria-pressed={favorite}
            disabled={busy}
            onClick={() =>
              void persist({
                favorites: favorite
                  ? favorites.filter((id) => id !== item.id)
                  : [...favorites, item.id],
              })
            }
          >
            <Star size={18} />
          </button>
        )}
        {item.id.startsWith("custom-") && (
          <button
            type="button"
            className="icon-button"
            aria-label={`Edit ${item.name}`}
            disabled={busy}
            onClick={() => edit(item)}
          >
            <Pencil size={17} />
          </button>
        )}
      </div>
    );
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
              <button className="primary" disabled={busy}>
                Save tuning
              </button>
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
                  disabled={busy}
                  onClick={async () => {
                    if (
                      !(await persist({
                        custom: custom.filter(({ id }) => id !== draft.id),
                        favorites: favorites.filter((id) => id !== draft.id),
                        selected:
                          draft.id === selected ? standard.id : selected,
                      }))
                    )
                      return;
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
        ) : (
          <>
            {message && (
              <p className="error-text" role="alert">
                {message}
              </p>
            )}
            {pinned.length > 0 && (
              <section className="tuning-favorites" aria-label="Favorites">
                <h3>Favorites</h3>
                {pinned.map(option)}
              </section>
            )}
            {showChromatic && option(chromaticTuning)}
            {groups.map(({ name, tunings }) => (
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
                {tunings.map(option)}
              </details>
            ))}
            {!showChromatic && !pinned.length && !groups.length && (
              <p role="status">No tunings found.</p>
            )}
          </>
        )}
      </div>
    </dialog>
  );
}
